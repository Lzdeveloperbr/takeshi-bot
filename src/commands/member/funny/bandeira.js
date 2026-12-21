import { randomInt } from "node:crypto";
import { PREFIX } from "../../../config.js";
import { BANDEIRAS } from "../../../data/jogos.js";
import { getPrefix } from "../../../utils/database.js";
import { addCoins, formatCoins } from "../../../utils/economy.js";
import { addPoint, endGame, getGame, startGame } from "../../../utils/games.js";
import { onlyNumbers } from "../../../utils/index.js";
import { flagEmoji, matchesAnswer, normalizeWord, revealHint } from "../../../utils/wordGames.js";

const REWARD = 40;
const HINT_COST = 10;
const HINT_WORDS = ["dica", "ajuda"];
const GIVE_UP_WORDS = ["pular", "desistir", "parar", "revelar"];

const reward = (game) => Math.max(HINT_COST, REWARD - game.hints * HINT_COST);

function challenge(game, prefix) {
  const hint = game.hints ? `\n🔍 Dica: *${revealHint(normalizeWord(game.name), game.hints)}*` : "";

  return `🏳️ *DE QUE PAÍS É ESSA BANDEIRA?*

${game.flag}${hint}

Responda com *${prefix}bandeira país*. Vale *${formatCoins(reward(game))}*!
_${prefix}bandeira dica mostra uma letra • ${prefix}bandeira pular desiste_`;
}

export default {
  name: "bandeira",
  description: "Mostra uma bandeira: quem disser o país primeiro ganha moedas!",
  commands: ["bandeira", "bandeiras", "flag", "adivinhe-a-bandeira"],
  usage: `${PREFIX}bandeira (começa) | ${PREFIX}bandeira Brasil (responde) | ${PREFIX}bandeira dica | ${PREFIX}bandeira pular`,
  cooldownSeconds: 1,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, remoteJid, userLid, sendReply, sendText, sendReact }) => {
    const prefix = getPrefix(remoteJid);
    const input = normalizeWord(fullArgs);
    const game = getGame(remoteJid, "bandeira");

    if (!game) {
      const [code, name, ...aliases] = BANDEIRAS[randomInt(BANDEIRAS.length)];
      const created = startGame(remoteJid, "bandeira", { flag: flagEmoji(code), name, accepted: [name, ...aliases], hints: 0 });
      const notice = input ? "_Não tinha jogo valendo, então comecei um novo:_\n\n" : "";

      await sendReact("🏳️");
      await sendReply(`${notice}${challenge(created, prefix)}`);
      return;
    }

    if (!input) {
      await sendReply(challenge(game, prefix));
      return;
    }

    if (GIVE_UP_WORDS.includes(input)) {
      endGame(remoteJid, "bandeira");
      await sendReact("🏳️");
      await sendReply(`🏳️ Desistiram! ${game.flag} era *${game.name}*.\nOutra bandeira: ${prefix}bandeira`);
      return;
    }

    if (HINT_WORDS.includes(input)) {
      if (game.hints >= normalizeWord(game.name).replace(/ /g, "").length - 2) {
        await sendReply(`Já mostrei letras demais! 😅\n\n${challenge(game, prefix)}`);
        return;
      }

      game.hints++;
      await sendReact("🔍");
      await sendReply(challenge(game, prefix));
      return;
    }

    if (!matchesAnswer(input, game.accepted)) {
      await sendReact("❌");
      return;
    }

    endGame(remoteJid, "bandeira");
    const coins = reward(game);
    const points = addPoint(remoteJid, userLid, 1);
    addCoins(remoteJid, userLid, coins);

    await sendReact("🎉");
    await sendText(
      `🎉 @${onlyNumbers(userLid)} acertou! ${game.flag} é *${game.name}*.\n🏅 Pontos: *${points}* | 💰 +${formatCoins(coins)}`,
      [userLid],
    );
  },
};
