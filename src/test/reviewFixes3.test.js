/**
 * Correções da 3ª revisão de código.
 */
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import velha, { MAX_PAID_WINS_PER_DAY, registerPaidWin } from "../commands/member/funny/velha.js";
import darMoedas from "../commands/owner/dar-moedas.js";
import { hasActiveModeration, onMessagesUpsert } from "../middlewares/onMesssagesUpsert.js";
import * as database from "../utils/database.js";
import { addCoins, getBalance } from "../utils/economy.js";
import { getGame, resetGames } from "../utils/games.js";
import { runDailyMessages } from "../utils/scheduler.js";
import { useGroupRestrictionsCleanup } from "./helpers/groupRestrictions.js";

const dbDir = path.resolve(import.meta.dirname, "..", "..", "database");
const files = ["blacklist.json", "daily-messages.json", "economy.json", "welcome-groups.json"];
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

describe("lista negra pega entrada pelo link e várias pessoas", () => {
  it("remove quem entra pelo link (aviso 31) e todos os da lista", async () => {
    const group = "bl-link@g.us";
    database.setBlacklisted(group, "x@lid", true);
    const removed = [];
    const socket = {
      groupParticipantsUpdate: async (jid, ids) => removed.push(...ids),
      sendMessage: async () => {},
      groupMetadata: async () => ({ subject: "G", participants: [] }),
    };
    const now = Math.floor(Date.now() / 1000);

    await onMessagesUpsert({
      socket,
      startProcess: Date.now(),
      messages: [
        { key: { remoteJid: group, id: "s1" }, messageTimestamp: now, messageStubType: 31, messageStubParameters: ["x@lid"] },
        { key: { remoteJid: group, id: "s2" }, messageTimestamp: now, messageStubType: 27, messageStubParameters: ["ok@lid", "x@lid"] },
      ],
    });

    assert.deepStrictEqual(removed, ["x@lid", "x@lid"]);
  });
});

describe("tempo esgotado na moderação", () => {
  const group = "mod-timeout@g.us";

  it("sem proteções, o comando pode rodar", () => {
    assert.strictEqual(hasActiveModeration(group), false);
  });

  describe("com proteção ligada", () => {
    useGroupRestrictionsCleanup(() => database.updateIsActiveGroupRestriction(group, "anti-payment", true));

    it("o comando não roda", () => {
      assert.strictEqual(hasActiveModeration(group), true);
    });
  });
});

describe("mensagens diárias", () => {
  it("o envio não desfaz uma remoção feita durante o envio", async () => {
    const group = "diaria-corrida@g.us";
    database.saveGroupDailyMessages(group, [
      { time: "08:00", text: "A" },
      { time: "08:00", text: "B" },
    ]);

    const socket = {
      sendMessage: async (jid, content) => {
        // Enquanto envia "A", um admin remove "B".
        if (content.text === "A") {
          const current = database.getDailyMessages()[group];
          database.saveGroupDailyMessages(group, current.filter((m) => m.text !== "B"));
        }
      },
    };

    await runDailyMessages(socket, { minutes: 8 * 60 }, 5_000_000);

    const list = database.getDailyMessages()[group];
    assert.deepStrictEqual(list.map((m) => m.text), ["A"]);
    assert.strictEqual(list[0].lastRun, 5_000_000);
    database.saveGroupDailyMessages(group, []);
  });
});

describe("jogo da velha", () => {
  it("olhar o tabuleiro não mantém vivo um jogo abandonado", async () => {
    resetGames();
    const chat = "velha-abandonada@g.us";
    const say = async () => {};
    await velha.handle({ commandName: "velha", fullArgs: "@1234567", remoteJid: chat, userLid: "a@lid", sendText: say });

    const game = getGame(chat, "velha", Date.now(), { touch: false });
    game.lastActivityAt -= 4 * 60_000;
    await velha.handle({ commandName: "velha", fullArgs: "", remoteJid: chat, userLid: "outro@lid", sendText: say });
    game.lastActivityAt -= 2 * 60_000;

    assert.strictEqual(getGame(chat, "velha", Date.now(), { touch: false }), null);
  });

  it("paga no máximo algumas vitórias por dia", () => {
    const results = Array.from({ length: MAX_PAID_WINS_PER_DAY + 2 }, () => registerPaidWin("g", "p", "2026-01-01"));
    assert.strictEqual(results.filter(Boolean).length, MAX_PAID_WINS_PER_DAY);
    assert.strictEqual(registerPaidWin("g", "p", "2026-01-02"), true);
  });
});

describe("/dar-moedas negativo", () => {
  it("informa só o que realmente saiu da carteira", async () => {
    const group = "dar-moedas@g.us";
    addCoins(group, "alvo@lid", 100);
    let text;
    await darMoedas.handle({
      isGroup: true,
      remoteJid: group,
      userLid: "dono@lid",
      fullArgs: "@555555555 -1000",
      webMessage: { message: { extendedTextMessage: { contextInfo: { mentionedJid: ["alvo@lid"] } } } },
      sendText: async (t) => (text = t),
    });
    assert.match(text, /Tirou \*100 /);
    assert.strictEqual(getBalance(group, "alvo@lid"), 0);
  });
});
