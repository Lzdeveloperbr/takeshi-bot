/**
 * Recursos inspirados na Íris (KillovSky, licença MIT): banco, roubo,
 * cassino, rifa, jogo da velha, cores, Base64, calorias e lista negra.
 */
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import velha, { checkResult, renderBoard } from "../commands/member/funny/velha.js";
import { looksLikeBase64 } from "../commands/member/utilidades/base64.js";
import { parseColor, toHex, toHsl } from "../commands/member/utilidades/cor.js";
import { basalRate } from "../commands/member/utilidades/kcal.js";
import { onGroupParticipantsUpdate } from "../middlewares/onGroupParticipantsUpdate.js";
import { getRaffle, getWallet, setBlacklisted } from "../utils/database.js";
import {
  addCoins,
  buyRaffleTickets,
  drawRaffle,
  getBalance,
  JAIL_MS,
  moveToBank,
  parseAmount,
  settleBet,
  spinSlots,
  steal,
  STEAL_COOLDOWN_MS,
} from "../utils/economy.js";
import { getGame, resetGames } from "../utils/games.js";

const dbDir = path.resolve(import.meta.dirname, "..", "..", "database");
const files = ["economy.json", "raffles.json", "blacklist.json"];
const backups = {};

before(() => {
  for (const name of files) {
    const file = path.join(dbDir, name);
    backups[name] = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : undefined;
  }
});

after(() => {
  for (const name of files) {
    const file = path.join(dbDir, name);
    if (backups[name] === undefined) fs.rmSync(file, { force: true });
    else fs.writeFileSync(file, backups[name]);
  }
});

const group = "iris-teste@g.us";
const seq = (...values) => () => values.shift() ?? 0;

describe("banco", () => {
  it("deposita e saca, protegendo do roubo", () => {
    addCoins(group, "banco@lid", 300);
    assert.strictEqual(parseAmount("tudo", 300), 300);
    assert.strictEqual(moveToBank(group, "banco@lid", 300, "deposit").bank, 300);
    assert.strictEqual(steal(group, "ladrao1@lid", "banco@lid", seq(0)).result, "poor");
    assert.strictEqual(moveToBank(group, "banco@lid", 500, "withdraw").ok, false);
    assert.strictEqual(moveToBank(group, "banco@lid", 100, "withdraw").coins, 100);
  });

  it("carteiras antigas ganham o campo banco sem perder moedas", () => {
    addCoins(group, "antigo@lid", 70);
    assert.strictEqual(getWallet(group, "antigo@lid").bank, 0);
    assert.strictEqual(getBalance(group, "antigo@lid"), 70);
  });
});

describe("roubar", () => {
  const t = 2_000_000_000_000;

  it("sucesso leva parte da carteira; depois tem espera", () => {
    addCoins(group, "vitima@lid", 1000);
    const result = steal(group, "ladrao@lid", "vitima@lid", seq(0.1, 0.5), t);
    assert.strictEqual(result.result, "success");
    assert.strictEqual(result.amount, 200);
    assert.strictEqual(steal(group, "ladrao@lid", "vitima@lid", seq(0.1), t + 1000).result, "cooldown");
  });

  it("pego: paga multa ou vai preso", () => {
    addCoins(group, "rico@lid", 1000);
    addCoins(group, "alvo@lid", 1000);
    assert.strictEqual(steal(group, "rico@lid", "alvo@lid", seq(0.9), t).result, "caught");

    const jailed = steal(group, "pobre@lid", "alvo@lid", seq(0.9), t);
    assert.strictEqual(jailed.result, "jail");
    assert.strictEqual(steal(group, "pobre@lid", "alvo@lid", seq(0.1), t + 1000).result, "jailed");
    assert.strictEqual(steal(group, "pobre@lid", "alvo@lid", seq(0.1), t + JAIL_MS + STEAL_COOLDOWN_MS + 1).result, "success");
  });
});

describe("cassino e apostas", () => {
  it("caça-níquel paga 3 iguais, 2 iguais e perde o resto", () => {
    assert.deepStrictEqual(spinSlots(seq(0.99, 0.99, 0.99)), { reels: ["7️⃣", "7️⃣", "7️⃣"], multiplier: 10 });
    assert.strictEqual(spinSlots(seq(0, 0, 0)).multiplier, 5);
    assert.strictEqual(spinSlots(seq(0, 0, 0.5)).multiplier, 1.5);
    assert.strictEqual(spinSlots(seq(0, 0.2, 0.5)).multiplier, 0);
  });

  it("acerta o saldo", () => {
    addCoins(group, "jogador@lid", 100);
    assert.strictEqual(settleBet(group, "jogador@lid", 100, 1.5).balance, 150);
    assert.strictEqual(settleBet(group, "jogador@lid", 100, 0).balance, 50);
    assert.strictEqual(settleBet(group, "jogador@lid", 100, 2).ok, false);
  });
});

