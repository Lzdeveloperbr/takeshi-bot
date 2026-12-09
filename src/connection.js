/**
 * Script de
 * inicialização do bot.
 *
 * Este script é
 * responsável por
 * iniciar a conexão
 * com o WhatsApp.
 *
 * Não é recomendado alterar
 * este arquivo,
 * a menos que você saiba
 * o que está fazendo.
 *
 * @author Dev Gui
 */
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  isJidBroadcast,
  isJidNewsletter,
  isJidStatusBroadcast,
  useMultiFileAuthState,
} from "baileys";
import NodeCache from "node-cache";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pino from "pino";
import { PREFIX, TEMP_DIR } from "./config.js";
import { load } from "./loader.js";
import { badMacHandler } from "./utils/badMacHandler.js";
import { mediaCache } from "./utils/mediaCache.js";
import { markConnectionOpen, markDisconnected } from "./utils/messageTiming.js";
import { onBaileysLog } from "./utils/sessionRepair.js";
import { onlyNumbers, question } from "./utils/index.js";
import {
  bannerLog,
  errorLog,
  infoLog,
  successLog,
  warningLog,
} from "./utils/logger.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (!fs.existsSync(TEMP_DIR)) {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
}

// Números do próprio bot (para reconhecer falhas nas mensagens dele mesmo).
let ownJids = [];

const logger = pino(
  {
    timestamp: () => `,"time":"${new Date().toJSON()}"`,
    hooks: {
      // O Baileys descarta algumas mensagens que não consegue ler sem avisar
      // o bot; o registro interno dele é o único sinal. Veja sessionRepair.js.
      logMethod(args, method, level) {
        try {
          const [entry, message] = args;
          if (message === "failed to decrypt message") {
            onBaileysLog({ ...entry, msg: message }, ownJids);
          }

          // npm run debug: mostra os erros internos do WhatsApp na tela.
          if (process.env.BOT_DEBUG === "1" && level >= 40) {
            const text = typeof entry === "string" ? entry : message;
            const detail = entry?.err?.message || entry?.error?.message || entry?.trace || "";
            warningLog(`[baileys] ${text || "?"}${detail ? ` — ${String(detail).slice(0, 120)}` : ""}`);
          }
        } catch {
          // Nunca atrapalha o registro.
        }

        return method.apply(this, args);
      },
    },
  },
  pino.destination(path.join(TEMP_DIR, "wa-logs.txt")),
);

// No modo debug, registra também os avisos (warn) do WhatsApp.
logger.level = process.env.BOT_DEBUG === "1" ? "warn" : "error";

const msgRetryCounterCache = new NodeCache();

// Cache de metadados de grupos. Evita uma consulta ao WhatsApp a cada
// mensagem (verificação de admin, anti-link, etc.), o que reduz a latência
// e o risco de erros "rate-overlimit". É invalidado automaticamente quando
// o grupo ou seus participantes mudam.
const groupMetadataCache = new NodeCache({
  stdTTL: 5 * 60,
  checkperiod: 60,
  useClones: false,
});

// Últimos dados conhecidos de cada grupo (sem prazo de validade): usados
// como reserva quando o WhatsApp bloqueia consultas (rate-overlimit).
const lastKnownGroupMetadata = new Map();

// Consultas em andamento: pedidos simultâneos do mesmo grupo esperam a
// MESMA consulta, em vez de cada um fazer a sua.
const groupMetadataInFlight = new Map();

// Pré-carregamento de todos os grupos (ao conectar) em andamento.
let warmingPromise = null;
const WARM_WAIT_MS = 10_000;
const GROUP_QUERY_TIMEOUT_MS = 15_000;

function storeGroupMetadata(jid, metadata) {
  groupMetadataCache.set(jid, metadata);
  lastKnownGroupMetadata.set(jid, metadata);
}

/**
 * Busca os dados de um grupo do jeito mais econômico possível:
 * cache -> espera o pré-carregamento -> consulta única por grupo ->
 * últimos dados conhecidos (se o WhatsApp bloquear).
 */
