import { PREFIX } from "../../config.js";
import { InvalidParameterError, WarningError } from "../../errors/index.js";
import { addCoins, formatCoins } from "../../utils/economy.js";
import { onlyNumbers } from "../../utils/index.js";
import { resolveTarget } from "../../utils/mentions.js";

export default {
  name: "dar-moedas",
  description: "Dá (ou tira, com valor negativo) moedas de alguém no grupo.",
  commands: ["dar-moedas", "add-moedas", "give"],
  usage: `${PREFIX}dar-moedas @pessoa 500  (ou -500 para tirar)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ isGroup, remoteJid, userLid, fullArgs, isReply, replyLid, webMessage, sendText }) => {
    if (!isGroup) {
      throw new WarningError("A economia funciona dentro dos grupos.");
    }

    const target = resolveTarget({ webMessage, fullArgs, isReply, replyLid, userLid });
    const amount = Number.parseInt(fullArgs.replace(/@\d+/g, " ").match(/-?\b\d+\b/)?.[0], 10);

    if (!target || !Number.isInteger(amount) || amount === 0) {
      throw new InvalidParameterError(`Use: ${PREFIX}dar-moedas @pessoa 500`);
    }

    const balance = addCoins(remoteJid, target, amount);

    await sendText(
      `👑 ${amount > 0 ? "Deu" : "Tirou"} *${formatCoins(Math.abs(amount))}* ${amount > 0 ? "para" : "de"} @${onlyNumbers(target)}.\n👛 Saldo agora: ${formatCoins(balance)}`,
      [target],
    );
  },
};
