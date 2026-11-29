/**
 * Parte +18: só funciona onde um admin ligou o modo18.
 */
import assert from "node:assert";
import { describe, it } from "node:test";
import mais18 from "../commands/member/adulto/mais18.js";
import { WarningError } from "../errors/index.js";
import * as database from "../utils/database.js";
import { useGroupRestrictionsCleanup } from "./helpers/groupRestrictions.js";

const remoteJid = "modo18-teste@g.us";

function run(commandName, extra = {}) {
  const out = [];
  return mais18
    .handle({
      commandName,
      isGroup: true,
      remoteJid,
      userLid: "a@lid",
      fullArgs: "",
      webMessage: { pushName: "Ana" },
      sendReply: async (t) => out.push(t),
      sendText: async (t) => out.push(t),
      sendReact: async () => {},
      ...extra,
    })
    .then(() => out);
}

describe("parte +18 desligada", () => {
  it("recusa e explica como ligar", async () => {
    await assert.rejects(run("vd18"), (error) => error instanceof WarningError && /modo18 1/.test(error.message));
  });

  it("recusa no privado", async () => {
    await assert.rejects(run("piada18", { isGroup: false, remoteJid: "1@s.whatsapp.net" }), WarningError);
  });
});

describe("parte +18 ligada", () => {
  useGroupRestrictionsCleanup(() => {
    database.updateIsActiveGroupRestriction(remoteJid, "modo-18", true);
  });

  it("responde cada brincadeira", async () => {
    assert.match((await run("verdade18"))[0], /VERDADE \+18/);
    assert.match((await run("desafio18"))[0], /DESAFIO \+18/);
    assert.match((await run("eununca18"))[0], /Eu nunca/);
    assert.ok((await run("piada18"))[0].length > 10);
    assert.match((await run("menu18"))[0], /PARTE \+18/);
  });
});
