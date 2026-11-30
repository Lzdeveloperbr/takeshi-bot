/**
 * /menu por categorias.
 */
import assert from "node:assert";
import { describe, it } from "node:test";
import menu from "../commands/member/menu.js";
import { findMenuSection, menuIndex, menuSections } from "../menu.js";

const jid = "menu-teste@g.us";

async function run(args) {
  const out = { replies: [], images: [] };
  await menu.handle({
    args,
    remoteJid: jid,
    webMessage: { key: {} },
    socket: { sendMessage: async (_, content) => out.images.push(content.caption) },
    sendReply: async (t) => out.replies.push(t),
    sendSuccessReact: async () => {},
  });
  return out;
}

describe("menu por categorias", () => {
  it("o índice lista todas as categorias com a quantidade", () => {
    const index = menuIndex(jid);
    for (const section of menuSections(jid)) {
      assert.ok(index.includes(`(${section.count})`), section.title);
    }
    assert.ok(!/menu bem/.test(index));
    assert.match(index, /menu completo/);
  });

  it("acha categorias pelo começo do nome e sem acento", () => {
    assert.strictEqual(findMenuSection(jid, "jogos").title, "JOGOS");
    assert.strictEqual(findMenuSection(jid, "efeitos").title, "EFEITOS DE ÁUDIO");
    assert.strictEqual(findMenuSection(jid, "admin").title, "ADMINS");
    assert.strictEqual(findMenuSection(jid, "naoexiste"), null);
  });

  it("/menu manda o índice; /menu jogos só a seção; /menu completo tudo", async () => {
    const index = await run([]);
    assert.match(index.images[0], /CATEGORIAS/);
    assert.ok(index.images[0].length < 2500);

    const jogos = await run(["jogos"]);
    assert.match(jogos.replies[0], /JOGOS/);
    assert.ok(!jogos.replies[0].includes("ECONOMIA"));

    const completo = await run(["completo"]);
    assert.match(completo.images[0], /ECONOMIA/);
    assert.match(completo.images[0], /JOGOS/);

    const erro = await run(["xyz"]);
    assert.match(erro.replies[0], /Categoria não encontrada/);
  });
});
