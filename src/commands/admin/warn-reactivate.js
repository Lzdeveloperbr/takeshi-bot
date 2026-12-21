import { BOT_LID, OWNER_LID, PREFIX } from "../../config.js";
import { DangerError, InvalidParameterError } from "../../errors/index.js";
import {
  getAllWarns,
  isProtectedFromWarns,
  parseWarnTarget,
  reactivateWarnByIndex,
} from "../../utils/warnSystem.js";

const at = (jid) => `@${String(jid).split("@")[0]}`;
const LIST_WORDS = ["lista", "list", "ver", "listar"];

export default {
  name: "warn-reactivate",
  description: "Devolve uma advertência que tinha sido tirada (a última ou a de número escolhido).",
  commands: ["warn-reactivate", "reativarwarn", "reativaradvertencia", "reativaradvt"],
  usage: `${PREFIX}reativar-advertencia @membro (devolve a última tirada)
${PREFIX}reativar-advertencia @membro 2
${PREFIX}reativar-advertencia @membro lista`,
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
    const removed = getAllWarns(remoteJid, targetLid).filter((warn) => !warn.valid);

    if (!removed.length) {
      await sendReply(`${at(targetLid)} não tem advertências tiradas para devolver.`, [targetLid]);
      return;
    }

    if (LIST_WORDS.includes(action)) {
      const lines = removed.map(
        (warn, index) => `${index + 1}. _${warn.reason}_ (${new Date(warn.timestamp).toLocaleDateString("pt-BR")})`,
      );
      await sendReply(`📋 Advertências tiradas de ${at(targetLid)}:\n\n${lines.join("\n")}`, [targetLid]);
      return;
    }

    const index = action && /^\d+$/.test(action) ? Number(action) - 1 : removed.length - 1;

    if (!reactivateWarnByIndex(remoteJid, targetLid, index)) {
      throw new InvalidParameterError(`Escolha um número de 1 a ${removed.length}.`);
    }

    await sendReply(`✅ Advertência nº ${index + 1} de ${at(targetLid)} devolvida.`, [targetLid]);
  },
};
