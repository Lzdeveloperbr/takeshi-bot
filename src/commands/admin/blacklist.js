import { BOT_LID, OWNER_LID, PREFIX } from "../../config.js";
import { WarningError } from "../../errors/index.js";
import { getBlacklist, setBlacklisted } from "../../utils/database.js";
import { onlyNumbers } from "../../utils/index.js";
import { errorLog } from "../../utils/logger.js";
import { resolveTarget } from "../../utils/mentions.js";

export default {
  name: "blacklist",
  description: "Lista negra: remove a pessoa agora e sempre que ela tentar voltar ao grupo.",
  commands: ["blacklist", "lista-negra", "banir-sempre"],
  usage: `${PREFIX}blacklist @pessoa (adiciona) | ${PREFIX}blacklist (mostra a lista) | ${PREFIX}unblacklist @pessoa`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ isGroup, remoteJid, userLid, fullArgs, isReply, replyLid, webMessage, socket, sendText, sendSuccessReply }) => {
    if (!isGroup) {
      throw new WarningError("Este comando só funciona em grupos.");
    }

    const target = resolveTarget({ webMessage, fullArgs, isReply, replyLid, userLid });

    if (!target) {
      const list = getBlacklist(remoteJid);

      if (!list.length) {
        throw new WarningError(`A lista negra está vazia. Adicione com ${PREFIX}blacklist @pessoa`);
      }

      await sendText(
        `⛔ *Lista negra (${list.length})*\n\n${list.map((id) => `▢ @${onlyNumbers(id)}`).join("\n")}\n\nTirar: ${PREFIX}unblacklist @pessoa`,
        list,
      );
      return;
    }

    if ([userLid, OWNER_LID, BOT_LID].includes(target)) {
      throw new WarningError("Não dá para colocar essa pessoa na lista negra.");
    }

    if (!setBlacklisted(remoteJid, target, true)) {
      throw new WarningError("Essa pessoa já está na lista negra.");
    }

    try {
      await socket.groupParticipantsUpdate(remoteJid, [target], "remove");
    } catch (error) {
      errorLog(`Blacklist: não consegui remover agora (talvez já tenha saído): ${error.message}`);
    }

    await sendSuccessReply(`@${onlyNumbers(target)} entrou na lista negra e será removido sempre que voltar.`, [target]);
  },
};
