/**
 * Menu novo, comandos novos (busca, jogos, conversor, relógio) e advertências.
 */
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import anagrama, { ANAGRAM_WORDS } from "../commands/member/funny/anagrama.js";
import bandeira from "../commands/member/funny/bandeira.js";
import matematica from "../commands/member/funny/matematica.js";
import termo, { termoReward } from "../commands/member/funny/termo.js";
import buscar, { searchCommands } from "../commands/member/buscar.js";
import fotoPerfil from "../commands/member/foto-perfil.js";
import info from "../commands/member/info.js";
import { convertUnits, parseConversion } from "../commands/member/utilidades/converter.js";
import { describeDifference, findPlace, zoneOffsetMinutes } from "../commands/member/utilidades/hora.js";
import warn from "../commands/admin/warn.js";
import unwarn from "../commands/admin/unwarn.js";
import limiteAdvertencias from "../commands/admin/limite-advertencias.js";
import advertencias from "../commands/admin/advertencias.js";
import { TERMO_PALAVRAS } from "../data/jogos.js";
import { InvalidParameterError, WarningError } from "../errors/index.js";
import { MENU_CATEGORIES, findMenuSection, menuEntries, menuIndex, menuMessage, menuSections } from "../menu.js";
import { getBalance } from "../utils/economy.js";
import { getGame, resetGames } from "../utils/games.js";
import { formatCommand, getCommandIndex, readCommandImports } from "../utils/index.js";
import { getAllWarns, getWarnLimit, listWarnedMembers, parseWarnTarget } from "../utils/warnSystem.js";
import {
  flagEmoji,
  mathProblem,
  matchesAnswer,
  normalizeWord,
  parseNumberAnswer,
  revealHint,
  scoreTermo,
  scramble,
} from "../utils/wordGames.js";

const dbDir = path.resolve(import.meta.dirname, "..", "..", "database");
const files = ["economy.json", "warns.json"];
const backups = {};

before(() => {
  for (const name of files) {
    const file = path.join(dbDir, name);
    backups[name] = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : undefined;
  }
});

after(() => {
  resetGames();
  for (const name of files) {
    const file = path.join(dbDir, name);
    if (backups[name] === undefined) fs.rmSync(file, { force: true });
    else fs.writeFileSync(file, backups[name]);
  }
});

/** Mensagens que um comando mandaria, para conferir nos testes. */
function fakeProps(overrides = {}) {
  const out = { replies: [], texts: [], reacts: [], images: [], removed: [] };
  const props = {
    args: [],
    fullArgs: "",
    remoteJid: "jogos-teste@g.us",
    userLid: "111@lid",
    isReply: false,
    replyLid: null,
    webMessage: { key: { id: "X" }, message: {} },
    socket: {
      user: { id: "999:1@s.whatsapp.net", lid: "999:1@lid" },
      profilePictureUrl: async () => "https://example.com/foto.jpg",
      sendMessage: async (jid, content) => out.images.push(content),
      groupParticipantsUpdate: async (jid, ids, action) => out.removed.push({ ids, action }),
    },
    sendReply: async (text) => out.replies.push(text),
    sendText: async (text, mentions) => out.texts.push({ text, mentions }),
    sendReact: async (emoji) => out.reacts.push(emoji),
    sendSuccessReact: async () => out.reacts.push("✅"),
    ...overrides,
  };
  return { props, out };
}

const mention = (jid) => ({ key: { id: "M" }, message: { extendedTextMessage: { text: "x", contextInfo: { mentionedJid: [jid] } } } });

// Apelidos de comandos só de exemplo para programadores (não entram no menu).
const DEVELOPER_ONLY = /^(enviar-|obter-)|^(exemplo-gatilho|funcoes-grupo|testing|menu)$/;

