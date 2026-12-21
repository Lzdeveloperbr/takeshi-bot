import { randomInt } from "node:crypto";
import { PREFIX } from "../../../config.js";
import { TERMO_PALAVRAS } from "../../../data/jogos.js";
import { getPrefix } from "../../../utils/database.js";
import { addCoins, formatCoins } from "../../../utils/economy.js";
import { addPoint, endGame, getGame, startGame } from "../../../utils/games.js";
import { onlyNumbers } from "../../../utils/index.js";
import { normalizeWord, scoreTermo, termoDiscardedLetters, termoRow } from "../../../utils/wordGames.js";

const MAX_GUESSES = 6;
const GIVE_UP_WORDS = ["pular", "desistir", "parar", "revelar"];

/** Prêmio diminui a cada tentativa: 150, 130, 110, 90, 70, 50. */
export const termoReward = (attempts) => Math.max(50, 150 - (attempts - 1) * 20);

function board(game) {
  const rows = game.guesses.map(({ guess, result }) => termoRow(guess, result));
  const empty = Array(MAX_GUESSES - game.guesses.length).fill("⬜⬜⬜⬜⬜");
  const discarded = termoDiscardedLetters(game.guesses);

  return `${[...rows, ...empty].join("\n")}${discarded.length ? `\n\n🚫 Fora: ${discarded.join(" ").toUpperCase()}` : ""}`;
}

export default {
  name: "termo",
  description: "Adivinhe a palavra de 5 letras em até 6 tentativas (o grupo todo joga junto).",
  commands: ["termo", "wordle", "palavra-secreta"],
  usage: `${PREFIX}termo (começa) | ${PREFIX}termo carta (chuta uma palavra) | ${PREFIX}termo pular (desiste)`,
  cooldownSeconds: 1,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, remoteJid, userLid, sendReply, sendText, sendReact }) => {
    const prefix = getPrefix(remoteJid);
    const input = normalizeWord(fullArgs);
    let game = getGame(remoteJid, "termo");

    if (game && GIVE_UP_WORDS.includes(input)) {
      endGame(remoteJid, "termo");
      await sendReact("🏳️");
      await sendReply(`🏳️ Desistiram! A palavra era *${game.display.toUpperCase()}*.\nJogue de novo com ${prefix}termo`);
      return;
    }

    if (!game) {
      const word = TERMO_PALAVRAS[randomInt(TERMO_PALAVRAS.length)];
      game = startGame(remoteJid, "termo", { word: normalizeWord(word), display: word, guesses: [] });

      await sendReact("🟩");
      await sendReply(`🟩 *TERMO* — descubra a palavra de *5 letras*!

Chute com *${prefix}termo palavra* (o grupo todo tem ${MAX_GUESSES} tentativas).
🟩 letra certa no lugar certo
🟨 a letra existe, mas em outro lugar
⬛ a letra não está na palavra

Quem acertar ganha até *${formatCoins(termoReward(1))}*!${input ? "\n\n_Comecei um jogo novo: chute de novo!_" : ""}`);
      return;
    }

    if (!input) {
      await sendReply(`🟩 *TERMO* — tentativa ${game.guesses.length + 1}/${MAX_GUESSES}\n\n${board(game)}\n\nChute com *${prefix}termo palavra*`);
      return;
    }

    const guess = input.replace(/ /g, "");

    if (guess.length !== 5) {
      await sendReply(`A palavra tem *5 letras*! Exemplo: ${prefix}termo carta`);
      return;
    }

    if (game.guesses.some((item) => item.guess === guess)) {
      await sendReply(`Essa palavra já foi tentada! 😅\n\n${board(game)}`);
      return;
    }

    const result = scoreTermo(game.word, guess);
    game.guesses.push({ guess, result, by: userLid });

    if (guess === game.word) {
      endGame(remoteJid, "termo");
      const attempts = game.guesses.length;
      const reward = termoReward(attempts);
      const points = addPoint(remoteJid, userLid, 3);
      addCoins(remoteJid, userLid, reward);

      await sendReact("🎉");
      await sendText(
        `${board(game)}\n\n🎉 @${onlyNumbers(userLid)} acertou em *${attempts}* ${attempts === 1 ? "tentativa" : "tentativas"}! A palavra era *${game.display.toUpperCase()}*.\n🏅 Pontos: *${points}* | 💰 +${formatCoins(reward)}`,
        [userLid],
      );
      return;
    }

    if (game.guesses.length >= MAX_GUESSES) {
      endGame(remoteJid, "termo");
      await sendReact("💀");
      await sendReply(`${board(game)}\n\n💀 Acabaram as tentativas! A palavra era *${game.display.toUpperCase()}*.\nJogue de novo com ${prefix}termo`);
      return;
    }

    await sendReact(result.includes("correct") || result.includes("present") ? "🟨" : "⬛");
    await sendReply(`🟩 *TERMO* — tentativa ${game.guesses.length + 1}/${MAX_GUESSES}\n\n${board(game)}`);
  },
};
