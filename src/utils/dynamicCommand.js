/**
 * Direcionador
 * de comandos.
 *
 * @author Dev Gui
 */
import { BOT_EMOJI, ONLY_GROUP_ID } from "../config.js";
import {
  DangerError,
  InvalidParameterError,
  WarningError,
} from "../errors/index.js";
import {
  checkPermission,
  hasTypeAndCommand,
  isAdmin,
  isBotOwner,
  isLink,
  verifyPrefix,
} from "../middlewares/index.js";
import { processAutoSticker } from "../services/sticker.js";
import { badMacHandler } from "./badMacHandler.js";
import {
  getAutoResponderResponse,
  getDisabledCommands,
  getPrefix,
  isActiveAntiLinkGroup,
  isActiveAutoResponderGroup,
  isActiveAutoStickerGroup,
  isActiveGroup,
  isActiveOnlyAdmins,
} from "./database.js";
import { handleAutoDownload } from "./autoDownload.js";
import { checkCommandCooldown } from "./cooldown.js";
import { findCommandImport, suggestCommand } from "./index.js";
import { errorLog, infoLog } from "./logger.js";

/**
 * @param {CommandHandleProps} paramsHandler
 * @param {number} startProcess
 */
export async function dynamicCommand(paramsHandler, startProcess) {
  const {
    commandName,
    fullMessage,
    prefix,
    remoteJid,
    sendErrorReply,
    sendReact,
    sendReply,
    sendWarningReply,
    socket,
    userLid,
    webMessage,
  } = paramsHandler;

  const activeGroup = isActiveGroup(remoteJid);

  if (activeGroup && isActiveAntiLinkGroup(remoteJid) && isLink(fullMessage)) {
    if (!userLid) {
      return;
    }

    if (!(await isAdmin({ remoteJid, userLid, socket }))) {
      // Remove primeiro: a remoção não pode depender de apagar a mensagem.
      let removed = false;

      try {
        await socket.groupParticipantsUpdate(remoteJid, [userLid], "remove");
        removed = true;
      } catch (error) {
        errorLog(`Anti-link: não consegui remover o membro: ${error.message}`);
      }

      try {
        await socket.sendMessage(remoteJid, {
          delete: {
            remoteJid,
            fromMe: false,
            id: webMessage.key.id,
            participant: webMessage.key.participant,
          },
        });
      } catch (error) {
        errorLog(`Anti-link: não consegui apagar a mensagem: ${error.message}`);
      }

      try {
        await (removed
          ? sendReply("Anti-link ativado! Você foi removido por enviar um link!")
          : sendWarningReply(
              "Anti-link ativado, mas não consegui remover o membro. Verifique se sou administrador do grupo!"
            ));
      } catch (error) {
        errorLog(`Anti-link: não consegui avisar no grupo: ${error.message}`);
      }

      return;
    }
  }

  if (activeGroup && isActiveAutoStickerGroup(remoteJid)) {
    const processed = await processAutoSticker(paramsHandler);

    if (processed) {
      return;
    }
  }

  const { type, command } = await findCommandImport(commandName);

  if (ONLY_GROUP_ID && ONLY_GROUP_ID !== remoteJid) {
    if (hasTypeAndCommand({ type, command })) {
      infoLog(
        `   ↳ não respondido: o config.js tem ONLY_GROUP_ID, então o bot só responde no grupo ${ONLY_GROUP_ID}. Deixe ONLY_GROUP_ID = "" para responder em todos.`
      );
    }
    return;
  }

  if (activeGroup) {
    if (
      !verifyPrefix(prefix, remoteJid) ||
      !hasTypeAndCommand({ type, command })
    ) {
      // Download automático de links (só para mensagens que não são comando).
      if (
        !verifyPrefix(prefix, remoteJid) &&
        (await handleAutoDownload(paramsHandler))
      ) {
        return;
      }

      if (isActiveAutoResponderGroup(remoteJid)) {
        const response = getAutoResponderResponse(fullMessage);

        if (response) {
          await sendReply(response);
        }
      }

      // Prefixo certo mas comando inexistente: sugere o mais parecido
      // (só quando há um parecido, para não poluir o grupo).
      if (verifyPrefix(prefix, remoteJid) && !hasTypeAndCommand({ type, command })) {
        const suggestion = await suggestCommand(commandName);

        if (suggestion) {
          await sendWarningReply(
            `Comando não encontrado! Você quis dizer *${getPrefix(remoteJid)}${suggestion}*?`
          );
          return;
        }
      }

      return;
    }

    if (!(await checkPermission({ type, ...paramsHandler }))) {
      await sendErrorReply(
        "Você não tem permissão para executar este comando!"
      );
      return;
    }

    if (
      isActiveOnlyAdmins(remoteJid) &&
      !(await isAdmin({ remoteJid, userLid, socket }))
    ) {
      await sendWarningReply(
        "Somente administradores podem executar comandos!"
      );
      return;
    }
  }

  if (!isBotOwner({ userLid }) && !activeGroup) {
    if (
      verifyPrefix(prefix, remoteJid) &&
      hasTypeAndCommand({ type, command })
    ) {
      if (command.name !== "on") {
        await sendWarningReply(
          "Este grupo está desativado! Peça para o dono do grupo ativar o bot!"
        );
        return;
      }

      if (!(await checkPermission({ type, ...paramsHandler }))) {
        await sendErrorReply(
          "Você não tem permissão para executar este comando!"
        );
        return;
      }
    } else {
      return;
    }
  }

  if (!verifyPrefix(prefix, remoteJid)) {
    if (hasTypeAndCommand({ type, command })) {
      infoLog(`   ↳ não respondido: o prefixo aqui é "${getPrefix(remoteJid)}", não "${prefix}".`);
    }
    return;
  }

  const groupPrefix = getPrefix(remoteJid);

  if (fullMessage === groupPrefix) {
    await sendReact(BOT_EMOJI);
    await sendReply(
      `Este é meu prefixo! Use ${groupPrefix}menu para ver os comandos disponíveis!`
    );

    return;
  }

  if (!hasTypeAndCommand({ type, command })) {
    const suggestion = await suggestCommand(commandName);

    await sendWarningReply(
      suggestion
        ? `Comando não encontrado! Você quis dizer *${groupPrefix}${suggestion}*?`
        : `Comando não encontrado! Veja os comandos com ${groupPrefix}menu ou procure com ${groupPrefix}buscar palavra`
    );

    return;
  }

  if (
    type === "member" &&
    remoteJid?.endsWith("@g.us") &&
    getDisabledCommands(remoteJid).includes(command.name) &&
    !isBotOwner({ userLid }) &&
    !(await isAdmin({ remoteJid, userLid, socket }))
  ) {
    await sendWarningReply(
      `O comando ${groupPrefix}${commandName} está desativado neste grupo pelos admins.`
    );
    return;
  }

  if (!isBotOwner({ userLid })) {
    const cooldown = checkCommandCooldown(
      `${remoteJid}:${userLid}`,
      Date.now(),
      Number.isFinite(command.cooldownSeconds)
        ? command.cooldownSeconds * 1000
        : undefined
    );

    if (!cooldown.allowed) {
      if (cooldown.shouldWarn) {
        await sendWarningReply(
          `Calma! Aguarde ${cooldown.remainingSeconds}s para usar outro comando.`
        );
      }

      return;
    }
  }

  try {
    await command.handle({
      ...paramsHandler,
      type,
      startProcess,
    });
  } catch (error) {
    if (badMacHandler.handleError(error, `command:${command?.name}`)) {
      await sendWarningReply(
        "Erro temporário de sincronização. Tente novamente em alguns segundos."
      );
      return;
    }

    if (badMacHandler.isSessionError(error)) {
      errorLog(
        `Erro de sessão durante execução de comando ${command?.name}: ${error.message}`
      );
      await sendWarningReply(
        "Erro de comunicação. Tente executar o comando novamente."
      );
      return;
    }

    if (error instanceof InvalidParameterError) {
      await sendWarningReply(`Parâmetros inválidos! ${error.message}`);
    } else if (error instanceof WarningError) {
      await sendWarningReply(error.message);
    } else if (error instanceof DangerError) {
      await sendErrorReply(error.message);
    } else if (error.isAxiosError) {
      const messageText = error.response?.data?.message || error.message;
      const url = error.config?.url || "URL não disponível";

      const isSpiderAPIError = url.includes("api.spiderx.com.br");

      await sendErrorReply(
        `Ocorreu um erro ao executar uma chamada remota para ${
          isSpiderAPIError ? "a Spider X API" : url
        } no comando ${command.name}!
      
📄 *Detalhes*: ${messageText}`
      );
    } else {
      errorLog("Erro ao executar comando", error);
      await sendErrorReply(
        `Ocorreu um erro ao executar o comando ${command.name}!
      
📄 *Detalhes*: ${error.message}`
      );
    }
  }
}
