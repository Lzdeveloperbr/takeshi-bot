import { PREFIX } from "../../../config.js";
import { InvalidParameterError, WarningError } from "../../../errors/index.js";
import { getRaffle } from "../../../utils/database.js";
import { buyRaffleTickets, formatCoins, RAFFLE_TICKET_PRICE } from "../../../utils/economy.js";
import { onlyNumbers } from "../../../utils/index.js";

export default {
  name: "rifa",
  description: `Rifa do grupo: cada bilhete custa ${RAFFLE_TICKET_PRICE} moedas e o prêmio é tudo o que foi arrecadado.`,
  commands: ["rifa", "loteria", "bilhete"],
  usage: `${PREFIX}rifa (vê a rifa) | ${PREFIX}rifa comprar 3`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ isGroup, remoteJid, userLid, args, sendReply, sendText }) => {
    if (!isGroup) {
      throw new WarningError("A rifa funciona dentro dos grupos.");
    }

    const action = (args[0] || "").toLowerCase().split(/\s+/);

    if (["comprar", "compra", "buy"].includes(action[0])) {
      const quantity = Number.parseInt(action[1] || args[1] || "1", 10);

      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
        throw new InvalidParameterError(`Compre de 1 a 100 bilhetes. Exemplo: ${PREFIX}rifa comprar 3`);
      }

      const result = buyRaffleTickets(remoteJid, userLid, quantity);

      if (!result.ok) {
        throw new WarningError(`Saldo insuficiente! ${quantity} bilhete(s) custam ${formatCoins(result.cost)}.`);
      }

      await sendReply(
        `🎟️ Você comprou *${quantity}* bilhete(s)!\nAgora tem ${result.tickets} bilhete(s).\n💰 Prêmio acumulado: *${formatCoins(result.pot)}*\n\nUm admin sorteia com ${PREFIX}sortear-rifa`,
      );
      return;
    }

    const raffle = getRaffle(remoteJid);
    const entries = Object.entries(raffle.tickets).sort(([, a], [, b]) => b - a);
    const total = entries.reduce((sum, [, count]) => sum + count, 0);

    if (!total) {
      await sendReply(
        `🎟️ *RIFA DO GRUPO*\n\nNinguém comprou bilhetes ainda.\nCada bilhete custa ${formatCoins(RAFFLE_TICKET_PRICE)}.\nCompre com ${PREFIX}rifa comprar 1`,
      );
      return;
    }

    await sendText(
      `🎟️ *RIFA DO GRUPO*\n\n💰 Prêmio: *${formatCoins(raffle.pot)}*\n🎫 Bilhetes: ${total}\n\n${entries
        .slice(0, 15)
        .map(([id, count]) => `▢ @${onlyNumbers(id)} — ${count} (${Math.round((count / total) * 100)}%)`)
        .join("\n")}\n\nCompre com ${PREFIX}rifa comprar 1`,
      entries.slice(0, 15).map(([id]) => id),
    );
  },
};
