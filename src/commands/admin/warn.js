import { BOT_LID, OWNER_LID, PREFIX } from "../../config.js";
import { DangerError, InvalidParameterError, WarningError } from "../../errors/index.js";
import { addWarn, getWarnLimit, isProtectedFromWarns, parseWarnTarget } from "../../utils/warnSystem.js";

const at = (jid) => `@${String(jid).split("@")[0]}`;

export default {
  name: "warn",
  description: "Dá uma advertência a um membro. Ao chegar no limite (padrão: 3), ele é removido do grupo.",
  commands: ["warn", "advertir", "adverter", "advt", "advertencia"],
  usage: `${PREFIX}warn @membro motivo

ou responda à mensagem do membro com ${PREFIX}warn motivo`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ webMessage, fullArgs, isReply, replyLid, remoteJid, userLid, socket, sendReply }) => {
    const { targetLid, rest } = parseWarnTarget({ webMessage, fullArgs, isReply, replyLid, userLid });

    if (!targetLid) {
      throw new InvalidParameterError("Marque o membro (@) ou responda a uma mensagem dele.");
    }

    if (isProtectedFromWarns(targetLid, { userLid, ownerLid: OWNER_LID, botLids: [BOT_LID, socket?.user?.lid, socket?.user?.id] })) {
      throw new DangerError("Não é possível advertir esse usuário.");
    }

    const reason = rest.join(" ").trim() || "Sem motivo informado";
    const count = addWarn(remoteJid, targetLid, reason);
    const limit = getWarnLimit(remoteJid);

    await sendReply(
      `⚠️ ${at(targetLid)} recebeu uma advertência!

📝 Motivo: _${reason}_
📊 Total: *${count}/${limit}*${count < limit ? `\n\nCom ${limit} advertências, a pessoa é removida do grupo.` : ""}`,
      [targetLid],
    );

    if (count < limit) {
      return;
    }

    try {
      await socket.groupParticipantsUpdate(remoteJid, [targetLid], "remove");
    } catch {
      throw new WarningError("Chegou no limite, mas não consegui remover: eu preciso ser admin do grupo.");
    }

    await sendReply(`🚫 ${at(targetLid)} chegou no limite de advertências e foi removido(a) do grupo.`, [targetLid]);
  },
};
