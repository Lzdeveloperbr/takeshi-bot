/**
 * Evento chamado quando uma mensagem
 * é enviada para o grupo do WhatsApp
 *
 * @author Dev Gui
 */
import { DEVELOPER_MODE } from "../config.js";
import { badMacHandler } from "../utils/badMacHandler.js";
import {
  checkIfMemberIsMuted,
  getPrefix,
  isActiveAntiLinkGroup,
  readGroupRestrictions,
} from "../utils/database.js";
import { dynamicCommand } from "../utils/dynamicCommand.js";
import {
  GROUP_PARTICIPANT_JOIN_TYPES,
  isAddOrLeave,
} from "../utils/index.js";
import { loadCommonFunctions } from "../utils/loadCommonFunctions.js";
import { errorLog, infoLog } from "../utils/logger.js";
import { customMiddleware } from "./customMiddleware.js";
import { messageHandler } from "./messageHandler.js";
import { recordMessageEnvelope } from "../utils/messageEnvelopeRegistry.js";
import { hasPaymentMessage } from "../utils/paymentMessage.js";
import { handleAfkReferences } from "./afkHandler.js";
import { onGroupParticipantsUpdate } from "./onGroupParticipantsUpdate.js";
import { countMessage } from "../utils/activity.js";
import {
  isStaleMessage,
  learnClockOffset,
  wasSentBeforeStart,
} from "../utils/messageTiming.js";
import { getMessageText } from "../utils/floodTracker.js";
import { isDecryptFailure } from "../utils/sessionRepair.js";

// Fila da moderação das mensagens antigas: UMA de cada vez, em segundo
// plano. Assim não sai uma rajada de consultas ao WhatsApp ao ligar
// (rate-overlimit) e os comandos novos não esperam.
let backgroundModeration = Promise.resolve();
let backgroundPending = 0;
const MAX_BACKGROUND_PENDING = 500;

// Só as atrasadas recentes são moderadas (ex.: enviadas durante um reinício).
// Depois de muito tempo desligado, apagar centenas de mensagens antigas de uma
// vez faria o WhatsApp bloquear o bot por excesso de pedidos.
const BACKLOG_MODERATION_MAX_MINUTES = 15;

function moderateInBackground(socket, webMessage) {
  if (backgroundPending >= MAX_BACKGROUND_PENDING) return;

  backgroundPending++;
  backgroundModeration = backgroundModeration
    .then(() => messageHandler(socket, webMessage))
    .catch(() => {})
    .finally(() => {
      backgroundPending--;
    });
}

/**
 * Mostra no Termux os comandos recebidos e o que aconteceu com eles
 * (ajuda a descobrir por que o bot não respondeu).
 */
function logCommand(webMessage, remoteJid, outcome) {
  const text = getMessageText(webMessage).trim();
  const prefix = getPrefix(remoteJid);

  if (!prefix || !text.startsWith(prefix) || text.length < 2) return;

  const command = text.split(/\s/)[0].slice(0, 30);
  const where = remoteJid.endsWith("@g.us")
    ? "no grupo"
    : webMessage.key?.fromMe
      ? "de você mesmo (privado)"
      : "no privado";

  infoLog(`📩 ${command} ${where} → ${outcome}`);
}

// Modo de diagnóstico (npm run debug): mostra TODA mensagem que chega,
// antes de qualquer filtro do bot.
const DEBUG_MESSAGES = process.env.BOT_DEBUG === "1";

function describeContent(webMessage) {
  const message = webMessage?.message;

  if (!message) {
    return webMessage?.messageStubType
      ? `SEM CONTEÚDO (aviso ${webMessage.messageStubType}${webMessage.messageStubParameters?.length ? `: ${String(webMessage.messageStubParameters[0]).slice(0, 60)}` : ""})`
      : "SEM CONTEÚDO";
  }

  const keys = Object.keys(message).filter((key) => key !== "messageContextInfo");
  const text = getMessageText(webMessage);
  return `${keys.join(",") || "?"}${text ? ` "${text.slice(0, 40)}"` : ""}`;
}