describe("integridade dos comandos e do menu", () => {
  it("todo comando tem nome, apelidos, descrição, uso e handle", async () => {
    const imports = await readCommandImports();

    for (const [type, commands] of Object.entries(imports)) {
      for (const command of commands) {
        const where = `${type}/${command?.name}`;
        assert.ok(command?.name, `${where}: sem name`);
        assert.ok(Array.isArray(command.commands) && command.commands.length, `${where}: sem commands`);
        assert.strictEqual(typeof command.handle, "function", `${where}: sem handle`);
        assert.ok(command.description, `${where}: sem description`);
        assert.ok(command.usage, `${where}: sem usage`);
      }
    }
  });

  it("nenhum apelido é usado por dois comandos", async () => {
    const imports = await readCommandImports();
    const owners = new Map();

    for (const [type, commands] of Object.entries(imports)) {
      for (const command of commands) {
        for (const alias of command.commands) {
          const key = formatCommand(alias);
          const where = `${type}/${command.name}`;
          assert.ok(!owners.has(key) || owners.get(key) === where, `"${alias}" está em ${owners.get(key)} e em ${where}`);
          owners.set(key, where);
        }
      }
    }
  });

  it("todo item do menu aponta para um comando que existe", async () => {
    const index = await getCommandIndex();
    for (const entry of menuEntries()) {
      assert.ok(index.get(formatCommand(entry.command)), `/${entry.command} (${entry.category}) não existe`);
    }
  });

  it("todo comando para usuários aparece no menu", async () => {
    const imports = await readCommandImports();
    const inMenu = new Set(menuEntries().map((entry) => formatCommand(entry.command)));

    for (const [type, commands] of Object.entries(imports)) {
      for (const command of commands) {
        if (DEVELOPER_ONLY.test(command.name)) continue;
        assert.ok(
          command.commands.some((alias) => inMenu.has(formatCommand(alias))),
          `${type}/${command.name} não está no menu`,
        );
      }
    }
  });

  it("nenhum comando aparece duas vezes no menu", () => {
    const seen = new Set();
    for (const entry of menuEntries()) {
      const key = formatCommand(entry.command);
      assert.ok(!seen.has(key), `/${entry.command} repetido no menu`);
      seen.add(key);
    }
  });

  it("a palavra mostrada no índice abre a categoria certa", () => {
    for (const category of MENU_CATEGORIES) {
      assert.strictEqual(findMenuSection("x@g.us", category.word)?.title, category.title);
    }
    assert.strictEqual(findMenuSection("x@g.us", "proteções").title, "PROTEÇÕES");
    assert.strictEqual(findMenuSection("x@g.us", "figu").title, "FIGURINHAS");
    assert.strictEqual(findMenuSection("x@g.us", "efeitos de áudio").title, "EFEITOS DE ÁUDIO");
  });

  it("legendas cabem no WhatsApp e não quebram com nome estranho", () => {
    const index = menuIndex("x@g.us", { name: "*Nome*\ncom quebra de linha e muito muito comprido" });
    assert.ok(index.length < 1500, `índice com ${index.length} caracteres`);
    assert.ok(!index.includes("\ncom quebra"), "o nome não pode quebrar linha");
    assert.match(index, /Nome com quebra/);

    const full = menuMessage("x@g.us");
    assert.ok(full.length < 7000, `menu completo com ${full.length} caracteres`);
    for (const section of menuSections("x@g.us")) {
      assert.ok(full.includes(section.title), section.title);
      assert.ok(section.text.length < 4000, `${section.title} muito longa`);
    }
  });

  it("usa o prefixo do grupo e a saudação muda com a hora", () => {
    const morning = menuIndex("x@g.us", { now: new Date("2026-01-10T12:00:00Z") });
    const night = menuIndex("x@g.us", { now: new Date("2026-01-10T01:00:00Z") });
    assert.match(morning, /Bom dia!/);
    assert.match(night, /Boa noite!/);
  });
});

