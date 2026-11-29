import { PREFIX } from "../../../config.js";
import { InvalidParameterError, WarningError } from "../../../errors/index.js";
import { formatCoins, formatDuration, STEAL_SUCCESS_CHANCE, steal } from "../../../utils/economy.js";
import { onlyNumbers } from "../../../utils/index.js";
import { resolveTarget } from "../../../utils/mentions.js";

export default {
  name: "roubar",
  description: `Tenta roubar moedas da carteira de alguém (${STEAL_SUCCESS_CHANCE * 100}% de chance). Se for pego, paga multa ou vai preso!`,
  commands: ["roubar", "steal", "assaltar"],
  usage: `${PREFIX}roubar @pessoa`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ isGroup, remoteJid, userLid, fullArgs, isReply, replyLid, webMessage, sendText, sendReact }) => {
    if (!isGroup) {
      throw new WarningError("A economia funciona dentro dos grupos.");
    }

    const target = resolveTarget({ webMessage, fullArgs, isReply, replyLid, userLid });

    if (!target) {
      throw new InvalidParameterError(`Marque quem você quer roubar! Exemplo: ${PREFIX}roubar @pessoa`);
    }

    if (target === userLid) {
      throw new WarningError("Roubar de si mesmo? 🤨");
    }

    const result = steal(remoteJid, userLid, target);
    const thief = `@${onlyNumbers(userLid)}`;
    const victim = `@${onlyNumbers(target)}`;
    const mentions = [userLid, target];

    switch (result.result) {
      case "jailed":
        throw new WarningError(`Você está preso! 🚔 Sai em ${formatDuration(result.waitMs)}.`);
      case "cooldown":
        throw new WarningError(`A polícia está de olho em você. Tente de novo em ${formatDuration(result.waitMs)}.`);
      case "poor":
        throw new WarningError("Essa pessoa está sem moedas na carteira (o banco não dá para roubar). 😅");
      case "success":
        await sendReact("🦹");
        await sendText(`🦹 ${thief} roubou *${formatCoins(result.amount)}* de ${victim}!\n\n💡 Dica: guarde moedas com ${PREFIX}depositar`, mentions);
        return;
      case "caught":
        await sendReact("🚨");
        await sendText(`🚨 ${thief} foi pego tentando roubar ${victim} e pagou *${formatCoins(result.fine)}* de multa para a vítima!`, mentions);
        return;
      default:
        await sendReact("🚔");
        await sendText(`🚔 ${thief} foi pego roubando ${victim} e, sem dinheiro para a multa, foi *preso* por ${formatDuration(result.waitMs)}!`, mentions);
    }
  },
};