export async function getGroupMetadataSmart(jid, fetchFromWhatsApp, timeoutMs = GROUP_QUERY_TIMEOUT_MS) {
  const cached = groupMetadataCache.get(jid);
  if (cached) return cached;

  if (warmingPromise) {
    await Promise.race([
      warmingPromise.catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, WARM_WAIT_MS).unref?.()),
    ]);

    const warmed = groupMetadataCache.get(jid);
    if (warmed) return warmed;
  }

  if (groupMetadataInFlight.has(jid)) {
    return groupMetadataInFlight.get(jid);
  }

  const request = (async () => {
    try {
      // Prazo máximo: uma consulta travada não pode segurar todos os pedidos
      // daquele grupo (todos esperam esta mesma consulta).
      const metadata = await Promise.race([
        fetchFromWhatsApp(jid),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("timeout ao buscar dados do grupo")), timeoutMs).unref?.(),
        ),
      ]);
      storeGroupMetadata(jid, metadata);
      return metadata;
    } catch (error) {
      const stale = lastKnownGroupMetadata.get(jid);
      if (stale) return stale;
      throw error;
    } finally {
      groupMetadataInFlight.delete(jid);
    }
  })();

  groupMetadataInFlight.set(jid, request);
  return request;
}

// Lista de aparelhos de cada usuário (usada ao enviar mensagens em grupos).
// Mantida entre reconexões para não precisar buscar tudo de novo.
const userDevicesCache = new NodeCache({ stdTTL: 5 * 60, useClones: false });

// Versão do WhatsApp Web: buscada uma vez, para reconectar mais rápido.
let cachedWaVersion = null;

export async function getWaVersion() {
  if (!cachedWaVersion) {
    const { version } = await fetchLatestBaileysVersion();
    cachedWaVersion = version;
  }

  return cachedWaVersion;
}

const MAX_RECONNECT_DELAY_MS = 60_000;
let reconnectAttempts = 0;
let reconnectTimer = null;

function scheduleReconnect() {
  if (reconnectTimer) {
    return;
  }

  const delay = Math.min(
    1_000 * 2 ** reconnectAttempts,
    MAX_RECONNECT_DELAY_MS,
  );

  reconnectAttempts++;

  infoLog(
    `Tentando reconectar em ${Math.round(delay / 1000)}s (tentativa ${reconnectAttempts})...`,
  );

  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;

    try {
      const newSocket = await connect();
      load(newSocket);
    } catch (error) {
      errorLog(`Falha ao reconectar: ${error.message}`);
      scheduleReconnect();
    }
  }, delay);
}

/**
 * Carrega os dados de TODOS os grupos numa única consulta, logo ao conectar.
 * Sem isso, as primeiras mensagens de cada grupo esperam uma consulta cada.
 */
export async function warmGroupMetadataCache(socket) {
  const started = Date.now();

  warmingPromise = (async () => {
    const groups = await socket.groupFetchAllParticipating();

    for (const [jid, metadata] of Object.entries(groups || {})) {
      storeGroupMetadata(jid, metadata);
    }

    return groups;
  })();

  try {
    const groups = await warmingPromise;
    return { count: Object.keys(groups || {}).length, ms: Date.now() - started };
  } finally {
    warmingPromise = null;
  }
}

export function getCachedGroupMetadata(jid) {
  return groupMetadataCache.get(jid);
}

const stripDevice = (jid) => jid?.replace(/:[0-9]+(?=@)/, "");

/**
 * Envio mais resistente: se uma mensagem falhar,
 * 1. tenta de novo SEM a mensagem citada (citação com problema derruba o envio);
 * 2. no chat consigo mesmo, tenta pelo número (PN) se falhou pelo LID.
 * Se ainda assim falhar, mostra o motivo no Termux.
 */
export function attachResilientSend(socket) {
  const originalSendMessage = socket.sendMessage.bind(socket);

  socket.sendMessage = async (jid, content, options = {}) => {
    try {
      return await originalSendMessage(jid, content, options);
    } catch (error) {
      const withoutQuote = { ...options };
      delete withoutQuote.quoted;

      if (options?.quoted) {
        try {
          return await originalSendMessage(jid, content, withoutQuote);
        } catch {
          // Tenta a próxima alternativa.
        }
      }

      const ownLid = stripDevice(socket.user?.lid);
      const ownPn = stripDevice(socket.user?.id);

      if (ownLid && ownPn && jid === ownLid) {
        try {
          return await originalSendMessage(ownPn, content, withoutQuote);
        } catch {
          // Mostra o erro original abaixo.
        }
      }

      errorLog(`Não consegui enviar mensagem para ${jid}: ${error.message}`);
      throw error;
    }
  };
}

