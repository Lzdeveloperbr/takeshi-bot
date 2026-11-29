import { PREFIX } from "../../../config.js";
import { WarningError } from "../../../errors/index.js";
import { formatCoins, getRichest } from "../../../utils/economy.js";
import { getWallet } from "../../../utils/database.js";
import { onlyNumbers } from "../../../utils/index.js";
import { resolveTarget } from "../../../utils/mentions.js";

export default {
  name: "carteira",
  description: "Mostra suas moedas (ou as de quem você marcar/responder).",
  commands: ["carteira", "saldo-moedas", "wallet", "bal"],
  usage: `${PREFIX}carteira (ou ${PREFIX}carteira @pessoa)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ isGroup, remoteJid, userLid, fullArgs, isReply, replyLid, webMessage, sendText }) => {
    if (!isGroup) {
      throw new WarningError("A economia funciona dentro dos grupos.");
    }

    const target = resolveTarget({ webMessage, fullArgs, isReply, replyLid, userLid }) || userLid;
    const { coins, bank, jailUntil } = getWallet(remoteJid, target);
    const position = getRichest(remoteJid, 1000).findIndex(([id]) => id === target);

    const jailed = jailUntil > Date.now() ? "\n🚔 Está preso!" : "";

    await sendText(
      `👛 *Carteira de @${onlyNumbers(target)}*\n\n👛 Carteira: ${formatCoins(coins)}\n🏦 Banco: ${formatCoins(bank)}\n💰 Total: ${formatCoins(coins + bank)}${position >= 0 ? `\n🏆 ${position + 1}º mais rico do grupo` : ""}${jailed}\n\nGanhe moedas com ${PREFIX}diario e nos jogos. Guarde no banco com ${PREFIX}depositar para não ser roubado.`,
      [target],
    );
  },
};
