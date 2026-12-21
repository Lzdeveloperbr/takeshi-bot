/**
 * Economia do grupo (moedas). Os dados ficam no banco via database.js.
 */
import { getGroupWallets, getRaffle, getWallet, saveRaffle, updateWallets } from "./database.js";

export const COIN = "🪙";
export const DAILY_COOLDOWN_MS = 20 * 60 * 60 * 1000;
const STREAK_WINDOW_MS = 48 * 60 * 60 * 1000;

export const formatCoins = (value) => `${Number(value || 0).toLocaleString("pt-BR")} ${COIN}`;

export function getBalance(groupId, memberId) {
  return getWallet(groupId, memberId).coins;
}

export function addCoins(groupId, memberId, amount) {
  return updateWallets(groupId, (wallets) => {
    wallets[memberId].coins = Math.max(0, wallets[memberId].coins + Math.round(amount));
    return wallets[memberId].coins;
  });
}

/**
 * Resgate diário: 100 a 300 moedas + 10% por dia seguido (máx. +70%).
 * @returns {{ ok: true, amount: number, streak: number, balance: number } | { ok: false, waitMs: number }}
 */
export function claimDaily(groupId, memberId, randomValue, now = Date.now()) {
  return updateWallets(groupId, (wallets) => {
    const wallet = wallets[memberId];
    const elapsed = now - wallet.lastDaily;

    if (wallet.lastDaily && elapsed < DAILY_COOLDOWN_MS) {
      return { ok: false, waitMs: DAILY_COOLDOWN_MS - elapsed };
    }

    wallet.streak = wallet.lastDaily && elapsed < STREAK_WINDOW_MS ? wallet.streak + 1 : 1;
    const bonus = Math.min(wallet.streak - 1, 7) * 0.1;
    const amount = Math.round(randomValue * (1 + bonus));

    wallet.coins += amount;
    wallet.lastDaily = now;

    return { ok: true, amount, streak: wallet.streak, balance: wallet.coins };
  });
}

/** @returns {{ ok: boolean, reason?: string, balance?: number }} */
export function transferCoins(groupId, fromId, toId, amount) {
  return updateWallets(groupId, (wallets) => {
    if (wallets[fromId].coins < amount) {
      return { ok: false, reason: "saldo" };
    }

    wallets[fromId].coins -= amount;
    wallets[toId].coins += amount;

    return { ok: true, balance: wallets[fromId].coins };
  });
}

/**
 * Aposta: 45% de chance de dobrar.
 * @returns {{ ok: boolean, won?: boolean, balance?: number }}
 */
export function placeBet(groupId, memberId, amount, won) {
  return updateWallets(groupId, (wallets) => {
    const wallet = wallets[memberId];

    if (wallet.coins < amount) {
      return { ok: false };
    }

    wallet.coins += won ? amount : -amount;
    return { ok: true, won, balance: wallet.coins };
  });
}

export function getRichest(groupId, limit = 10) {
  return Object.entries(getGroupWallets(groupId))
    .map(([id, wallet]) => [id, (wallet.coins || 0) + (wallet.bank || 0)])
    .filter(([, coins]) => coins > 0)
    .sort(([, a], [, b]) => b - a)
    .slice(0, limit);
}

