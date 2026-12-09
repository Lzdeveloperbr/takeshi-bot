/**
 * Proteção contra "rate-overlimit" (consultas demais ao WhatsApp ao ligar).
 */
import assert from "node:assert";
import { describe, it } from "node:test";
import { getGroupMetadataSmart, invalidateGroupMetadata } from "../connection.js";
import { onMessagesUpsert } from "../middlewares/onMesssagesUpsert.js";
import { resetCommandCooldowns } from "../utils/cooldown.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe("consultas de grupo econômicas", () => {
  it("pedidos simultâneos do mesmo grupo viram UMA consulta", async () => {
    let calls = 0;
    const fetch = async (jid) => {
      calls++;
      await wait(50);
      return { id: jid, participants: [] };
    };

    const results = await Promise.all(Array.from({ length: 20 }, () => getGroupMetadataSmart("dedupe@g.us", fetch)));

    assert.strictEqual(calls, 1);
    assert.ok(results.every((r) => r.id === "dedupe@g.us"));
  });

  it("com o WhatsApp bloqueando, usa os últimos dados conhecidos", async () => {
    await getGroupMetadataSmart("reserva@g.us", async (jid) => ({ id: jid, subject: "Antigo", participants: [] }));

    // Cache vence (ou o grupo mudou) e o WhatsApp recusa a nova consulta.
    invalidateGroupMetadata("reserva@g.us");
    const result = await getGroupMetadataSmart("reserva@g.us", async () => {
      throw new Error("rate-overlimit");
    });
    assert.strictEqual(result.subject, "Antigo");

    // Sem nenhum dado anterior, o erro aparece.
    await assert.rejects(
      getGroupMetadataSmart("nunca-visto@g.us", async () => {
        throw new Error("rate-overlimit");
      }),
      /rate-overlimit/,
    );
  });
});

describe("ao ligar com muitas mensagens antigas", () => {
  it("modera as antigas uma de cada vez e responde o comando novo", async () => {
    resetCommandCooldowns();
    let concurrent = 0;
    let maxConcurrent = 0;
    const replies = [];

    const socket = {
      user: { id: "999@s.whatsapp.net", lid: "888@lid" },
      groupMetadata: async (jid) => {
        concurrent++;
        maxConcurrent = Math.max(maxConcurrent, concurrent);
        await wait(20);
        concurrent--;
        return { id: jid, owner: "1@lid", participants: [{ id: "123@lid", admin: null }] };
      },
      sendMessage: async (jid, content) => {
        replies.push(content.text || "");
        return { key: { id: "x" } };
      },
      sendPresenceUpdate: async () => {},
    };

    const now = Math.floor(Date.now() / 1000);
    const old = Array.from({ length: 30 }, (_, i) => ({
      key: { remoteJid: `rajada${i % 6}@g.us`, fromMe: false, id: `R${i}`, participant: "123@lid" },
      messageTimestamp: now - 30 * 60,
      message: { conversation: `antiga ${i}` },
    }));
    const fresh = {
      key: { remoteJid: "rajada-novo@g.us", fromMe: false, id: "PING", participant: "123@lid" },
      messageTimestamp: now,
      message: { conversation: "/ping" },
    };

    await onMessagesUpsert({ socket, startProcess: Date.now(), messages: [...old, fresh] });
    await wait(1200);

    assert.ok(replies.some((text) => text.includes("Pong")), "o /ping não foi respondido");
    assert.ok(maxConcurrent <= 2, `consultas simultâneas demais: ${maxConcurrent}`);
  });
});

describe("consulta travada", () => {
  it("não segura os pedidos para sempre: usa os últimos dados conhecidos", async () => {
    await getGroupMetadataSmart("travado@g.us", async (jid) => ({ id: jid, subject: "Conhecido", participants: [] }));
    invalidateGroupMetadata("travado@g.us");

    const neverAnswers = () => new Promise(() => {});
    const started = Date.now();
    // Mantém o processo vivo como a conexão do WhatsApp faz no bot real.
    const keepAlive = setInterval(() => {}, 50);
    const result = await getGroupMetadataSmart("travado@g.us", neverAnswers, 200).finally(() =>
      clearInterval(keepAlive),
    );

    assert.strictEqual(result.subject, "Conhecido");
    assert.ok(Date.now() - started < 2000);
  });
});
