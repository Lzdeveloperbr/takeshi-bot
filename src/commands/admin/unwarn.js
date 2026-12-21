import { BOT_LID, OWNER_LID, PREFIX } from "../../config.js";
import { DangerError, InvalidParameterError } from "../../errors/index.js";
import {
  getAllWarns,
  getWarnLimit,
  isProtectedFromWarns,
  parseWarnTarget,
  removeLastWarn,
  revokeWarnByIndex,
} from "../../utils/warnSystem.js";

const at = (jid) => `@${String(jid).split("@")[0]}`;
const LIST_WORDS = ["lista", "list", "ver", "listar"];

export default {
  name: "unwarn",
  description: "Tira uma advertência de um membro (a última ou a de número escolhido), ou lista as advertências dele.",
  commands: ["unwarn", "perdoaradvertência", "perdoaradvt", "removeradvertencia", "advtremove", "tirar-advertencia"],
  usage: `${PREFIX}unwarn @membro (tira a última)
${PREFIX}unwarn @membro 2 (tira a advertência nº 2)
${PREFIX}unwarn @membro lista (mostra as advertências)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ webMessage, fullArgs, isReply, replyLid, remoteJid, userLid, socket, sendReply }) => {
    const { targetLid, rest } = parseWarnTarget({ webMessage, fullArgs, isReply, replyLid, userLid });

    if (!targetLid) {
      throw new InvalidParameterError("Marque o membro (@) ou responda a uma mensagem dele.");
    }

    if (isProtectedFromWarns(targetLid, { ownerLid: OWNER_LID, botLids: [BOT_LID, socket?.user?.lid, socket?.user?.id] })) {
      throw new DangerError("Não é possível mudar as advertências desse usuário.");
    }

    const action = rest[0]?.toLowerCase();
    const valid = getAllWarns(remoteJid, targetLid).filter((warn) => warn.valid);
    const limit = getWarnLimit(remoteJid);

    if (!valid.length) {
      await sendReply(`✅ ${at(targetLid)} não tem advertências.`, [targetLid]);
      return;
    }

    if (LIST_WORDS.includes(action)) {
      const lines = valid.map(
        (warn, index) => `${index + 1}. _${warn.reason}_ (${new Date(warn.timestamp).toLocaleDateString("pt-BR")})`,
      );
      await sendReply(`📋 Advertências de ${at(targetLid)} (${valid.length}/${limit}):\n\n${lines.join("\n")}`, [targetLid]);
      return;
    }

    if (action && /^\d+$/.test(action)) {
      const index = Number(action) - 1;

      if (!revokeWarnByIndex(remoteJid, targetLid, index)) {
        throw new InvalidParameterError(`Escolha um número de 1 a ${valid.length}.`);
      }

      await sendReply(`✅ Advertência nº ${index + 1} de ${at(targetLid)} removida. Agora: *${valid.length - 1}/${limit}*`, [targetLid]);
      return;
    }

    const remaining = removeLastWarn(remoteJid, targetLid);
    await sendReply(`✅ Última advertência de ${at(targetLid)} removida. Agora: *${remaining}/${limit}*`, [targetLid]);
  },
};
