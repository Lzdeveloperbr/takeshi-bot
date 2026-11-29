import { PREFIX } from "../../config.js";
import { WarningError } from "../../errors/index.js";
import { drawRaffle, formatCoins } from "../../utils/economy.js";
import { onlyNumbers } from "../../utils/index.js";

export default {
  name: "sortear-rifa",
  description: "Sorteia a rifa do grupo: o vencedor leva todas as moedas arrecadadas.",
  commands: ["sortear-rifa", "sorteio-rifa", "rifa-sortear"],
  usage: `${PREFIX}sortear-rifa`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ isGroup, remoteJid, sendText, sendReact }) => {
    if (!isGroup) {
      throw new WarningError("Este comando só funciona em grupos.");
    }

    const result = drawRaffle(remoteJid);

    if (!result) {
      throw new WarningError(`Ninguém comprou bilhetes. Os membros compram com ${PREFIX}rifa comprar 1`);
    }

    await sendReact("🎉");
    await sendText(
      `🎉 *RESULTADO DA RIFA* 🎉\n\n🏆 @${onlyNumbers(result.winner)} ganhou *${formatCoins(result.pot)}*!\n🎫 Tinha ${result.tickets} de ${result.total} bilhete(s).\n\nUma nova rifa já começou: ${PREFIX}rifa comprar 1`,
      [result.winner],
    );
  },
};
