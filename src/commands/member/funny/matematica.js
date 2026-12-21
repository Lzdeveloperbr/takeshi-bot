import { PREFIX } from "../../../config.js";
import { getPrefix } from "../../../utils/database.js";
import { addCoins, formatCoins } from "../../../utils/economy.js";
import { addPoint, endGame, getGame, startGame } from "../../../utils/games.js";
import { onlyNumbers } from "../../../utils/index.js";
import { mathProblem, normalizeWord, parseNumberAnswer } from "../../../utils/wordGames.js";

const GIVE_UP_WORDS = ["pular", "desistir", "parar", "revelar"];

const challenge = (game, prefix) =>
  `🧮 *DESAFIO DE MATEMÁTICA*

Quanto é *${game.question}*?

Responda com *${prefix}matematica resposta*. Vale *${formatCoins(game.reward)}*!
_Quem acertar primeiro leva. ${prefix}matematica pular desiste._`;

export default {
  name: "matematica",
  description: "Conta rápida: quem responder certo primeiro ganha moedas!",
  commands: ["matematica", "matemática", "mat", "math", "desafio-matematico"],
  usage: `${PREFIX}matematica (começa) | ${PREFIX}matematica 42 (responde) | ${PREFIX}matematica pular`,
  cooldownSeconds: 1,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, remoteJid, userLid, sendReply, sendText, sendReact }) => {
    const prefix = getPrefix(remoteJid);
    const text = String(fullArgs || "").trim();
    const game = getGame(remoteJid, "matematica");

    if (!game) {
      const created = startGame(remoteJid, "matematica", mathProblem());
      const notice = text ? "_Não tinha conta valendo, então criei uma nova:_\n\n" : "";

      await sendReact("🧮");
      await sendReply(`${notice}${challenge(created, prefix)}`);
      return;
    }

    if (!text) {
      await sendReply(challenge(game, prefix));
      return;
    }

    if (GIVE_UP_WORDS.includes(normalizeWord(text))) {
      endGame(remoteJid, "matematica");
      await sendReact("🏳️");
      await sendReply(`🏳️ Desistiram! *${game.question} = ${game.answer}*\nOutra conta: ${prefix}matematica`);
      return;
    }

    const answer = parseNumberAnswer(text);

    if (answer === null) {
      await sendReply(`Responda só com o número. Exemplo: ${prefix}matematica 42`);
      return;
    }

    if (answer !== game.answer) {
      await sendReact("❌");
      return;
    }

    endGame(remoteJid, "matematica");
    const seconds = Math.max(1, Math.round((Date.now() - game.startedAt) / 1000));
    const points = addPoint(remoteJid, userLid, 1);
    addCoins(remoteJid, userLid, game.reward);

    await sendReact("🎉");
    await sendText(
      `🎉 @${onlyNumbers(userLid)} acertou em *${seconds}s*! *${game.question} = ${game.answer}*\n🏅 Pontos: *${points}* | 💰 +${formatCoins(game.reward)}`,
      [userLid],
    );
  },
};
