/**
 * Logo depois de ligar: mensagens antigas acumuladas não podem atrasar os
 * comandos novos, e os dados dos grupos são pré-carregados.
 */
import assert from "node:assert";
import { describe, it } from "node:test";
import { getCachedGroupMetadata, warmGroupMetadataCache } from "../connection.js";
import { onMessagesUpsert } from "../middlewares/onMesssagesUpsert.js";
import { resetCommandCooldowns } from "../utils/cooldown.js";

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
