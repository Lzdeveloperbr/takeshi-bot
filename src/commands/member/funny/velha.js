import { PREFIX } from "../../../config.js";
import { InvalidParameterError, WarningError } from "../../../errors/index.js";
import { getPrefix } from "../../../utils/database.js";
import { addCoins, formatCoins } from "../../../utils/economy.js";
import { endGame, getGame, startGame, touchGame } from "../../../utils/games.js";
import { onlyNumbers } from "../../../utils/index.js";
import { resolveTarget } from "../../../utils/mentions.js";

const REWARD = 50;
// Máximo de vitórias pagas por pessoa por dia (evita dois amigos "fabricarem" moedas).
export const MAX_PAID_WINS_PER_DAY = 5;
const paidWins = new Map();

/** Registra uma vitória e diz se ela ainda paga moedas hoje. */
export function registerPaidWin(chatId, playerId, date = new Date().toISOString().slice(0, 10)) {
  const key = `${chatId}:${playerId}:${date}`;
  const count = (paidWins.get(key) || 0) + 1;
  paidWins.set(key, count);

  if (paidWins.size > 5_000) {
    for (const k of paidWins.keys()) if (!k.endsWith(date)) paidWins.delete(k);
  }

  return count <= MAX_PAID_WINS_PER_DAY;
}
const NUMBERS = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣"];
const MARKS = ["❌", "⭕"];
const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export function renderBoard(board) {
  const cells = board.map((cell, i) => (cell === null ? NUMBERS[i] : MARKS[cell]));
  return [0, 3, 6].map((i) => cells.slice(i, i + 3).join(" ")).join("\n");
}

/** @returns {0 | 1 | "draw" | null} vencedor (0/1), empate ou jogo segue */
export function checkResult(board) {
  for (const [a, b, c] of LINES) {
    if (board[a] !== null && board[a] === board[b] && board[a] === board[c]) return board[a];
  }
  return board.every((cell) => cell !== null) ? "draw" : null;
}

export default {
  name: "velha",
  description: "Jogo da velha contra outro membro. Quem vence ganha moedas!",
  commands: ["velha", "jogo-da-velha", "tictactoe", "ttt", "v"],
  usage: `${PREFIX}velha @pessoa (desafiar) | ${PREFIX}v 5 (jogar na casa 5) | ${PREFIX}velha sair`,
  cooldownSeconds: 1,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ commandName, fullArgs, remoteJid, userLid, isReply, replyLid, webMessage, sendText }) => {
    const prefix = getPrefix(remoteJid);
    // Lê sem renovar o prazo: só uma jogada válida mantém o jogo vivo.
    const game = getGame(remoteJid, "velha", Date.now(), { touch: false });
    const input = (fullArgs || "").trim().toLowerCase();
    const tag = (id) => `@${onlyNumbers(id)}`;

    const move = /^[1-9]$/.test(input) ? Number(input) - 1 : null;

    if (["sair", "desistir", "parar"].includes(input)) {
      if (!game || !game.players.includes(userLid)) {
        throw new WarningError("Você não está em um jogo da velha agora.");
      }
      endGame(remoteJid, "velha");
      const other = game.players.find((p) => p !== userLid);
      await sendText(`🏳️ ${tag(userLid)} desistiu. ${tag(other)} venceu!`, game.players);
      return;
    }

    if (move === null) {
      if (game) {
        await sendText(
          `#️⃣ Jogo em andamento: ${tag(game.players[0])} ❌ x ⭕ ${tag(game.players[1])}\n\n${renderBoard(game.board)}\n\nVez de ${tag(game.players[game.turn])}: ${prefix}v número`,
          game.players,
        );
        return;
      }

      const opponent = resolveTarget({ webMessage, fullArgs, isReply, replyLid, userLid });

      if (!opponent || opponent === userLid) {
        throw new InvalidParameterError(`Desafie alguém! Exemplo: ${prefix}velha @pessoa`);
      }

      const players = [userLid, opponent];
      const newGame = startGame(remoteJid, "velha", { players, turn: 0, board: Array(9).fill(null) });

      await sendText(
        `#️⃣ *JOGO DA VELHA*\n${tag(players[0])} ❌ x ⭕ ${tag(players[1])}\n\n${renderBoard(newGame.board)}\n\n${tag(players[0])} começa! Jogue com *${prefix}v número* (1 a 9).\nQuem vencer ganha *${formatCoins(REWARD)}*.`,
        players,
      );
      return;
    }

    if (!game) {
      throw new WarningError(`Não há jogo da velha valendo. Comece com ${prefix}velha @pessoa`);
    }

    if (!game.players.includes(userLid)) {
      throw new WarningError("Você não está nesse jogo. Espere acabar para desafiar alguém!");
    }

    if (game.players[game.turn] !== userLid) {
      throw new WarningError(`Não é sua vez! É a vez de ${tag(game.players[game.turn])}.`);
    }

    if (game.board[move] !== null) {
      throw new WarningError("Essa casa já está ocupada! Escolha outra.");
    }

    touchGame(game);
    game.board[move] = game.turn;
    const result = checkResult(game.board);

    if (result === null) {
      game.turn = 1 - game.turn;
      await sendText(`${renderBoard(game.board)}\n\nVez de ${tag(game.players[game.turn])} (${MARKS[game.turn]})`, [
        game.players[game.turn],
      ]);
      return;
    }

    endGame(remoteJid, "velha");

    if (result === "draw") {
      await sendText(`${renderBoard(game.board)}\n\n🤝 *Deu velha!* Empate.`, game.players);
      return;
    }

    const winner = game.players[result];
    const paid = registerPaidWin(remoteJid, winner);
    if (paid) addCoins(remoteJid, winner, REWARD);

    await sendText(
      `${renderBoard(game.board)}\n\n🏆 ${tag(winner)} venceu!${
        paid ? ` +${formatCoins(REWARD)}` : `\n_(Limite de ${MAX_PAID_WINS_PER_DAY} vitórias com moedas por dia atingido.)_`
      }`,
      game.players,
    );
  },
};
