import { PREFIX } from "../../../config.js";
import { WarningError } from "../../../errors/index.js";
import { getGroupMarriages, getMarriage, getPrefix } from "../../../utils/database.js";
import { onlyNumbers } from "../../../utils/index.js";
import { formatMarriageDate, listCouples, marriageAge } from "../../../utils/marriage.js";
import { resolveTarget } from "../../../utils/mentions.js";

const tag = (memberId) => `@${onlyNumbers(memberId)}`;
const LIST_WORDS = ["lista", "casais", "todos", "grupo"];
const MAX_COUPLES = 30;

export default {
  name: "casamento",
  description: "Mostra com quem você (ou a pessoa marcada) está casado. Use /casais para ver todos os casais do grupo.",
  commands: ["casamento", "casada", "casado", "casais", "conjuge", "cônjuge"],
  usage: `${PREFIX}casamento | ${PREFIX}casamento @pessoa | ${PREFIX}casais`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ isGroup, remoteJid, userLid, commandName, fullArgs, isReply, replyLid, webMessage, sendText, sendReply }) => {
    if (!isGroup) {
      throw new WarningError("O casamento funciona dentro dos grupos.");
    }

    const prefix = getPrefix(remoteJid);
    const wantsList = commandName === "casais" || LIST_WORDS.includes(String(fullArgs || "").trim().toLowerCase());

    if (wantsList) {
      const couples = listCouples(getGroupMarriages(remoteJid));

      if (!couples.length) {
        await sendReply(`💔 Ninguém está casado neste grupo ainda.\nPeça alguém com ${prefix}casar @pessoa`);
        return;
      }

      const shown = couples.slice(0, MAX_COUPLES);
      const lines = shown.map(({ a, b, since }, i) => `${i + 1}. ${tag(a)} 💍 ${tag(b)} — ${marriageAge(since)}`);
      const more = couples.length > shown.length ? `\n_...e mais ${couples.length - shown.length} casais_` : "";

      await sendText(
        `💑 *CASAIS DO GRUPO* (${couples.length})\n\n${lines.join("\n")}${more}`,
        shown.flatMap(({ a, b }) => [a, b]),
      );
      return;
    }

    const target = resolveTarget({ webMessage, fullArgs, isReply, replyLid, userLid }) || userLid;
    const marriage = getMarriage(remoteJid, target);
    const who = target === userLid ? "Você" : tag(target);

    if (!marriage) {
      const tip = target === userLid ? `\nPeça alguém em casamento com ${prefix}casar @pessoa` : "";
      await sendText(`💔 ${who} está solteiro(a).${tip}`, [target]);
      return;
    }

    await sendText(
      `💑 ${who} está casado(a) com ${tag(marriage.partner)} ${marriageAge(marriage.since)}!\n📅 Casaram em ${formatMarriageDate(marriage.since)}`,
      [target, marriage.partner],
    );
  },
};
