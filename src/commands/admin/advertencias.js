import { PREFIX } from "../../config.js";
import { getPrefix } from "../../utils/database.js";
import { getAllWarns, getWarnLimit, listWarnedMembers, parseWarnTarget } from "../../utils/warnSystem.js";

const at = (jid) => `@${String(jid).split("@")[0]}`;

export default {
  name: "advertencias",
  description: "Mostra quem tem advertências no grupo, ou as advertências de um membro.",
  commands: ["advertencias", "warns", "ver-advertencias", "lista-advertencias"],
  usage: `${PREFIX}advertencias (todo o grupo)
${PREFIX}advertencias @membro`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ webMessage, fullArgs, isReply, replyLid, remoteJid, userLid, sendReply }) => {
    const limit = getWarnLimit(remoteJid);
    const { targetLid } = parseWarnTarget({ webMessage, fullArgs, isReply, replyLid, userLid });

    if (targetLid) {
      const valid = getAllWarns(remoteJid, targetLid).filter((warn) => warn.valid);

      if (!valid.length) {
        await sendReply(`✅ ${at(targetLid)} não tem advertências.`, [targetLid]);
        return;
      }

      const lines = valid.map(
        (warn, index) => `${index + 1}. _${warn.reason}_ (${new Date(warn.timestamp).toLocaleDateString("pt-BR")})`,
      );
      await sendReply(`📋 Advertências de ${at(targetLid)} (*${valid.length}/${limit}*):\n\n${lines.join("\n")}`, [targetLid]);
      return;
    }

    const members = listWarnedMembers(remoteJid);

    if (!members.length) {
      await sendReply(`✅ Ninguém tem advertências neste grupo. (Limite: ${limit})`);
      return;
    }

    const lines = members.slice(0, 30).map((member) => `• ${at(member.lid)} — *${member.count}/${limit}*`);
    await sendReply(
      `📋 *Advertências do grupo* (limite: ${limit})\n\n${lines.join("\n")}\n\nPara tirar uma: ${getPrefix(remoteJid)}unwarn @membro`,
      members.slice(0, 30).map((member) => member.lid),
    );
  },
};
