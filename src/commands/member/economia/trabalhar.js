import { randomInt } from "node:crypto";
import { PREFIX } from "../../../config.js";
import { TRABALHOS } from "../../../data/economia.js";
import { WarningError } from "../../../errors/index.js";
import { getPrefix } from "../../../utils/database.js";
import { claimTimedReward, formatCoins, formatDuration, WORK_COOLDOWN_MS } from "../../../utils/economy.js";

const BONUS_CHANCE = 0.15;

export default {
  name: "trabalhar",
  description: "Trabalha e ganha de 60 a 180 moedas (às vezes com bônus do chefe). Dá para usar 1 vez por hora.",
  commands: ["trabalhar", "trabalho", "work", "trampar", "trampo"],
  usage: `${PREFIX}trabalhar`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ isGroup, remoteJid, userLid, sendReply, sendReact }) => {
    if (!isGroup) {
      throw new WarningError("A economia funciona dentro dos grupos.");
    }

    const [emoji, job] = TRABALHOS[randomInt(TRABALHOS.length)];
    const pay = randomInt(60, 181);
    const bonus = Math.random() < BONUS_CHANCE ? randomInt(50, 101) : 0;
    const result = claimTimedReward(remoteJid, userLid, "lastWork", WORK_COOLDOWN_MS, pay + bonus);

    if (!result.ok) {
      throw new WarningError(
        result.reason === "jailed"
          ? `Você está preso! 🚔 Só volta a trabalhar quando sair, em *${formatDuration(result.waitMs)}*.`
          : `Você está cansado! 😮‍💨 Descanse e volte a trabalhar em *${formatDuration(result.waitMs)}*.`,
      );
    }

    const bonusText = bonus ? `\n🤑 O chefe gostou e deu *${formatCoins(bonus)}* de bônus!` : "";

    await sendReact(emoji);
    await sendReply(
      `${emoji} Você ${job} e ganhou *${formatCoins(pay)}*!${bonusText}\n\n👛 Saldo: *${formatCoins(result.balance)}*\n_Volte em 1 hora • ${getPrefix(remoteJid)}pescar e ${getPrefix(remoteJid)}crime também dão moedas_`,
    );
  },
};