function debugLog(webMessage, type) {
  const key = webMessage?.key || {};
  const ts = Number(webMessage?.messageTimestamp?.toNumber?.() ?? webMessage?.messageTimestamp);
  const age = ts ? `${Math.round(Date.now() / 1000 - ts)}s` : "?";

  infoLog(
    `🔎 [debug] chat=${key.remoteJid} de=${key.participant || "-"} eu=${key.fromMe ? "sim" : "não"} tipo=${type || "-"} idade=${age} → ${describeContent(webMessage)}`,
  );
}

/** O grupo tem alguma proteção (anti-*) ligada? */
export function hasActiveModeration(remoteJid) {
  const restrictions = readGroupRestrictions()[remoteJid] || {};
  return (
    isActiveAntiLinkGroup(remoteJid) ||
    Object.entries(restrictions).some(([key, on]) => on === true && key.startsWith("anti-"))
  );
}

export async function onMessagesUpsert({ socket, messages, type, startProcess }) {
  // Mensagens enviadas ANTES do bot ligar chegam num pacote "append". Mas o
  // Baileys pode juntar mensagens novas no mesmo pacote, então cada uma é
  // conferida pelo horário (veja utils/messageTiming.js). As de antes de
  // ligar são moderadas, mas não viram comando.
  const isAppendBatch = type === "append";
  let skippedOld = 0;

  if (!messages.length) {
    return;
  }

  if (DEBUG_MESSAGES) {
    infoLog(`🔎 [debug] evento messages.upsert: ${messages.length} mensagem(ns), tipo=${type || "-"}`);
  }

  for (const webMessage of messages) {
    if (DEBUG_MESSAGES) {
      debugLog(webMessage, type);
    }

    if (DEVELOPER_MODE) {
      infoLog(
        `\n\n⪨========== [ MENSAGEM RECEBIDA ] ==========⪩ \n\n${JSON.stringify(
          webMessage,
          null,
          2,
        )}`,
      );
    }

    try {
      const remoteJid = webMessage?.key?.remoteJid;
      const isGroup = !!remoteJid?.endsWith("@g.us");
      const isSupportedChat =
        isGroup ||
        remoteJid?.endsWith("@s.whatsapp.net") ||
        remoteJid?.endsWith("@lid");

      // Processa grupos e conversas privadas; ignora status, canais e broadcasts.
      if (!isSupportedChat) {
        continue;
      }

      // Mensagem que não deu para descriptografar (chega vazia). A falha já é
      // contada pelo registro do Baileys (utils/sessionRepair.js).
      if (isDecryptFailure(webMessage)) {
        continue;
      }

      const timestamp = webMessage.messageTimestamp;

      if (type === "notify") {
        learnClockOffset(timestamp);
      }

      const isBacklog = isAppendBatch && wasSentBeforeStart(timestamp);

      // Registra o envelope (id -> autor/estado) de TODA mensagem de grupo,
      // para corroborar marcações de pagamento e impedir forja (banir inocente).
      if (isGroup) {
        recordMessageEnvelope(webMessage, hasPaymentMessage(webMessage));
      }

      // Mensagens antigas (chegaram com o bot desligado) não viram comando:
      // a moderação roda em paralelo, SEM segurar a fila. Assim, logo depois
      // de ligar, as mensagens novas não esperam atrás das acumuladas.
      const isStale = isStaleMessage(timestamp);

      if (isStale || isBacklog) {
        if (webMessage?.message && !isStaleMessage(timestamp, BACKLOG_MODERATION_MAX_MINUTES)) {
          moderateInBackground(socket, webMessage);
        }

        if (isStale) {
          const ageMinutes = Math.round((Date.now() / 1000 - Number(timestamp?.toNumber?.() ?? timestamp)) / 60);
          // (idade pelo relógio do celular; a verificação já desconta a diferença de relógio)
          logCommand(
            webMessage,
            remoteJid,
            `ignorado: mensagem de ${ageMinutes} min atrás (se você acabou de mandar, confira se a data e a hora do celular estão automáticas)`,
          );
          continue;
        }
      }

      // Moderação (anti-pagamento, anti-palavra, anti-flood, anti-mídia...).
      // Se a mensagem foi apagada/punida, o comando dela não é executado.
      // Espera no máximo 5s: se o WhatsApp demorar a responder (ex.: dados do
      // grupo), o comando não fica travado. Se estourar o tempo num grupo com
      // proteções ligadas, o comando NÃO roda (a mensagem ainda pode ser punida).
      if (
        !isBacklog &&
        webMessage?.message &&
        (await Promise.race([
          messageHandler(socket, webMessage),
          new Promise((resolve) =>
            setTimeout(() => resolve(hasActiveModeration(remoteJid)), 5_000).unref?.(),
          ),
        ]))
      ) {
        logCommand(webMessage, remoteJid, "não executado: a moderação do grupo agiu nessa mensagem");
        continue;
      }

      if (isStale) {
        continue;
      }

      if (isGroup && isAddOrLeave.includes(webMessage.messageStubType)) {
        const action = GROUP_PARTICIPANT_JOIN_TYPES.includes(webMessage.messageStubType)
          ? "add"
          : "remove";

        // Pode vir mais de uma pessoa no mesmo aviso (ex.: admin adicionou várias).
        for (const data of webMessage.messageStubParameters || []) {
          await customMiddleware({
            socket,
            webMessage,
            type: "participant",
            action,
            data,
            commonFunctions: null,
          });

          await onGroupParticipantsUpdate({
            data,
            remoteJid: webMessage.key.remoteJid,
            socket,
            action,
          });
        }

        continue;
      }
      if (
        isGroup &&
        checkIfMemberIsMuted(
          webMessage?.key?.remoteJid,
          webMessage?.key?.participant?.replace(/:[0-9][0-9]|:[0-9]/g, ""),
        )
      ) {
        try {
          const { id, remoteJid, participant } = webMessage.key;

          const deleteKey = {
            remoteJid,
            fromMe: false,
            id,
            participant,
          };

          await socket.sendMessage(remoteJid, { delete: deleteKey });
        } catch (error) {
          errorLog(
            `Erro ao deletar mensagem de membro silenciado, provavelmente eu não sou administrador do grupo! ${error.message}`,
          );
        }

        continue;
      }

      // Conta a mensagem para o /rank e o /inativos (texto, mídia, figurinha...).
      if (isGroup && webMessage.message && !webMessage.key?.fromMe) {
        countMessage(
          remoteJid,
          webMessage.key?.participant?.replace(/:[0-9]+(?=@)/, "") ||
            webMessage.key?.participantAlt,
        );
      }

      // Mensagens de antes do bot ligar: entradas/saídas e silenciados já
      // foram tratados acima; comandos não são executados.
      if (isBacklog) {
        skippedOld++;
        logCommand(webMessage, remoteJid, "ignorado: enviado antes de o bot ligar");
        continue;
      }

      const commonFunctions = loadCommonFunctions({ socket, webMessage });

      if (!commonFunctions) {
        continue;
      }

      await customMiddleware({
        socket,
        webMessage,
        type: "message",
        commonFunctions,
      });

      await handleAfkReferences({ webMessage, commonFunctions });

      logCommand(webMessage, remoteJid, "executando");

      await dynamicCommand(commonFunctions, startProcess);
    } catch (error) {
      if (badMacHandler.handleError(error, "message-processing")) {
        continue;
      }

      if (badMacHandler.isSessionError(error)) {
        errorLog(`Erro de sessão ao processar mensagem: ${error.message}`);
        continue;
      }

      errorLog(
        `Erro ao processar mensagem: ${error.message} | Stack: ${error.stack}`,
      );

      continue;
    }
  }

  if (skippedOld) {
    infoLog(`${skippedOld} mensagem(ns) enviada(s) antes de o bot ligar foram ignoradas (não viram comando).`);
  }
}