describe("rifa", () => {
  it("vende bilhetes e o sorteado leva o prêmio", () => {
    addCoins(group, "r1@lid", 100);
    addCoins(group, "r2@lid", 50);
    assert.strictEqual(buyRaffleTickets(group, "r1@lid", 2).pot, 100);
    assert.strictEqual(buyRaffleTickets(group, "r2@lid", 1).pot, 150);
    assert.strictEqual(buyRaffleTickets(group, "r2@lid", 1).ok, false);

    const result = drawRaffle(group, () => 0.9);
    assert.strictEqual(result.winner, "r2@lid");
    assert.strictEqual(getBalance(group, "r2@lid"), 150);
    assert.deepStrictEqual(getRaffle(group).tickets, {});
  });
});

describe("jogo da velha", () => {
  it("detecta vitória e empate", () => {
    assert.strictEqual(checkResult([0, 0, 0, null, 1, 1, null, null, null]), 0);
    assert.strictEqual(checkResult([0, 1, 0, 0, 1, 1, 1, 0, 0]), "draw");
    assert.match(renderBoard(Array(9).fill(null)), /1️⃣ 2️⃣ 3️⃣/);
  });

  it("partida completa com vez de cada um e prêmio", async () => {
    resetGames();
    const chat = "velha-teste@g.us";
    const say = [];
    const play = (userLid, fullArgs) =>
      velha.handle({ commandName: "v", fullArgs, remoteJid: chat, userLid, sendText: async (t) => say.push(t) });

    await play("a@lid", "@1234567 ");
    await velha.handle({ commandName: "velha", fullArgs: "@1234567", remoteJid: chat, userLid: "a@lid", sendText: async (t) => say.push(t) });
    const players = getGame(chat, "velha").players;
    assert.deepStrictEqual(players, ["a@lid", "1234567@lid"]);

    await assert.rejects(play("1234567@lid", "1"), /Não é sua vez/);
    await play("a@lid", "1");
    await play("1234567@lid", "4");
    await play("a@lid", "2");
    await play("1234567@lid", "5");
    await play("a@lid", "3");

    assert.match(say.at(-1), /venceu/);
    assert.strictEqual(getGame(chat, "velha"), null);
    assert.strictEqual(getBalance(chat, "a@lid"), 50);
  });
});

describe("utilidades", () => {
  it("cores", () => {
    assert.deepStrictEqual(parseColor("#f00"), [255, 0, 0]);
    assert.deepStrictEqual(parseColor("roxo"), [142, 36, 170]);
    assert.deepStrictEqual(parseColor("rgb(255, 87, 51)"), [255, 87, 51]);
    assert.strictEqual(parseColor("azulado"), null);
    assert.strictEqual(toHex([255, 87, 51]), "#FF5733");
    assert.deepStrictEqual(toHsl([255, 87, 51]), [11, 100, 60]);
  });

  it("base64 e calorias", () => {
    assert.strictEqual(looksLikeBase64("b2zDoSBtdW5kbw=="), true);
    assert.strictEqual(looksLikeBase64("olá mundo"), false);
    assert.strictEqual(Math.round(basalRate({ weight: 70, heightCm: 175, age: 25, sex: "m" })), 1674);
  });
});

describe("lista negra", () => {
  it("remove quem está na lista ao entrar, sem boas-vindas", async () => {
    setBlacklisted("blacklist-teste@g.us", "chato@lid", true);
    const calls = [];
    const socket = {
      groupParticipantsUpdate: async (...args) => calls.push(["remove", ...args]),
      sendMessage: async (jid, content) => calls.push(["send", content.text]),
      groupMetadata: async () => ({ subject: "G", participants: [] }),
    };

    await onGroupParticipantsUpdate({ data: "chato@lid", remoteJid: "blacklist-teste@g.us", socket, action: "add" });

    assert.deepStrictEqual(calls[0], ["remove", "blacklist-teste@g.us", ["chato@lid"], "remove"]);
    assert.match(calls[1][1], /lista negra/);
    assert.strictEqual(calls.length, 2);
  });
});
