import { randomInt } from "node:crypto";
import { PREFIX } from "../../../config.js";
import { FORCA } from "../../../data/diversao.js";
import { getPrefix } from "../../../utils/database.js";
import { addCoins, formatCoins } from "../../../utils/economy.js";
import { addPoint, endGame, getGame, startGame } from "../../../utils/games.js";
import { onlyNumbers } from "../../../utils/index.js";
import { normalizeWord, revealHint, scramble } from "../../../utils/wordGames.js";

const REWARD = 60;
const HINT_COST = 15;
const HINT_WORDS = ["dica", "ajuda"];
const GIVE_UP_WORDS = ["pular", "desistir", "parar", "revelar"];

/** Palavras da forca que servem para anagrama: uma palavra só, de 5 a 10 letras. */
export const ANAGRAM_WORDS = Object.entries(FORCA).flatMap(([category, words]) =>
  words
    .map((word) => normalizeWord(word))
    .filter((word) => /^[a-z]{5,10}$/.test(word))
    .map((word) => ({ category, word })),
);

const spaced = (text) => text.toUpperCase().split("").join(" ");

function challenge(game, prefix) {
  const reward = Math.max(HINT_COST, REWARD - game.hints * HINT_COST);
  const hint = game.hints ? `\n🔍 Começa com: *${revealHint(game.word, game.hints)}*` : "";

  return `🔀 *ANAGRAMA*

Desembaralhe: *${spaced(game.scrambled)}*
🏷️ Dica: *${game.category}* (${game.word.length} letras)${hint}

Responda com *${prefix}anagrama palavra*. Vale *${formatCoins(reward)}*!
_${prefix}anagrama dica mostra uma letra • ${prefix}anagrama pular desiste_`;
}

export default {
  name: "anagrama",
  description: "Desembaralhe a palavra: quem acertar primeiro ganha moedas!",
  commands: ["anagrama", "anagramas", "embaralhada", "desembaralhar"],
  usage: `${PREFIX}anagrama (começa) | ${PREFIX}anagrama resposta | ${PREFIX}anagrama dica | ${PREFIX}anagrama pular`,
  cooldownSeconds: 1,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, remoteJid, userLid, sendReply, sendText, sendReact }) => {
    const prefix = getPrefix(remoteJid);
    const input = normalizeWord(fullArgs).replace(/ /g, "");
    const game = getGame(remoteJid, "anagrama");

    if (!game) {
      const { category, word } = ANAGRAM_WORDS[randomInt(ANAGRAM_WORDS.length)];
      const created = startGame(remoteJid, "anagrama", { category, word, scrambled: scramble(word), hints: 0 });
      const notice = input ? "_Não tinha jogo valendo, então comecei um novo:_\n\n" : "";

      await sendReact("🔀");
      await sendReply(`${notice}${challenge(created, prefix)}`);
      return;
    }

    if (!input) {
      await sendReply(challenge(game, prefix));
      return;
    }

    if (GIVE_UP_WORDS.includes(input)) {
      endGame(remoteJid, "anagrama");
      await sendReact("🏳️");
      await sendReply(`🏳️ Desistiram! A palavra era *${game.word.toUpperCase()}*.\nJogue de novo com ${prefix}anagrama`);
      return;
    }

    if (HINT_WORDS.includes(input)) {
      if (game.hints >= game.word.length - 2) {
        await sendReply(`Já mostrei letras demais! 😅\n\n${challenge(game, prefix)}`);
        return;
      }

      game.hints++;
      await sendReact("🔍");
      await sendReply(challenge(game, prefix));
      return;
    }

    if (input !== game.word) {
      await sendReact("❌");
      return;
    }

    endGame(remoteJid, "anagrama");
    const reward = Math.max(HINT_COST, REWARD - game.hints * HINT_COST);
    const points = addPoint(remoteJid, userLid, 2);
    addCoins(remoteJid, userLid, reward);

    await sendReact("🎉");
    await sendText(
      `🎉 @${onlyNumbers(userLid)} acertou! A palavra era *${game.word.toUpperCase()}*.\n🏅 Pontos: *${points}* | 💰 +${formatCoins(reward)}`,
      [userLid],
    );
  },
};