describe("/buscar", () => {
  it("acha pelo nome, pela descrição e ignora acentos e plural", async () => {
    const names = async (query) => (await searchCommands(query)).map((entry) => entry.command);

    assert.ok((await names("figurinhas")).includes("sticker"));
    assert.ok((await names("baixar música")).includes("play"));
    assert.ok((await names("advertência")).includes("warn"));
    assert.ok((await names("grave")).includes("grave"));
    assert.deepStrictEqual(await names("xyzxyzxyz"), []);
  });

  it("responde com a lista ou explica o que fazer", async () => {
    const { props, out } = fakeProps({ fullArgs: "termo" });
    await buscar.handle(props);
    assert.match(out.replies[0], /\/termo/);

    await assert.rejects(buscar.handle(fakeProps({ fullArgs: "" }).props), InvalidParameterError);
    await assert.rejects(buscar.handle(fakeProps({ fullArgs: "qwertyuiop" }).props), WarningError);
  });
});

describe("/info", () => {
  it("acha o comando por qualquer apelido e diz quem pode usar", async () => {
    const { props, out } = fakeProps({ args: ["advt"] });
    await info.handle(props);
    assert.match(out.replies[0], /\/warn/);
    assert.match(out.replies[0], /admins do grupo/);
  });
});

describe("termo", () => {
  it("todas as palavras têm 5 letras", () => {
    for (const word of TERMO_PALAVRAS) assert.strictEqual(normalizeWord(word).length, 5, word);
  });

  it("pinta as letras certo, inclusive repetidas", () => {
    assert.deepStrictEqual(scoreTermo("terra", "arara"), ["absent", "present", "absent", "correct", "correct"]);
    assert.deepStrictEqual(scoreTermo("piano", "ppppp"), ["correct", "absent", "absent", "absent", "absent"]);
    assert.deepStrictEqual(scoreTermo("carta", "carta"), Array(5).fill("correct"));
    assert.deepStrictEqual(scoreTermo("abcde", "eabcd"), Array(5).fill("present"));
  });

  it("jogo completo: chute errado, chute certo, moedas e fim do jogo", async () => {
    const group = "termo-teste@g.us";
    const start = fakeProps({ remoteJid: group });
    await termo.handle(start.props);
    assert.match(start.out.replies[0], /TERMO/);

    const game = getGame(group, "termo");
    game.word = "carta";
    game.display = "carta";

    const wrong = fakeProps({ remoteJid: group, fullArgs: "TERRA" });
    await termo.handle(wrong.props);
    assert.match(wrong.out.replies[0], /tentativa 2\/6/);

    const short = fakeProps({ remoteJid: group, fullArgs: "oi" });
    await termo.handle(short.props);
    assert.match(short.out.replies[0], /5 letras/);

    const before = getBalance(group, "111@lid");
    const right = fakeProps({ remoteJid: group, fullArgs: "Cárta" });
    await termo.handle(right.props);
    assert.match(right.out.texts[0].text, /acertou em \*2\* tentativas/);
    assert.strictEqual(getBalance(group, "111@lid") - before, termoReward(2));
    assert.strictEqual(getGame(group, "termo"), null);
  });

  it("acaba depois de 6 chutes errados", async () => {
    const group = "termo-perde@g.us";
    await termo.handle(fakeProps({ remoteJid: group }).props);
    getGame(group, "termo").word = "zebra";

    let last;
    for (const guess of ["carta", "porta", "festa", "mundo", "livro", "sonho"]) {
      last = fakeProps({ remoteJid: group, fullArgs: guess });
      await termo.handle(last.props);
    }

    assert.match(last.out.replies[0], /Acabaram as tentativas/);
    assert.strictEqual(getGame(group, "termo"), null);
  });
});

