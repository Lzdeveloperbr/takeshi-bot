import { PREFIX } from "../../../config.js";
import { PESCARIA, RARIDADES } from "../../../data/economia.js";
import { WarningError } from "../../../errors/index.js";
import { getPrefix } from "../../../utils/database.js";
import {
  claimTimedReward,
  FISH_COOLDOWN_MS,
  formatCoins,
  formatDuration,
  pickWeighted,
} from "../../../utils/economy.js";

/** Sorteia o que vem no anzol. Retorna { emoji, name, rarity, value }. */
export function fish(random = Math.random) {
  const [emoji, name, rarity, min, max] = pickWeighted(PESCARIA, random);
  const value = min + Math.floor(random() * (max - min + 1));
  return { emoji, name, rarity, value };
}

export default {
  name: "pescar",
  description: "Vai pescar e vende o que pegar: pode vir lixo, peixe comum ou até um tesouro lendário! Dá para usar a cada 30 minutos.",
  commands: ["pescar", "pesca", "pescaria", "fish"],
  usage: `${PREFIX}pescar`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ isGroup, remoteJid, userLid, sendReply, sendReact }) => {
    if (!isGroup) {
      throw new WarningError("A economia funciona dentro dos grupos.");
    }

    const caught = fish();
    const result = claimTimedReward(remoteJid, userLid, "lastFish", FISH_COOLDOWN_MS, caught.value);

    if (!result.ok) {
      throw new WarningError(
        result.reason === "jailed"
          ? `Você está preso! 🚔 Sem pescaria até sair, em *${formatDuration(result.waitMs)}*.`
          : `Os peixes fugiram! 🎣 Tente pescar de novo em *${formatDuration(result.waitMs)}*.`,
      );
    }

    const sold =
      caught.rarity === "lixo"
        ? caught.value
          ? `Vendeu para a reciclagem por *${formatCoins(caught.value)}*. 😅`
          : "Nem a reciclagem quis. 😅"
        : `Vendeu por *${formatCoins(caught.value)}*!`;
    const legendary = caught.rarity === "lendário" ? "\n\n🎉🎉 *PESCA LENDÁRIA!* 🎉🎉" : "";

    await sendReact(caught.emoji);
    await sendReply(
      `🎣 Você pescou ${caught.name} ${caught.emoji}\n🏷️ Raridade: *${RARIDADES[caught.rarity]}*\n💰 ${sold}${legendary}\n\n👛 Saldo: *${formatCoins(result.balance)}*\n_Volte em 30 minutos • ${getPrefix(remoteJid)}trabalhar também dá moedas_`,
    );
  },
};
