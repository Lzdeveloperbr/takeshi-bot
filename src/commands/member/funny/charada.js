import { randomInt } from "node:crypto";
import { PREFIX } from "../../../config.js";
import { CHARADAS } from "../../../data/jogos.js";
import { getPrefix } from "../../../utils/database.js";
import { addCoins, formatCoins } from "../../../utils/economy.js";
import { addPoint, endGame, getGame, startGame } from "../../../utils/games.js";
import { onlyNumbers } from "../../../utils/index.js";
import { matchesRiddle, normalizeWord, revealHint } from "../../../utils/wordGames.js";

const REWARD = 50;
const HINT_COST = 10;
const RECENT_LIMIT = 15;
const HINT_WORDS = ["dica", "ajuda"];
const GIVE_UP_WORDS = ["pular", "desistir", "parar", "revelar"];

/** Últimas charadas de cada grupo, para não repetir logo. */
const recentByGroup = new Map();

export function pickRiddle(groupId, random = randomInt) {
  const recent = recentByGroup.get(groupId) || [];
  const available = CHARADAS.map((_, i) => i).filter((i) => !recent.includes(i));
  const index = available[random(available.length)];

  recentByGroup.set(groupId, [...recent, index].slice(-RECENT_LIMIT));

  const [question, ...answers] = CHARADAS[index];
  return { question, answers, answer: normalizeWord(answers[0]) };
}

const rewardFor = (game) => Math.max(HINT_COST, REWARD - game.hints * HINT_COST);

function challenge(game, prefix) {
  const hint = game.hints ? `\n🔍 Dica: *${revealHint(game.answer, game.hints)}*` : "";

  return `🧩 *CHARADA*

O que é, o que é?
_${game.question}_${hint}

Para responder: *${prefix}charada sua resposta*. Vale *${formatCoins(rewardFor(game))}*!
_${prefix}charada dica mostra uma letra • ${prefix}charada pular revela_`;
}

export default {
  name: "charada",
  description: "O que é, o que é? Quem acertar a charada primeiro ganha moedas!",
  commands: ["charada", "charadas", "oqueeoquee", "o-que-e-o-que-e", "enigma"],
  usage: `${PREFIX}charada (começa) | ${PREFIX}charada resposta | ${PREFIX}charada dica | ${PREFIX}charada pular`,
  cooldownSeconds: 1,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, remoteJid, userLid, sendReply, sendText, sendReact }) => {
    const prefix = getPrefix(remoteJid);
    const input = normalizeWord(fullArgs);
    const game = getGame(remoteJid, "charada");

    if (!game) {
      const created = startGame(remoteJid, "charada", { ...pickRiddle(remoteJid), hints: 0 });
      const notice = input ? "_Não tinha charada valendo, então mandei uma nova:_\n\n" : "";

      await sendReact("🧩");
      await sendReply(`${notice}${challenge(created, prefix)}`);
      return;
    }

    if (!input) {
      await sendReply(challenge(game, prefix));
      return;
    }

    if (GIVE_UP_WORDS.includes(input)) {
      endGame(remoteJid, "charada");
      await sendReact("🏳️");
      await sendReply(`🏳️ Ninguém acertou! A resposta era *${game.answers[0].toUpperCase()}*.\nOutra charada: ${prefix}charada`);
      return;
    }

    if (HINT_WORDS.includes(input)) {
      if (game.hints >= game.answer.replace(/ /g, "").length - 1) {
        await sendReply(`Já mostrei letras demais! 😅\n\n${challenge(game, prefix)}`);
        return;
      }

      game.hints++;
      await sendReact("🔍");
      await sendReply(challenge(game, prefix));
      return;
    }

    if (!matchesRiddle(input, game.answers)) {
      await sendReact("❌");
      return;
    }

    endGame(remoteJid, "charada");
    const reward = rewardFor(game);
    const points = addPoint(remoteJid, userLid, 2);
    addCoins(remoteJid, userLid, reward);

    await sendReact("🎉");
    await sendText(
      `🎉 @${onlyNumbers(userLid)} acertou! Era *${game.answers[0].toUpperCase()}*.\n🏅 Pontos: *${points}* | 💰 +${formatCoins(reward)}\n\nOutra charada: ${prefix}charada`,
      [userLid],
    );
  },
};
