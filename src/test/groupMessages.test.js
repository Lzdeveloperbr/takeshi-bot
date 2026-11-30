/**
 * Boas-vindas/saída por grupo, mensagens diárias e envio pela conexão atual.
 */
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import mensagemDiaria from "../commands/admin/mensagem-diaria.js";
import setBoasVindas from "../commands/admin/set-boasvindas.js";
import { onGroupParticipantsUpdate } from "../middlewares/onGroupParticipantsUpdate.js";
import * as database from "../utils/database.js";
import { runDailyMessages, sendWithCurrentSocket } from "../utils/scheduler.js";

const dbDir = path.resolve(import.meta.dirname, "..", "..", "database");
const files = ["group-messages.json", "daily-messages.json", "welcome-groups.json", "exit-groups.json"];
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

const group = "msgs-teste@g.us";

function socket(sent) {
  return {
    user: {},
    sendMessage: async (jid, content) => sent.push([jid, content]),
    groupMetadata: async () => ({ subject: "Galera", participants: [{}, {}] }),
    profilePictureUrl: async () => {
      throw new Error("sem foto");
    },
    groupParticipantsUpdate: async () => {},
  };
}

describe("boas-vindas personalizadas", () => {
  it("salva com quebras de linha e usa no grupo", async () => {
    const replies = [];
    await setBoasVindas.handle({
      isGroup: true,
      remoteJid: group,
      fullMessage: "/set-boasvindas Oi @member!\nBem-vindo ao @group (@count)",
      fullArgs: "Oi @member!\nBem-vindo ao @group (@count)",
      sendReply: async (t) => replies.push(t),
      sendSuccessReply: async (t) => replies.push(t),
    });
    assert.strictEqual(database.getGroupMessages(group).welcome, "Oi @member!\nBem-vindo ao @group (@count)");

    database.activateWelcomeGroup(group);

    const sent = [];
    await onGroupParticipantsUpdate({ data: "5511@lid", remoteJid: group, socket: socket(sent), action: "add" });
    assert.strictEqual(sent[0][1].text, "Oi @5511!\nBem-vindo ao Galera (2)");
  });

  it("'padrao' volta ao texto padrão", async () => {
    await setBoasVindas.handle({
      isGroup: true,
      remoteJid: group,
      fullMessage: "/set-boasvindas padrao",
      fullArgs: "padrao",
      sendReply: async () => {},
      sendSuccessReply: async () => {},
    });
    assert.strictEqual(database.getGroupMessages(group).welcome, undefined);
  });
});

describe("mensagens diárias", () => {
  const run = (fullArgs) => {
    const out = [];
    return mensagemDiaria
      .handle({
        isGroup: true,
        remoteJid: group,
        fullArgs,
        fullMessage: `/mensagem-diaria ${fullArgs}`,
        sendReply: async (t) => out.push(t),
        sendSuccessReply: async (t) => out.push(t),
      })
      .then(() => out);
  };

  it("cria, lista, envia no horário uma vez e remove", async () => {
    await run("8h Bom dia!\nTenham um ótimo dia");
    await run("20:30 Boa noite");
    assert.deepStrictEqual(database.getDailyMessages()[group].map((m) => m.time), ["08:00", "20:30"]);
    assert.match((await run(""))[0], /1\. \*08:00\*/);

    const sent = [];
    const now = { minutes: 8 * 60 + 1 };
    await runDailyMessages(socket(sent), now, 1_000_000);
    await runDailyMessages(socket(sent), now, 1_000_000 + 60_000);
    const mine = sent.filter(([jid]) => jid === group);
    assert.strictEqual(mine.length, 1);
    assert.strictEqual(mine[0][1].text, "Bom dia!\nTenham um ótimo dia");

    await run("remover 1");
    assert.deepStrictEqual(database.getDailyMessages()[group].map((m) => m.time), ["20:30"]);
    await run("remover 1");
    assert.strictEqual(database.getDailyMessages()[group], undefined);
  });

  it("recusa horário inválido", async () => {
    await assert.rejects(run("25:00 oi"), /Use:/);
  });
});

describe("envio pela conexão atual", () => {
  it("usa o socket do momento do envio", async () => {
    const sent = [];
    const ok = await sendWithCurrentSocket("g@g.us", { text: "oi" }, 1, () => socket(sent));
    assert.strictEqual(ok, true);
    assert.strictEqual(sent.length, 1);
  });
});
