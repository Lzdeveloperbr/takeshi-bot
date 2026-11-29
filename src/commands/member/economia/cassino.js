import { PREFIX } from "../../../config.js";
import { InvalidParameterError, WarningError } from "../../../errors/index.js";
import { formatCoins, getBalance, parseAmount, settleBet, spinSlots } from "../../../utils/economy.js";

const MIN_BET = 10;

export default {
  name: "cassino",
  description: "Caça-níquel: 3 iguais pagam 5x (três 7️⃣ pagam 10x), 2 iguais pagam 1,5x.",
  commands: ["cassino", "slot", "slots", "cacaniquel", "caca-niquel"],
  usage: `${PREFIX}cassino 100`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ isGroup, remoteJid, userLid, args, sendReply, sendReact }) => {
    if (!isGroup) {
      throw new WarningError("A economia funciona dentro dos grupos.");
    }

    const balance = getBalance(remoteJid, userLid);
    const bet = parseAmount(args[0], balance);

    if (!bet || bet < MIN_BET) {
      throw new InvalidParameterError(`Aposte pelo menos ${MIN_BET} moedas. Exemplo: ${PREFIX}cassino 100`);
    }

    const { reels, multiplier } = spinSlots();
    const result = settleBet(remoteJid, userLid, bet, multiplier);

    if (!result.ok) {
      throw new WarningError(`Saldo insuficiente! Você tem ${formatCoins(balance)}.`);
    }

    const outcome =
      multiplier >= 5
        ? `🎉 *JACKPOT!* Ganhou ${formatCoins(result.change)}`
        : multiplier > 1
          ? `😃 Dois iguais! Ganhou ${formatCoins(result.change)}`
          : `😢 Perdeu ${formatCoins(bet)}`;

    await sendReact(multiplier > 1 ? "🎰" : "💸");
    await sendReply(`🎰 *CASSINO*\n\n┃ ${reels.join(" ┃ ")} ┃\n\n${outcome}\n👛 Saldo: ${formatCoins(result.balance)}`);
  },
};
