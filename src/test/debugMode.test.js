/**
 * npm run debug: mostra cada mensagem que chega, inclusive as vazias.
 */
import assert from "node:assert";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { describe, it } from "node:test";

const root = path.resolve(import.meta.dirname, "..", "..");

describe("modo debug", () => {
  it("mostra mensagens com texto e as que chegaram vazias (falha de criptografia)", () => {
    const script = `
      const { onMessagesUpsert } = await import("./src/middlewares/onMesssagesUpsert.js");
      const socket = { user: {}, sendMessage: async () => ({}), sendPresenceUpdate: async () => {}, groupMetadata: async () => ({ participants: [] }) };
      const now = Math.floor(Date.now() / 1000);
      await onMessagesUpsert({ socket, type: "notify", startProcess: Date.now(), messages: [
        { key: { remoteJid: "123@lid", fromMe: true, id: "A" }, messageTimestamp: now, messageStubType: 2, messageStubParameters: ["Key used already or never filled"] },
        { key: { remoteJid: "123@lid", fromMe: true, id: "B" }, messageTimestamp: now, message: { extendedTextMessage: { text: "oi bot" } } },
      ] });
      process.exit(0);
    `;

    const output = execFileSync(process.execPath, ["--input-type=module", "-e", script], {
      cwd: root,
      env: { ...process.env, BOT_DEBUG: "1" },
    }).toString();

    assert.match(output, /evento messages\.upsert: 2 mensagem\(ns\), tipo=notify/);
    assert.match(output, /eu=sim .* SEM CONTEÚDO \(aviso 2: Key used already/);
    assert.match(output, /extendedTextMessage "oi bot"/);
  });
});
