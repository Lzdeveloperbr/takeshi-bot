/**
 * Logo depois de ligar: mensagens antigas acumuladas não podem atrasar os
 * comandos novos, e os dados dos grupos são pré-carregados.
 */
import assert from "node:assert";
import { describe, it } from "node:test";
import { getCachedGroupMetadata, warmGroupMetadataCache } from "../connection.js";
import { onMessagesUpsert } from "../middlewares/onMesssagesUpsert.js";
import { resetCommandCooldowns } from "../utils/cooldown.js";
import {
  learnClockOffset,
  markBotStarting,
  markConnectionOpen,
  resetMessageTiming,
  wasSentBeforeStart,
} from "../utils/messageTiming.js";

describe("velocidade ao ligar", () => {
  it("mensagens antigas não seguram a resposta de um comando novo", async () => {
    resetCommandCooldowns();
    const replies = [];
    const socket = {
      user: { id: "999@s.whatsapp.net", lid: "888@lid" },
      // Cada consulta de grupo demora 300ms (WhatsApp lento logo após conectar).
      groupMetadata: async (jid) => {
        await new Promise((resolve) => setTimeout(resolve, 300));
        return { id: jid, owner: "1@lid", participants: [{ id: "123@lid", admin: null }] };
      },
      sendMessage: async (jid, content) => {
        replies.push(content.text || "");
        return { key: { id: "x" } };
      },
      sendPresenceUpdate: async () => {},
    };

    const now = Math.floor(Date.now() / 1000);
    const old = Array.from({ length: 20 }, (_, i) => ({
      key: { remoteJid: `velocidade${i}@g.us`, fromMe: false, id: `OLD${i}`, participant: "123@lid" },
      messageTimestamp: now - 20 * 60,
      message: { conversation: `antiga ${i}` },
    }));
    const fresh = {
      key: { remoteJid: "velocidade-novo@g.us", fromMe: false, id: "NEW", participant: "123@lid" },
      messageTimestamp: now,
      message: { conversation: "/ping" },
    };

    const started = Date.now();
    await onMessagesUpsert({ socket, startProcess: started, messages: [...old, fresh] });
    const elapsed = Date.now() - started;

    assert.ok(replies.some((text) => text.includes("Pong")), "o /ping não foi respondido");
    // Antes da correção: 20 x 300ms = 6s+ esperando as antigas.
    assert.ok(elapsed < 2500, `demorou ${elapsed}ms`);
  });

  it("pré-carrega os dados de todos os grupos numa consulta", async () => {
    const socket = {
      groupFetchAllParticipating: async () => ({
        "pre1@g.us": { id: "pre1@g.us", participants: [] },
        "pre2@g.us": { id: "pre2@g.us", participants: [] },
      }),
    };

    const { count } = await warmGroupMetadataCache(socket);
    assert.strictEqual(count, 2);
    assert.strictEqual(getCachedGroupMetadata("pre2@g.us").id, "pre2@g.us");
  });
});

describe("comandos mandados antes do bot ligar", () => {
  function fakeSocket(replies, removed = []) {
    return {
      user: { id: "999@s.whatsapp.net", lid: "888@lid" },
      groupMetadata: async (jid) => ({ id: jid, owner: "1@lid", participants: [{ id: "123@lid", admin: null }] }),
      sendMessage: async (jid, content) => {
        replies.push(content.text || "");
        return { key: { id: "x" } };
      },
      sendPresenceUpdate: async () => {},
      groupParticipantsUpdate: async (jid, ids) => removed.push(...ids),
    };
  }

  const ping = (id) => ({
    key: { remoteJid: "antes-de-ligar@g.us", fromMe: false, id, participant: "123@lid" },
    // Mandado há 1 minuto: dentro dos 5 min, então só o tipo diferencia.
    messageTimestamp: Math.floor(Date.now() / 1000) - 60,
    message: { conversation: "/ping" },
  });

  it("não executa comandos que estavam esperando o bot ligar (append)", async () => {
    resetCommandCooldowns();
    resetMessageTiming();
    markConnectionOpen();
    const replies = [];
    await onMessagesUpsert({ socket: fakeSocket(replies), type: "append", startProcess: Date.now(), messages: [ping("A1")] });
    assert.ok(!replies.some((text) => text.includes("Pong")));
  });

  it("executa comandos mandados com o bot ligado (notify)", async () => {
    resetCommandCooldowns();
    const replies = [];
    await onMessagesUpsert({ socket: fakeSocket(replies), type: "notify", startProcess: Date.now(), messages: [ping("N1")] });
    assert.ok(replies.some((text) => text.includes("Pong")));
  });

  it("a lista negra continua removendo quem entrou com o bot desligado", async () => {
    const { setBlacklisted } = await import("../utils/database.js");
    const fs = await import("node:fs");
    const path = await import("node:path");
    const file = path.resolve(import.meta.dirname, "..", "..", "database", "blacklist.json");
    const backup = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : undefined;

    try {
      setBlacklisted("antes-de-ligar@g.us", "banido@lid", true);
      const removed = [];
      await onMessagesUpsert({
        socket: fakeSocket([], removed),
        type: "append",
        startProcess: Date.now(),
        messages: [
          {
            key: { remoteJid: "antes-de-ligar@g.us", id: "S1" },
            messageTimestamp: Math.floor(Date.now() / 1000) - 60,
            messageStubType: 31,
            messageStubParameters: ["banido@lid"],
          },
        ],
      });
      assert.deepStrictEqual(removed, ["banido@lid"]);
    } finally {
      if (backup === undefined) fs.rmSync(file, { force: true });
      else fs.writeFileSync(file, backup);
    }
  });
});

