/**
 * Conserto automático de sessões de criptografia quebradas.
 */
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, it } from "node:test";
import {
  classifyDecryptFailure,
  deleteSessionsFor,
  isDecryptFailure,
  onBaileysLog,
  registerDecryptFailure,
  resetSessionRepair,
} from "../utils/sessionRepair.js";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "auth-"));
const files = [
  "creds.json",
  "pre-key-1.json",
  "app-state-sync-key-AAA.json",
  "session-5511999999999.0.json",
  "session-5511999999999.12.json",
  "session-123456789012345_1.0.json",
  "session-5521888888888.0.json",
];

function resetFolder() {
  for (const file of fs.readdirSync(folder)) fs.rmSync(path.join(folder, file));
  for (const file of files) fs.writeFileSync(path.join(folder, file), "{}");
}

after(() => fs.rmSync(folder, { recursive: true, force: true }));

describe("conserto de sessões", () => {
  beforeEach(() => {
    resetFolder();
    resetSessionRepair();
  });

  it("apaga só as sessões da pessoa (número e LID), mantendo credenciais", () => {
    const removed = deleteSessionsFor(["5511999999999:12@s.whatsapp.net", "123456789012345:12@lid"], folder);
    assert.strictEqual(removed, 3);
    assert.deepStrictEqual(fs.readdirSync(folder).sort(), [
      "app-state-sync-key-AAA.json",
      "creds.json",
      "pre-key-1.json",
      "session-5521888888888.0.json",
    ]);
  });

  it("só conserta quando a falha se repete", () => {
    const failure = { senderJids: ["5521888888888:0@s.whatsapp.net"], isSelf: false };
    assert.strictEqual(registerDecryptFailure(failure, { now: 1_000, authFolder: folder }), "logged");
    assert.strictEqual(registerDecryptFailure(failure, { now: 2_000, authFolder: folder }), "repaired");
    assert.ok(!fs.existsSync(path.join(folder, "session-5521888888888.0.json")));
    // Não repete o conserto logo em seguida.
    assert.strictEqual(registerDecryptFailure(failure, { now: 3_000, authFolder: folder }), "logged");
  });

  it("falhas nas suas próprias mensagens consertam a sessão com o seu número", () => {
    const own = ["5511999999999:12@s.whatsapp.net", "123456789012345:12@lid"];
    const entry = { msg: "failed to decrypt message", key: { fromMe: true }, sender: "5511999999999:0@s.whatsapp.net" };

    // Sem pasta real aqui: o teste confere a decisão; a remoção já foi testada acima.
    assert.strictEqual(onBaileysLog(entry, own), "logged");
    assert.strictEqual(onBaileysLog(entry, own), "repaired");
    assert.strictEqual(onBaileysLog({ msg: "outra coisa" }, own), null);
  });

  it("em grupo, conta as falhas por PESSOA (não pelo grupo) e mostra quem foi", () => {
    const group = "120363271613159401@g.us";
    const entry = (author) => ({
      msg: "failed to decrypt message",
      key: { remoteJid: group, participant: author, fromMe: false },
      sender: group,
      author,
    });

    const lines = [];
    const original = console.log;
    console.log = (...args) => lines.push(args.join(" "));

    try {
      // Duas pessoas diferentes no mesmo grupo: cada uma tem 1 falha só.
      assert.strictEqual(onBaileysLog(entry("111111111111111:3@lid")), "logged");
      assert.strictEqual(onBaileysLog(entry("222222222222222@lid")), "logged");
    } finally {
      console.log = original;
    }

    assert.ok(lines.some((line) => line.includes("de 111111111111111 no grupo 120363271613159401")), lines.join("\n"));
    assert.ok(lines.some((line) => line.includes("de 222222222222222 no grupo 120363271613159401")), lines.join("\n"));
  });

  it("mensagem repetida e chave de grupo não apagam sessões boas (nem a sua)", () => {
    // Número que não existe na pasta real: nada pode ser apagado aqui.
    const own = ["5500000000001:12@s.whatsapp.net"];
    const duplicate = {
      msg: "failed to decrypt message",
      key: { fromMe: true },
      messageType: "msg",
      err: new Error("Key used already or never filled"),
    };
    const groupKey = {
      msg: "failed to decrypt message",
      key: { remoteJid: "120363000000000001@g.us", participant: "111111111111111@lid", fromMe: false },
      sender: "120363000000000001@g.us",
      author: "111111111111111@lid",
      messageType: "skmsg",
      err: new Error("No session found to decrypt message"),
    };

    for (let i = 0; i < 5; i++) {
      assert.strictEqual(onBaileysLog(duplicate, own), "ignored");
      assert.strictEqual(onBaileysLog(groupKey, own), "ignored");
    }

    // Defeito de verdade na sessão com você continua sendo consertado.
    const badMac = { msg: "failed to decrypt message", key: { fromMe: true }, messageType: "pkmsg", err: new Error("Bad MAC") };
    assert.strictEqual(onBaileysLog(badMac, own), "logged");
    assert.strictEqual(onBaileysLog(badMac, own), "repaired");
  });

  it("classifica as falhas de leitura", () => {
    assert.strictEqual(classifyDecryptFailure({ messageType: "msg", err: new Error("Key used already or never filled") }), "duplicate");
    assert.strictEqual(classifyDecryptFailure({ messageType: "skmsg", err: new Error("Received message with old counter: 5, 3") }), "duplicate");
    assert.strictEqual(classifyDecryptFailure({ messageType: "skmsg", err: new Error("qualquer coisa") }), "group-key");
    assert.strictEqual(classifyDecryptFailure({ err: new Error("No SenderKeyRecord found for decryption") }), "group-key");
    assert.strictEqual(classifyDecryptFailure({ messageType: "pkmsg", err: new Error("Bad MAC") }), "session");
    assert.strictEqual(classifyDecryptFailure({ messageType: "msg", err: new Error("No matching sessions found for message") }), "session");
    // Registro sem detalhes (Baileys antiga): conta como antes.
    assert.strictEqual(classifyDecryptFailure({}), "session");
  });

  it("reconhece o aviso de mensagem não lida", () => {
    assert.strictEqual(isDecryptFailure({ messageStubType: 2 }), true);
    assert.strictEqual(isDecryptFailure({ messageStubType: 2, message: { conversation: "oi" } }), false);
  });
});
