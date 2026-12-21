import { PREFIX } from "../../../config.js";
import { WarningError } from "../../../errors/index.js";
import { getPrefix, removeMarriage } from "../../../utils/database.js";
import { onlyNumbers } from "../../../utils/index.js";
import { marriageAge } from "../../../utils/marriage.js";

const tag = (memberId) => `@${onlyNumbers(memberId)}`;

export default {
  name: "divorciar",
  description: "Termina o seu casamento no grupo.",
  commands: ["divorciar", "divorcio", "divórcio", "separar"],
  usage: `${PREFIX}divorciar`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ isGroup, remoteJid, userLid, sendText, sendReact }) => {
    if (!isGroup) {
      throw new WarningError("O casamento funciona dentro dos grupos.");
    }

    const marriage = removeMarriage(remoteJid, userLid);

    if (!marriage) {
      throw new WarningError(`Você não está casado(a). 😅 Peça alguém com ${getPrefix(remoteJid)}casar @pessoa`);
    }

    const together = marriageAge(marriage.since).replace(/^há /, "").replace(/^desde hoje$/, "menos de um dia");

    await sendReact("💔");
    await sendText(
      `💔 ${tag(userLid)} e ${tag(marriage.partner)} se divorciaram depois de ${together} de casamento.`,
      [userLid, marriage.partner],
    );
  },
};
