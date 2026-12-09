/**
 * Mensagens do próprio número, celular com relógio errado e registro
 * dos comandos no Termux.
 */
import assert from "node:assert";
import { describe, it } from "node:test";
import { onMessagesUpsert } from "../middlewares/onMesssagesUpsert.js";
import { resetCommandCooldowns } from "../utils/cooldown.js";
import { isStaleMessage, learnClockOffset, markConnectionOpen, resetMessageTiming } from "../utils/messageTiming.js";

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

describe("mensagens para você mesmo", () => {
  it("responde e registra no Termux", async () => {
    resetCommandCooldowns();
    resetMessageTiming();
    markConnectionOpen();
    const replies = [];

    const logs = await captureLogs(() =>
      onMessagesUpsert({
        socket: socketThatRecords(replies),
        type: "notify",
        startProcess: Date.now(),
        messages: [
          {
            key: { remoteJid: "123456789012345@lid", fromMe: true, id: "SELF1" },
            messageTimestamp: Math.floor(Date.now() / 1000),
            message: { conversation: "/ping" },
          },
        ],
      }),
    );

    assert.ok(replies.some((text) => text.includes("Pong")));
    assert.match(logs, /\/ping de você mesmo \(privado\) → executando/);
  });
});

describe("celular com o relógio errado", () => {
  it("relógio 20 min adiantado: mensagens novas não são tratadas como antigas", async () => {
    resetCommandCooldowns();
    resetMessageTiming();
    const skew = 20 * 60 * 1000;
    const phoneNow = Date.now() + skew;
    const serverTs = Math.floor(Date.now() / 1000);

    assert.strictEqual(isStaleMessage(serverTs, 5, phoneNow), true, "sem aprender, parece antiga");
    learnClockOffset(serverTs, phoneNow);
    assert.strictEqual(isStaleMessage(serverTs, 5, phoneNow), false, "depois de aprender, é nova");
  });

  it("mostra no Termux quando ignora uma mensagem antiga", async () => {
    resetCommandCooldowns();
    resetMessageTiming();
    const logs = await captureLogs(() =>
      onMessagesUpsert({
        socket: socketThatRecords([]),
        type: "append",
        startProcess: Date.now(),
        messages: [
          {
            key: { remoteJid: "5511888888888@s.whatsapp.net", fromMe: false, id: "OLD1" },
            messageTimestamp: Math.floor(Date.now() / 1000) - 30 * 60,
            message: { conversation: "/menu" },
          },
        ],
      }),
    );
    assert.match(logs, /\/menu no privado → ignorado: mensagem de 30 min atrás/);
  });
});
