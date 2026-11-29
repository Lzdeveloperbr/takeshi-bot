import { PREFIX } from "../../config.js";
import { InvalidParameterError, WarningError } from "../../errors/index.js";
import { setBlacklisted } from "../../utils/database.js";
import { onlyNumbers } from "../../utils/index.js";
import { resolveTarget } from "../../utils/mentions.js";

export default {
  name: "unblacklist",
  description: "Tira alguém da lista negra do grupo.",
  commands: ["unblacklist", "tirar-lista-negra", "perdoar"],
  usage: `${PREFIX}unblacklist @pessoa`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ isGroup, remoteJid, userLid, fullArgs, isReply, replyLid, webMessage, sendSuccessReply }) => {
    if (!isGroup) {
      throw new WarningError("Este comando só funciona em grupos.");
    }

    const target = resolveTarget({ webMessage, fullArgs, isReply, replyLid, userLid });

    if (!target) {
      throw new InvalidParameterError(`Marque a pessoa! Exemplo: ${PREFIX}unblacklist @pessoa`);
    }

    if (!setBlacklisted(remoteJid, target, false)) {
      throw new WarningError("Essa pessoa não está na lista negra.");
    }

    await sendSuccessReply(`@${onlyNumbers(target)} saiu da lista negra.`, [target]);
  },
};
