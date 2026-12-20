/**
 * Comandos entregues com atraso logo depois de ligar.
 *
 * Ao conectar, o WhatsApp entrega primeiro tudo o que acumulou com o bot
 * desligado e só depois as mensagens novas. Um /ping mandado logo depois de
 * ligar pode chegar minutos depois: ele TEM que ser respondido. Já o que foi
 * mandado antes de ligar nunca vira comando.
 */
import assert from "node:assert";
import { beforeEach, describe, it } from "node:test";
import { flushOldMessagesSummary, onMessagesUpsert } from "../middlewares/onMesssagesUpsert.js";
import { resetCommandCooldowns } from "../utils/cooldown.js";
import {
  isClockReliable,
  isStaleMessage,
  learnServerClock,
  markBotStarting,
  markConnectionOpen,
  resetMessageTiming,
  wasSentAfterStart,
  wasSentBeforeStart,
} from "../utils/messageTiming.js";

const OWN_LID_CHAT = "123456789012345@lid";

function socketThatRecords(replies) {
  return {
    user: { id: "5511999999999:12@s.whatsapp.net", lid: "123456789012345:12@lid" },
    groupMetadata: async (jid) => ({ id: jid, owner: "1@lid", participants: [] }),
    sendMessage: async (jid, content) => {
      replies.push(content.text || "");
      return { key: { id: "x" } };
    },
    sendPresenceUpdate: async () => {},
  };
}

async function captureLogs(fn) {
  const lines = [];
  const original = console.log;
  console.log = (...args) => lines.push(args.join(" "));
  try {
    await fn();
  } finally {
    console.log = original;
  }
  return lines.join("\n");
}

const seconds = (ms) => Math.floor(ms / 1000);

/** Bot ligado há `minutesAgo` minutos, com a hora do WhatsApp já informada. */
function botStarted(minutesAgo) {
  const startedAt = Date.now() - minutesAgo * 60_000;
  markBotStarting(startedAt);
  markConnectionOpen(startedAt + 5_000);
  learnServerClock(seconds(startedAt + 5_000), startedAt + 5_000);
  return startedAt;
}

const selfPing = (id, sentAtMs, text = "/ping") => ({
  key: { remoteJid: OWN_LID_CHAT, fromMe: true, id },
  messageTimestamp: seconds(sentAtMs),
  message: { conversation: text },
});

describe("comando entregue com atraso", () => {
  beforeEach(() => {
    resetCommandCooldowns();
    resetMessageTiming();
    flushOldMessagesSummary();
  });

  it("responde um /ping mandado depois de ligar, mesmo entregue 12 min depois", async () => {
    const startedAt = botStarted(13);
    const replies = [];

    await onMessagesUpsert({
      socket: socketThatRecords(replies),
      type: "append",
      startProcess: Date.now(),
      messages: [selfPing("LATE1", startedAt + 60_000)],
    });

    assert.ok(replies.some((text) => text.includes("Pong")), "o /ping atrasado não foi respondido");
  });

  it("responde o /ping mandado enquanto o bot ainda conectava", async () => {
    // npm start há 1 min; a conexão abriu 5s depois; o /ping foi mandado 2s
    // depois do npm start.
    const startedAt = botStarted(1);
    const replies = [];

    await onMessagesUpsert({
      socket: socketThatRecords(replies),
      type: "append",
      startProcess: Date.now(),
      messages: [selfPing("EARLY1", startedAt + 2_000)],
    });

    assert.ok(replies.some((text) => text.includes("Pong")));
  });

  it("não executa o que foi mandado antes de ligar, mesmo marcado como novo (notify)", async () => {
    const startedAt = botStarted(1);
    const replies = [];

    const logs = await captureLogs(() =>
      onMessagesUpsert({
        socket: socketThatRecords(replies),
        type: "notify",
        startProcess: Date.now(),
        messages: [selfPing("BEFORE1", startedAt - 2 * 60_000)],
      }),
    );

    assert.ok(!replies.some((text) => text.includes("Pong")), "executou um comando de antes de ligar");
    assert.match(logs, /\/ping de você mesmo \(privado\) → ignorado: enviado antes de o bot ligar/);
  });

  it("ignora (e explica) o que chegou mais de 30 min atrasado", async () => {
    botStarted(60);
    const replies = [];

    const logs = await captureLogs(() =>
      onMessagesUpsert({
        socket: socketThatRecords(replies),
        type: "append",
        startProcess: Date.now(),
        messages: [selfPing("TOOLATE1", Date.now() - 40 * 60_000)],
      }),
    );

    assert.ok(!replies.some((text) => text.includes("Pong")));
    assert.match(logs, /\/ping de você mesmo \(privado\) → ignorado: chegou 40 min atrasado \(o limite é 30 min\)/);
  });

  it("comandos antigos de outras pessoas viram um resumo; os seus continuam aparecendo", async () => {
    botStarted(1);
    const twoHoursAgo = Date.now() - 2 * 60 * 60_000;
    const fromOthers = (id) => ({
      key: { remoteJid: "5511777777777@s.whatsapp.net", fromMe: false, id },
      messageTimestamp: seconds(twoHoursAgo),
      message: { conversation: "/menu" },
    });

    const logs = await captureLogs(async () => {
      await onMessagesUpsert({
        socket: socketThatRecords([]),
        type: "append",
        startProcess: Date.now(),
        messages: [fromOthers("O1"), fromOthers("O2"), fromOthers("O3"), selfPing("OWN1", twoHoursAgo)],
      });
      flushOldMessagesSummary();
    });

    assert.ok(!logs.includes("/menu no privado"), "não devia mostrar uma linha para cada comando antigo");
    assert.match(logs, /\/ping de você mesmo \(privado\) → ignorado: mensagem de 120 min atrás, de antes de o bot ligar/);
    assert.match(logs, /4 mensagem\(ns\) de antes de o bot ligar recebida\(s\): não viram comando \(3 eram comandos antigos\)/);
  });
});

describe("hora do WhatsApp informada ao conectar", () => {
  beforeEach(() => resetMessageTiming());

  it("celular 20 min adiantado: o horário fica certo antes da 1ª mensagem", () => {
    const skew = 20 * 60_000;
    const serverStart = Date.now() - 60_000;
    const phoneStart = serverStart + skew;

    markBotStarting(phoneStart);
    assert.strictEqual(isClockReliable(), false);
    learnServerClock(seconds(serverStart), phoneStart);
    assert.strictEqual(isClockReliable(), true);

    const sentNow = seconds(Date.now());
    const phoneNow = Date.now() + skew;
    assert.strictEqual(wasSentBeforeStart(sentNow), false);
    assert.strictEqual(wasSentAfterStart(sentNow), true);
    assert.strictEqual(isStaleMessage(sentNow, 5, phoneNow), false);

    // Mandada 2 min antes de ligar (hora do WhatsApp).
    assert.strictEqual(wasSentBeforeStart(seconds(serverStart - 2 * 60_000)), true);
  });

  it("ignora uma hora absurda (mais de 12h de diferença)", () => {
    learnServerClock(seconds(Date.now() - 24 * 60 * 60_000));
    assert.strictEqual(isClockReliable(), false);
  });

  it("sem saber quando o bot ligou, nada é tratado como enviado depois de ligar", () => {
    assert.strictEqual(wasSentAfterStart(seconds(Date.now())), false);
    assert.strictEqual(wasSentBeforeStart(seconds(Date.now())), false);
  });
});