describe("anagrama, bandeira e matemática", () => {
  it("embaralha sem devolver a mesma palavra", () => {
    for (const { word } of ANAGRAM_WORDS) {
      const mixed = scramble(word);
      assert.notStrictEqual(mixed, word);
      assert.deepStrictEqual([...mixed].sort(), [...word].sort());
    }
  });

  it("anagrama: dica, erro e acerto", async () => {
    const group = "anagrama-teste@g.us";
    await anagrama.handle(fakeProps({ remoteJid: group }).props);
    const game = getGame(group, "anagrama");
    Object.assign(game, { word: "girafa", scrambled: "afarig", category: "Animal" });

    const hint = fakeProps({ remoteJid: group, fullArgs: "dica" });
    await anagrama.handle(hint.props);
    assert.match(hint.out.replies[0], /G _ _ _ _ _/);

    const wrong = fakeProps({ remoteJid: group, fullArgs: "farofa" });
    await anagrama.handle(wrong.props);
    assert.deepStrictEqual(wrong.out.reacts, ["❌"]);

    const right = fakeProps({ remoteJid: group, fullArgs: "GIRAFA" });
    await anagrama.handle(right.props);
    assert.match(right.out.texts[0].text, /acertou/);
    assert.strictEqual(getGame(group, "anagrama"), null);
  });

  it("bandeira: aceita outros nomes e ignora acentos", async () => {
    assert.strictEqual(flagEmoji("BR"), "🇧🇷");
    assert.ok(matchesAnswer("eua", ["Estados Unidos", "EUA"]));
    assert.ok(matchesAnswer("o japao", ["Japão"]));
    assert.ok(matchesAnswer("reinounido", ["Reino Unido"]));
    assert.ok(!matchesAnswer("", ["Brasil"]));
    assert.strictEqual(revealHint("brasil", 2), "B R _ _ _ _");

    const group = "bandeira-teste@g.us";
    await bandeira.handle(fakeProps({ remoteJid: group }).props);
    Object.assign(getGame(group, "bandeira"), { flag: "🇯🇵", name: "Japão", accepted: ["Japão"] });

    const right = fakeProps({ remoteJid: group, fullArgs: "japao" });
    await bandeira.handle(right.props);
    assert.match(right.out.texts[0].text, /Japão/);
  });

  it("matemática: contas sempre com resposta inteira e resposta certa paga", async () => {
    for (let i = 0; i < 300; i++) {
      const { question, answer, reward } = mathProblem();
      assert.ok(Number.isInteger(answer) && answer >= 0, question);
      assert.ok(reward > 0);
    }
    assert.strictEqual(parseNumberAnswer("1.234"), 1234);
    assert.strictEqual(parseNumberAnswer("-5"), -5);
    assert.strictEqual(parseNumberAnswer("abc"), null);

    const group = "mat-teste@g.us";
    await matematica.handle(fakeProps({ remoteJid: group }).props);
    Object.assign(getGame(group, "matematica"), { question: "2 + 2", answer: 4, reward: 30 });

    const wrong = fakeProps({ remoteJid: group, fullArgs: "5" });
    await matematica.handle(wrong.props);
    assert.deepStrictEqual(wrong.out.reacts, ["❌"]);

    const before = getBalance(group, "111@lid");
    await matematica.handle(fakeProps({ remoteJid: group, fullArgs: "4" }).props);
    assert.strictEqual(getBalance(group, "111@lid") - before, 30);
  });
});