describe("pacote misturado ao ligar (antigas + novas)", () => {
  it("responde a mensagem nova mesmo que o Baileys marque o pacote todo como append", async () => {
    resetCommandCooldowns();
    resetMessageTiming();
    markConnectionOpen();

    const replies = [];
    const socket = {
      user: { id: "999@s.whatsapp.net", lid: "888@lid" },
      groupMetadata: async (jid) => ({ id: jid, owner: "1@lid", participants: [{ id: "123@lid", admin: null }] }),
      sendMessage: async (jid, content) => {
        replies.push(content.text || "");
        return { key: { id: "x" } };
      },
      sendPresenceUpdate: async () => {},
    };
    const now = Math.floor(Date.now() / 1000);

    await onMessagesUpsert({
      socket,
      type: "append",
      startProcess: Date.now(),
      messages: [
        { key: { remoteJid: "misturado@g.us", id: "OLD", participant: "777@lid" }, messageTimestamp: now - 120, message: { conversation: "/ping" } },
        { key: { remoteJid: "misturado@g.us", id: "NEW", participant: "123@lid" }, messageTimestamp: now + 1, message: { conversation: "/ping" } },
      ],
    });

    assert.strictEqual(replies.filter((text) => text.includes("Pong")).length, 1);
  });
});

describe("horários de início, quedas e relógio", () => {
  it("só o que foi enviado antes de ligar é ignorado", () => {
    resetMessageTiming();
    markConnectionOpen(100_000);
    assert.strictEqual(wasSentBeforeStart(90), true);
    assert.strictEqual(wasSentBeforeStart(100), false);
  });

  it("depois de uma queda, o início continua sendo o da 1ª conexão", () => {
    resetMessageTiming();
    markConnectionOpen(100_000);
    // Caiu e voltou: o que foi mandado com o bot ligado (e o WhatsApp ainda
    // estava segurando) e durante a queda continua sendo respondido.
    markConnectionOpen(260_000);
    assert.strictEqual(wasSentBeforeStart(150), false);
    assert.strictEqual(wasSentBeforeStart(230), false);
    assert.strictEqual(wasSentBeforeStart(90), true);
  });

  it("o início é quando o bot começou a ligar (não quando terminou de conectar)", () => {
    resetMessageTiming();
    // npm start às 100s; a conexão só abriu às 115s.
    markBotStarting(100_000);
    markConnectionOpen(115_000);
    assert.strictEqual(wasSentBeforeStart(105), false, "mandado enquanto conectava");
    assert.strictEqual(wasSentBeforeStart(95), true);
  });

  it("corrige a diferença entre o relógio do celular e o do WhatsApp", () => {
    resetMessageTiming();
    // Celular 30s adiantado: abriu às "130s" do celular = 100s do servidor.
    markConnectionOpen(130_000);
    learnClockOffset(110, 140_500);
    assert.strictEqual(wasSentBeforeStart(105), false, "enviada depois de ligar");
    assert.strictEqual(wasSentBeforeStart(80), true, "enviada antes de ligar");
  });
});