export function formatDuration(ms) {
  const totalMinutes = Math.ceil(ms / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours ? `${hours}h${minutes ? ` ${minutes}min` : ""}` : `${minutes}min`;
}

// ------------------------------------------------------------------
// Banco, roubo, cassino, roleta e rifa (inspirados na Íris, de KillovSky)
// ------------------------------------------------------------------

export const STEAL_COOLDOWN_MS = 10 * 60 * 1000;
export const JAIL_MS = 10 * 60 * 1000;
export const STEAL_SUCCESS_CHANCE = 0.4;
export const RAFFLE_TICKET_PRICE = 50;

/** Valor pedido: número ou "tudo". */
export function parseAmount(input, available) {
  const text = String(input || "").toLowerCase().trim();
  if (["tudo", "all", "td"].includes(text)) return available;
  const value = Number.parseInt(text, 10);
  return Number.isInteger(value) && value > 0 ? value : null;
}

/** Move moedas entre a carteira e o banco. direction: "deposit" | "withdraw" */
export function moveToBank(groupId, memberId, amount, direction) {
  return updateWallets(groupId, (wallets) => {
    const wallet = wallets[memberId];
    const from = direction === "deposit" ? "coins" : "bank";
    const to = direction === "deposit" ? "bank" : "coins";

    if (wallet[from] < amount) return { ok: false, available: wallet[from] };

    wallet[from] -= amount;
    wallet[to] += amount;

    return { ok: true, coins: wallet.coins, bank: wallet.bank };
  });
}

export function getJailRemaining(groupId, memberId, now = Date.now()) {
  return Math.max(0, getWallet(groupId, memberId).jailUntil - now);
}

/**
 * Tenta roubar a carteira (não o banco) de outra pessoa.
 * @param {() => number} random gerador 0..1 (para testes)
 */
export function steal(groupId, thiefId, victimId, random = Math.random, now = Date.now()) {
  return updateWallets(groupId, (wallets) => {
    const thief = wallets[thiefId];
    const victim = wallets[victimId];

    if (thief.jailUntil > now) return { result: "jailed", waitMs: thief.jailUntil - now };
    if (now - thief.lastSteal < STEAL_COOLDOWN_MS) {
      return { result: "cooldown", waitMs: STEAL_COOLDOWN_MS - (now - thief.lastSteal) };
    }
    if (victim.coins < 10) return { result: "poor" };

    thief.lastSteal = now;

    if (random() < STEAL_SUCCESS_CHANCE) {
      const amount = Math.max(1, Math.floor(victim.coins * (0.1 + random() * 0.2)));
      victim.coins -= amount;
      thief.coins += amount;
      return { result: "success", amount };
    }

    // Pego: paga multa para a vítima; sem dinheiro, vai preso.
    const fine = Math.max(10, Math.floor(victim.coins * 0.15));

    if (thief.coins >= fine) {
      thief.coins -= fine;
      victim.coins += fine;
      return { result: "caught", fine };
    }

    thief.jailUntil = now + JAIL_MS;
    return { result: "jail", waitMs: JAIL_MS };
  });
}

const SLOT_SYMBOLS = ["🍒", "🍋", "🍉", "🍇", "🔔", "7️⃣"];

/** Caça-níquel: 3 iguais = 5x (três 7️⃣ = 10x); 2 iguais = 1,5x; senão perde. */
export function spinSlots(random = Math.random) {
  const reels = Array.from({ length: 3 }, () => SLOT_SYMBOLS[Math.floor(random() * SLOT_SYMBOLS.length)]);
  const [a, b, c] = reels;

  let multiplier = 0;
  if (a === b && b === c) multiplier = a === "7️⃣" ? 10 : 5;
  else if (a === b || b === c || a === c) multiplier = 1.5;

  return { reels, multiplier };
}

/** Aplica o resultado de um jogo de aposta: ganha (bet * multiplicador) - bet. */
export function settleBet(groupId, memberId, bet, multiplier) {
  return updateWallets(groupId, (wallets) => {
    const wallet = wallets[memberId];
    if (wallet.coins < bet) return { ok: false, balance: wallet.coins };

    const change = Math.round(bet * multiplier) - bet;
    wallet.coins += change;

    return { ok: true, change, balance: wallet.coins };
  });
}

/** Compra bilhetes da rifa do grupo. */
export function buyRaffleTickets(groupId, memberId, quantity) {
  const cost = quantity * RAFFLE_TICKET_PRICE;

  const paid = updateWallets(groupId, (wallets) => {
    if (wallets[memberId].coins < cost) return false;
    wallets[memberId].coins -= cost;
    return true;
  });

  if (!paid) return { ok: false, cost };

  const raffle = getRaffle(groupId);
  raffle.tickets[memberId] = (raffle.tickets[memberId] || 0) + quantity;
  raffle.pot += cost;
  saveRaffle(groupId, raffle);

  return { ok: true, cost, tickets: raffle.tickets[memberId], pot: raffle.pot };
}

/** Sorteia a rifa: cada bilhete é uma chance. O prêmio é o total arrecadado. */
export function drawRaffle(groupId, random = Math.random) {
  const raffle = getRaffle(groupId);
  const entries = Object.entries(raffle.tickets);
  const total = entries.reduce((sum, [, count]) => sum + count, 0);

  if (!total) return null;

  let pick = Math.floor(random() * total);
  let winner = entries[0][0];
  for (const [memberId, count] of entries) {
    if (pick < count) {
      winner = memberId;
      break;
    }
    pick -= count;
  }

  addCoins(groupId, winner, raffle.pot);
  saveRaffle(groupId, null);

  return { winner, pot: raffle.pot, tickets: raffle.tickets[winner], total };
}

// ------------------------------------------------------------------
// Trabalhar, pescar e crime (recompensas com tempo de espera)
// ------------------------------------------------------------------

export const WORK_COOLDOWN_MS = 60 * 60 * 1000;
export const FISH_COOLDOWN_MS = 30 * 60 * 1000;
export const CRIME_COOLDOWN_MS = 2 * 60 * 60 * 1000;
export const CRIME_SUCCESS_CHANCE = 0.6;

/**
 * Recompensa com tempo de espera (/trabalhar, /pescar). Quem está preso
 * não pode. `field` guarda quando a pessoa usou pela última vez.
 * @returns {{ ok: true, amount: number, balance: number } | { ok: false, reason: "jailed" | "cooldown", waitMs: number }}
 */
export function claimTimedReward(groupId, memberId, field, cooldownMs, amount, now = Date.now()) {
  return updateWallets(groupId, (wallets) => {
    const wallet = wallets[memberId];
    const jailUntil = wallet.jailUntil || 0;
    const last = wallet[field] || 0;

    if (jailUntil > now) return { ok: false, reason: "jailed", waitMs: jailUntil - now };
    if (last && now - last < cooldownMs) return { ok: false, reason: "cooldown", waitMs: cooldownMs - (now - last) };

    const value = Math.max(0, Math.round(amount));
    wallet[field] = now;
    wallet.coins += value;

    return { ok: true, amount: value, balance: wallet.coins };
  });
}

/**
 * Sorteia um item de uma lista onde o último número de cada item é o peso.
 * @param {() => number} random gerador 0..1 (para testes)
 */
export function pickWeighted(items, random = Math.random) {
  const total = items.reduce((sum, item) => sum + item[item.length - 1], 0);
  let pick = random() * total;

  for (const item of items) {
    pick -= item[item.length - 1];
    if (pick < 0) return item;
  }

  return items[items.length - 1];
}

/**
 * /crime: 60% de chance de ganhar 250 a 600 moedas. Se der errado paga
 * multa de 150 a 300 (que some) e, sem dinheiro para a multa, vai preso.
 * @param {() => number} random gerador 0..1 (para testes)
 */
export function commitCrime(groupId, memberId, random = Math.random, now = Date.now()) {
  return updateWallets(groupId, (wallets) => {
    const wallet = wallets[memberId];
    const jailUntil = wallet.jailUntil || 0;
    const last = wallet.lastCrime || 0;

    if (jailUntil > now) return { result: "jailed", waitMs: jailUntil - now };
    if (last && now - last < CRIME_COOLDOWN_MS) {
      return { result: "cooldown", waitMs: CRIME_COOLDOWN_MS - (now - last) };
    }

    wallet.lastCrime = now;

    if (random() < CRIME_SUCCESS_CHANCE) {
      const amount = 250 + Math.floor(random() * 351);
      wallet.coins += amount;
      return { result: "success", amount, balance: wallet.coins };
    }

    const fine = 150 + Math.floor(random() * 151);

    if (wallet.coins >= fine) {
      wallet.coins -= fine;
      return { result: "fined", fine, balance: wallet.coins };
    }

    wallet.jailUntil = now + JAIL_MS;
    return { result: "jail", waitMs: JAIL_MS };
  });
}