/** Apaga o cache de um grupo (os "últimos dados conhecidos" continuam). */
export function invalidateGroupMetadata(jid) {
  if (jid) {
    groupMetadataCache.del(jid);
  }
}

/**
 * Envolve as funções de grupo do socket para usar/invalidar o cache.
 */
function attachGroupMetadataCache(socket) {
  const originalGroupMetadata = socket.groupMetadata.bind(socket);

  socket.groupMetadata = (jid) => getGroupMetadataSmart(jid, originalGroupMetadata);

  const mutatingGroupFunctions = [
    "groupParticipantsUpdate",
    "groupUpdateSubject",
    "groupUpdateDescription",
    "groupSettingUpdate",
    "groupToggleEphemeral",
    "groupMemberAddMode",
    "groupJoinApprovalMode",
  ];

  for (const name of mutatingGroupFunctions) {
    if (typeof socket[name] !== "function") {
      continue;
    }

    const original = socket[name].bind(socket);

    socket[name] = async (jid, ...args) => {
      try {
        return await original(jid, ...args);
      } finally {
        invalidateGroupMetadata(jid);
      }
    };
  }

  socket.ev.on("groups.update", (updates) => {
    for (const update of updates) {
      // Avisos com os dados completos (lista de participantes) atualizam o
      // cache; avisos parciais (ex.: só o nome mudou) apagam para rebuscar.
      if (update?.id && Array.isArray(update.participants)) {
        storeGroupMetadata(update.id, update);
      } else {
        invalidateGroupMetadata(update?.id);
      }
    }
  });

  socket.ev.on("group-participants.update", (update) => {
    invalidateGroupMetadata(update?.id);
  });
}

function formatPairingCode(code) {
  if (!code) return code;

  return code?.match(/.{1,4}/g)?.join("-") || code;
}

function clearScreenWithBanner() {
  console.clear();
  bannerLog();
}

