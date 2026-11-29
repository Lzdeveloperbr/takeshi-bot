import { randomInt } from "node:crypto";
import { PREFIX } from "../../../config.js";
import {
  CANTADAS_18,
  DESAFIOS_18,
  EU_NUNCA_18,
  PIADAS_18,
  VERDADES_18,
} from "../../../data/adulto.js";
import { WarningError } from "../../../errors/index.js";
import { getPrefix, isActiveGroupRestriction } from "../../../utils/database.js";
import { onlyNumbers } from "../../../utils/index.js";
import { resolveTarget } from "../../../utils/mentions.js";

const pick = (list) => list[randomInt(list.length)];

export default {
  name: "mais18",
  description: "Brincadeiras +18 em texto (verdade ou desafio, eu nunca, cantadas e piadas). Só onde um admin ligou o modo18.",
  commands: ["menu18", "mais18", "vd18", "verdade18", "desafio18", "eununca18", "cantada18", "piada18"],
  usage: `${PREFIX}menu18 (lista) | ${PREFIX}vd18 | ${PREFIX}eununca18 | ${PREFIX}cantada18 @pessoa | ${PREFIX}piada18`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ commandName, isGroup, remoteJid, userLid, fullArgs, isReply, replyLid, webMessage, sendReply, sendText, sendReact }) => {
    const prefix = getPrefix(remoteJid);

    if (!isGroup || !isActiveGroupRestriction(remoteJid, "modo-18")) {
      throw new WarningError(
        `🔞 A parte +18 está desligada aqui. Um admin de um grupo só de adultos pode ligar com ${prefix}modo18 1`,
      );
    }

    const name = webMessage?.pushName || "Você";

    switch (commandName) {
      case "vd18": {
        const isTruth = randomInt(2) === 0;
        await sendReact(isTruth ? "😏" : "🔥");
        await sendReply(isTruth ? `😏 *VERDADE +18* para ${name}:\n\n${pick(VERDADES_18)}` : `🔥 *DESAFIO +18* para ${name}:\n\n${pick(DESAFIOS_18)}`);
        return;
      }
      case "verdade18":
        await sendReact("😏");
        await sendReply(`😏 *VERDADE +18* para ${name}:\n\n${pick(VERDADES_18)}`);
        return;
      case "desafio18":
        await sendReact("🔥");
        await sendReply(`🔥 *DESAFIO +18* para ${name}:\n\n${pick(DESAFIOS_18)}`);
        return;
      case "eununca18":
        await sendReact("🙈");
        await sendText(`🙈 *${pick(EU_NUNCA_18)}*\n\nQuem já fez, manda 🔥`);
        return;
      case "cantada18": {
        const target = resolveTarget({ webMessage, fullArgs, isReply, replyLid, userLid });
        await sendReact("😈");
        if (target && target !== userLid) {
          await sendText(`😈 @${onlyNumbers(userLid)} para @${onlyNumbers(target)}:\n\n_"${pick(CANTADAS_18)}"_`, [userLid, target]);
        } else {
          await sendText(`😈 _"${pick(CANTADAS_18)}"_`);
        }
        return;
      }
      case "piada18":
        await sendReact("🤭");
        await sendReply(`🤭 ${pick(PIADAS_18)}`);
        return;
      default:
        await sendReply(
          `🔞 *PARTE +18*\n\n▢ ${prefix}vd18 — verdade ou desafio picante\n▢ ${prefix}verdade18 / ${prefix}desafio18\n▢ ${prefix}eununca18 — eu nunca +18\n▢ ${prefix}cantada18 @pessoa — cantada ousada\n▢ ${prefix}piada18 — humor adulto\n\n_Só para maiores de 18. Admins desligam com ${prefix}modo18 0_`,
        );
    }
  },
};
