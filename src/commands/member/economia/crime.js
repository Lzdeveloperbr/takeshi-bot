import { randomInt } from "node:crypto";
import { PREFIX } from "../../../config.js";
import { CRIMES, FLAGRAS } from "../../../data/economia.js";
import { WarningError } from "../../../errors/index.js";
import { getPrefix } from "../../../utils/database.js";
import { commitCrime, CRIME_SUCCESS_CHANCE, formatCoins, formatDuration } from "../../../utils/economy.js";

export default {
  name: "crime",
  description: `Arrisca um crime (de brincadeira): ${CRIME_SUCCESS_CHANCE * 100}% de chance de ganhar 250 a 600 moedas, senão paga multa ou vai preso. Dá para usar a cada 2 horas.`,
  commands: ["crime", "crimes", "cometer-crime", "assalto"],
  usage: `${PREFIX}crime`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ isGroup, remoteJid, userLid, sendReply, sendReact }) => {
    if (!isGroup) {
      throw new WarningError("A economia funciona dentro dos grupos.");
    }

    const [emoji, crime] = CRIMES[randomInt(CRIMES.length)];
    const result = commitCrime(remoteJid, userLid);
    const prefix = getPrefix(remoteJid);

    switch (result.result) {
      case "jailed":
        throw new WarningError(`Você está preso! 🚔 Sai em *${formatDuration(result.waitMs)}*.`);
      case "cooldown":
        throw new WarningError(`A polícia está te procurando! 👮 Fique na moita por *${formatDuration(result.waitMs)}*.`);
      case "success":
        await sendReact("🦹");
        await sendReply(
          `${emoji} Você ${crime} e saiu com *${formatCoins(result.amount)}*! 🦹\n\n👛 Saldo: *${formatCoins(result.balance)}*\n💡 Guarde no banco antes que roubem: ${prefix}depositar tudo`,
        );
        return;
      case "fined":
        await sendReact("🚨");
        await sendReply(
          `${emoji} Você ${crime}, ${FLAGRAS[randomInt(FLAGRAS.length)]}! 🚨\nPagou *${formatCoins(result.fine)}* de multa.\n\n👛 Saldo: *${formatCoins(result.balance)}*`,
        );
        return;
      default:
        await sendReact("🚔");
        await sendReply(
          `${emoji} Você ${crime}, ${FLAGRAS[randomInt(FLAGRAS.length)]}! 🚔\nSem dinheiro para a multa, foi *preso* por ${formatDuration(result.waitMs)}.\n_Preso não pode trabalhar, pescar nem roubar._`,
        );
    }
  },
};