export async function connect() {
  const baileysFolder = path.resolve(
    __dirname,
    "..",
    "assets",
    "auth",
    "baileys",
  );

  const { state, saveCreds } = await useMultiFileAuthState(baileysFolder);

  const version = await getWaVersion();

  // Referência ao socket para o cachedGroupMetadata (usado antes de existir).
  const socketRef = { current: null };

  const socket = makeWASocket({
    version,
    logger,
    defaultQueryTimeoutMs: undefined,
    // Espera após pedir o reenvio de uma mensagem que não deu para ler.
    // Ela trava a fila de TODAS as mensagens recebidas, então fica no padrão
    // do Baileys (250ms). Com 5000ms, cada falha congelava o bot por 5s.
    retryRequestDelayMs: 250,
    auth: state,
    shouldIgnoreJid: (jid) =>
      isJidBroadcast(jid) || isJidStatusBroadcast(jid) || isJidNewsletter(jid),
    connectTimeoutMs: 20_000,
    keepAliveIntervalMs: 30_000,
    maxMsgRetryCount: 5,
    markOnlineOnConnect: true,
    syncFullHistory: false,
    // Permite que comandos enviados pelo próprio número sejam processados.
    emitOwnEvents: true,
    msgRetryCounterCache,
    shouldSyncHistoryMessage: () => false,
    // O envio de mensagens em grupo também precisa dos dados do grupo: usa o
    // mesmo caminho econômico (sem isso, um bloqueio impede o bot de responder).
    cachedGroupMetadata: async (jid) => {
      if (!socketRef.current) return groupMetadataCache.get(jid);
      return socketRef.current.groupMetadata(jid).catch(() => lastKnownGroupMetadata.get(jid));
    },
    mediaCache,
    userDevicesCache,
  });

  attachGroupMetadataCache(socket);
  attachResilientSend(socket);
  socketRef.current = socket;

  if (!socket.authState.creds.registered) {
    clearScreenWithBanner();
    console.log(
      'Informe o número do bot (SP/RJ exigem 9º dígito). \nExemplo: "+5511912345678", demais estados: "+554112345678":',
    );

    const phoneNumber = await question("Número: ");

    if (!phoneNumber) {
      errorLog(
        'Número de telefone inválido! Tente novamente com o comando "npm start".',
      );

      process.exit(1);
    }

    const code = await socket.requestPairingCode(onlyNumbers(phoneNumber));

    console.log(`Código de pareamento: ${formatPairingCode(code)}`);
  }

  socket.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect } = update;

    if (connection === "close") {
      markDisconnected();

      const error = lastDisconnect?.error;
      const statusCode = error?.output?.statusCode;

      if (
        error?.message?.includes("Bad MAC") ||
        error?.toString()?.includes("Bad MAC")
      ) {
        errorLog("Bad MAC error na desconexão detectado");

        if (badMacHandler.handleError(error, "connection.update")) {
          if (badMacHandler.hasReachedLimit()) {
            warningLog(
              "Limite de erros Bad MAC atingido. Limpando arquivos de sessão problemáticos...",
            );
            badMacHandler.clearProblematicSessionFiles();
            badMacHandler.resetErrorCount();

            scheduleReconnect();
            return;
          }
        }
      }

      if (statusCode === DisconnectReason.loggedOut) {
        errorLog("Bot desconectado!");
        errorLog(
          'A sessão foi encerrada no WhatsApp. Apague a pasta "assets/auth/baileys" (ou rode "bash reset-qr-auth.sh") e inicie o bot novamente para parear.',
        );
      } else {
        switch (statusCode) {
          case DisconnectReason.badSession: {
            warningLog("Sessão inválida!");

            const sessionError = new Error("Bad session detected");
            if (badMacHandler.handleError(sessionError, "badSession")) {
              if (badMacHandler.hasReachedLimit()) {
                warningLog(
                  "Limite de erros de sessão atingido. Limpando arquivos de sessão...",
                );
                badMacHandler.clearProblematicSessionFiles();
                badMacHandler.resetErrorCount();
              }
            }
            break;
          }
          case DisconnectReason.connectionClosed:
            warningLog("Conexão fechada!");
            break;
          case DisconnectReason.connectionLost:
            warningLog("Conexão perdida!");
            break;
          case DisconnectReason.connectionReplaced:
            warningLog("Conexão substituída!");
            break;
          case DisconnectReason.multideviceMismatch:
            warningLog("Dispositivo incompatível!");
            break;
          case DisconnectReason.forbidden:
            warningLog("Conexão proibida!");
            break;
          case DisconnectReason.restartRequired:
            infoLog("Reinício necessário, reconectando...");
            break;
          case DisconnectReason.unavailableService:
            warningLog("Serviço indisponível!");
            break;
        }

        scheduleReconnect();
      }
    } else if (connection === "open") {
      // A partir de agora os comandos são respondidos (os de antes, não).
      markConnectionOpen();
      ownJids = [socket.user?.id, socket.user?.lid].filter(Boolean);

      warmGroupMetadataCache(socket)
        .then(({ count, ms }) => infoLog(`Dados de ${count} grupo(s) carregados em ${ms}ms.`))
        .catch((error) => warningLog(`Não consegui pré-carregar os grupos: ${error.message}`));

      clearScreenWithBanner();
      successLog("✅ Bot iniciado com sucesso!");
      successLog("Fui conectado com sucesso!");
      infoLog("Versão do WhatsApp Web: " + version.join("."));
      successLog(
        `✅ Estou pronto para uso! 
Mande ${PREFIX}menu no WhatsApp para ver os comandos.
O prefixo padrão definido no config.js é ${PREFIX}`,
      );
      badMacHandler.resetErrorCount();
      reconnectAttempts = 0;
    } else if (connection === "connecting") {
      infoLog("Conectando...");
    } else {
      infoLog("Atualizando conexão...");
    }
  });

  socket.ev.on("creds.update", saveCreds);

  return socket;
}
