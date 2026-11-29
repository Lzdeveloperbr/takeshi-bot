import { randomInt } from "node:crypto";
import { PREFIX } from "../../../config.js";
import { InvalidParameterError, WarningError } from "../../../errors/index.js";
import { formatCoins, getBalance, parseAmount, settleBet } from "../../../utils/economy.js";

const MIN_BET = 10;
// 1 bala em 6: perder tudo 1/6 das vezes, ganhar 20% nas outras 5/6.
const WIN_MULTIPLIER = 1.2;

export default {
  name: "roleta",
  description: "Roleta-russa: 1 chance em 6 de perder a aposta; senão ganha 20%.",
  commands: ["roleta", "roleta-russa", "roletarussa"],
  usage: `${PREFIX}roleta 100`,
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
      throw new InvalidParameterError(`Aposte pelo menos ${MIN_BET} moedas. Exemplo: ${PREFIX}roleta 100`);
    }

    const shot = randomInt(6) === 0;
    const result = settleBet(remoteJid, userLid, bet, shot ? 0 : WIN_MULTIPLIER);

    if (!result.ok) {
      throw new WarningError(`Saldo insuficiente! Você tem ${formatCoins(balance)}.`);
    }

    await sendReact(shot ? "💀" : "😮‍💨");
    await sendReply(
      shot
        ? `🔫 *BANG!* Você perdeu ${formatCoins(bet)}...\n👛 Saldo: ${formatCoins(result.balance)}`
        : `🔫 *click...* Sobreviveu! +${formatCoins(result.change)}\n👛 Saldo: ${formatCoins(result.balance)}`,
    );
  },
};