describe("/converter e /hora", () => {
  it("converte unidades comuns", () => {
    const convert = (text) => {
      const { value, from, to } = parseConversion(text);
      return convertUnits(value, from, to).result;
    };

    assert.ok(Math.abs(convert("10 km mi") - 6.2137) < 0.001);
    assert.strictEqual(convert("100 c f"), 212);
    assert.strictEqual(convert("-40 °C em F"), -40);
    assert.strictEqual(convert("2 gb mb"), 2048);
    assert.strictEqual(convert("1 arroba kg"), 15);
    assert.strictEqual(convert("10,5 m para cm"), 1050);
    assert.throws(() => convert("10 km kg"), WarningError);
    assert.strictEqual(parseConversion("10 km"), null);
  });

  it("acha cidades e países e calcula a diferença", () => {
    assert.strictEqual(findPlace("Tóquio").zone, "Asia/Tokyo");
    assert.strictEqual(findPlace("japão").zone, "Asia/Tokyo");
    assert.strictEqual(findPlace("Europe/Paris").zone, "Europe/Paris");
    assert.strictEqual(findPlace("lugar que não existe"), null);
    assert.strictEqual(zoneOffsetMinutes("Asia/Tokyo", new Date("2026-06-01T00:00:00Z")), 540);
    assert.strictEqual(zoneOffsetMinutes("America/Sao_Paulo", new Date("2026-06-01T00:00:00Z")), -180);
    assert.strictEqual(describeDifference(720), "12h à frente de Brasília");
    assert.strictEqual(describeDifference(-90), "1h30min atrás de Brasília");
    assert.strictEqual(describeDifference(0), "mesmo horário de Brasília");
  });
});

describe("/foto-perfil", () => {
  it("manda a foto de quem foi marcado", async () => {
    const { props, out } = fakeProps({ webMessage: mention("222@lid") });
    await fotoPerfil.handle(props);
    assert.deepStrictEqual(out.images[0].mentions, ["222@lid"]);
    assert.strictEqual(out.images[0].image.url, "https://example.com/foto.jpg");
  });

  it("avisa quando não tem foto", async () => {
    const { props } = fakeProps({
      socket: { profilePictureUrl: async () => { throw new Error("item-not-found"); } },
    });
    await assert.rejects(fotoPerfil.handle(props), WarningError);
  });
});

describe("advertências", () => {
  const group = "advertencias-teste@g.us";
  const target = "222@lid";

  it("o motivo depois da marcação não se perde", () => {
    const parsed = parseWarnTarget({ webMessage: mention(target), fullArgs: "@222 mandou link / spam", userLid: "111@lid" });
    assert.strictEqual(parsed.targetLid, target);
    assert.strictEqual(parsed.rest.join(" "), "mandou link / spam");
  });

  it("dá advertência, lista, tira pelo número e remove no limite", async () => {
    await limiteAdvertencias.handle(fakeProps({ remoteJid: group, fullArgs: "2", args: ["2"] }).props);
    assert.strictEqual(getWarnLimit(group), 2);

    const first = fakeProps({ remoteJid: group, webMessage: mention(target), fullArgs: "@222 flood" });
    await warn.handle(first.props);
    assert.match(first.out.replies[0], /flood/);
    assert.match(first.out.replies[0], /1\/2/);

    const list = fakeProps({ remoteJid: group, webMessage: mention(target), fullArgs: "@222 lista" });
    await unwarn.handle(list.props);
    assert.match(list.out.replies[0], /1\. _flood_/);
    assert.strictEqual(getAllWarns(group, target).filter((w) => w.valid).length, 1, "listar não pode tirar advertência");

    const byNumber = fakeProps({ remoteJid: group, webMessage: mention(target), fullArgs: "@222 1" });
    await unwarn.handle(byNumber.props);
    assert.match(byNumber.out.replies[0], /nº 1/);
    assert.deepStrictEqual(listWarnedMembers(group), []);

    await warn.handle(fakeProps({ remoteJid: group, webMessage: mention(target), fullArgs: "@222 a" }).props);
    const second = fakeProps({ remoteJid: group, webMessage: mention(target), fullArgs: "@222 b" });
    await warn.handle(second.props);
    assert.deepStrictEqual(second.out.removed, [{ ids: [target], action: "remove" }]);

    const summary = fakeProps({ remoteJid: group });
    await advertencias.handle(summary.props);
    assert.match(summary.out.replies[0] || summary.out.texts[0]?.text || "", /222/);
  });

  it("não deixa advertir a si mesmo", async () => {
    const { props } = fakeProps({ remoteJid: group, webMessage: mention("111@lid"), fullArgs: "@111" });
    await assert.rejects(warn.handle(props));
  });
});
