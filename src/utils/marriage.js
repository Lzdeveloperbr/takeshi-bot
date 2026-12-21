/**
 * Sistema de casamento: os casamentos ficam no banco (database.js) e os
 * pedidos pendentes ficam na memória, como os jogos (expiram em 5 minutos).
 */
import { BOT_LID } from "../config.js";
import { endGame, getGame, startGame } from "./games.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const TIMEZONE = process.env.BOT_TIMEZONE || "America/Sao_Paulo";

const proposalType = (memberId) => `casamento:${memberId}`;

/** Pedido de casamento esperando a resposta de `toId`. */
export function getProposal(groupId, toId, now = Date.now()) {
  return getGame(groupId, proposalType(toId), now, { touch: false });
}

export function createProposal(groupId, fromId, toId, now = Date.now()) {
  return startGame(groupId, proposalType(toId), { from: fromId, to: toId }, now);
}

export function clearProposal(groupId, toId) {
  endGame(groupId, proposalType(toId));
}

/** É o próprio bot? (não dá para casar com ele) */
export function isBotId(memberId, socket) {
  const id = String(memberId || "").split(":")[0].split("@")[0];
  return [BOT_LID, socket?.user?.lid, socket?.user?.id]
    .filter(Boolean)
    .some((botId) => String(botId).split(":")[0].split("@")[0] === id);
}

/** "hoje", "há 1 dia", "há 12 dias". */
export function marriageAge(since, now = Date.now()) {
  const days = Math.max(0, Math.floor((now - since) / DAY_MS));
  if (!days) return "desde hoje";
  return days === 1 ? "há 1 dia" : `há ${days} dias`;
}

export function formatMarriageDate(since) {
  try {
    return new Date(since).toLocaleDateString("pt-BR", { timeZone: TIMEZONE });
  } catch {
    return new Date(since).toLocaleDateString("pt-BR");
  }
}

/** Lista de casais do grupo (cada casal uma vez, os mais antigos primeiro). */
export function listCouples(groupMarriages) {
  const seen = new Set();
  const couples = [];

  for (const [memberId, { partner, since }] of Object.entries(groupMarriages)) {
    if (seen.has(memberId) || seen.has(partner)) continue;
    seen.add(memberId);
    seen.add(partner);
    couples.push({ a: memberId, b: partner, since });
  }

  return couples.sort((x, y) => x.since - y.since);
}
