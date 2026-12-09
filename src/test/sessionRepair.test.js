/**
 * Conserto automático de sessões de criptografia quebradas.
 */
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, it } from "node:test";
import {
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

  it("reconhece o aviso de mensagem não lida", () => {
    assert.strictEqual(isDecryptFailure({ messageStubType: 2 }), true);
    assert.strictEqual(isDecryptFailure({ messageStubType: 2, message: { conversation: "oi" } }), false);
  });
});
