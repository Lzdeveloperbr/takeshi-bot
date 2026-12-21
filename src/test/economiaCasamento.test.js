import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import aceitar from "../commands/member/casamento/aceitar.js";
import casamento from "../commands/member/casamento/casamento.js";
import casar from "../commands/member/casamento/casar.js";
import divorciar from "../commands/member/casamento/divorciar.js";
import recusar from "../commands/member/casamento/recusar.js";
import crime from "../commands/member/economia/crime.js";
import pescar, { fish } from "../commands/member/economia/pescar.js";
import trabalhar from "../commands/member/economia/trabalhar.js";
import charada, { pickRiddle } from "../commands/member/funny/charada.js";
import { CHARADAS } from "../data/jogos.js";
import { PESCARIA, RARIDADES } from "../data/economia.js";
import { WarningError } from "../errors/index.js";
import { getMarriage, removeMarriage, saveMarriage } from "../utils/database.js";
import {
  claimTimedReward,
  commitCrime,
  CRIME_COOLDOWN_MS,
  getBalance,
  JAIL_MS,
  pickWeighted,
  WORK_COOLDOWN_MS,
} from "../utils/economy.js";
import { getGame, resetGames } from "../utils/games.js";
import { listCouples, marriageAge } from "../utils/marriage.js";
import { matchesRiddle, normalizeWord } from "../utils/wordGames.js";

const dbDir = path.resolve(import.meta.dirname, "..", "..", "database");
const files = ["economy.json", "marriages.json"];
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

beforeEach(() => resetGames());

function fakeProps(overrides = {}) {
  const out = { replies: [], texts: [], reacts: [] };
  const props = {
    args: [],
    fullArgs: "",
    commandName: "",
    isGroup: true,
    remoteJid: "economia-teste@g.us",
    userLid: "111@lid",
    isReply: false,
    replyLid: null,
    webMessage: { key: { id: "X" }, message: {} },
    socket: { user: { id: "999:1@s.whatsapp.net", lid: "999:1@lid" } },
    sendReply: async (text) => out.replies.push(text),
    sendText: async (text, mentions) => out.texts.push({ text, mentions }),
    sendReact: async (emoji) => out.reacts.push(emoji),
    ...overrides,
  };
  return { props, out };
}

const mention = (jid) => ({
  key: { id: "M" },
  message: { extendedTextMessage: { text: "x", contextInfo: { mentionedJid: [jid] } } },
});

describe("trabalhar e pescar", () => {
  it("dá moedas e depois pede para esperar", async () => {
    const group = "trabalho-teste@g.us";
    const start = getBalance(group, "1@lid");
    const first = claimTimedReward(group, "1@lid", "lastWork", WORK_COOLDOWN_MS, 100, 1_000_000);

    assert.deepStrictEqual(first, { ok: true, amount: 100, balance: start + 100 });

    const again = claimTimedReward(group, "1@lid", "lastWork", WORK_COOLDOWN_MS, 100, 1_000_000 + 60_000);
    assert.strictEqual(again.ok, false);
    assert.strictEqual(again.reason, "cooldown");
    assert.strictEqual(again.waitMs, WORK_COOLDOWN_MS - 60_000);

    const later = claimTimedReward(group, "1@lid", "lastWork", WORK_COOLDOWN_MS, 50, 1_000_000 + WORK_COOLDOWN_MS);
    assert.strictEqual(later.ok, true);
    assert.strictEqual(getBalance(group, "1@lid"), start + 150);
  });

  it("quem está preso não trabalha", () => {
    const group = "preso-teste@g.us";
    const now = 5_000_000;
    // Sem moedas para a multa do crime: vai preso.
    const crimeResult = commitCrime(group, "2@lid", () => 0.99, now);
    assert.strictEqual(crimeResult.result, "jail");

    const work = claimTimedReward(group, "2@lid", "lastWork", WORK_COOLDOWN_MS, 100, now + 1000);
    assert.strictEqual(work.ok, false);
    assert.strictEqual(work.reason, "jailed");
    assert.strictEqual(work.waitMs, JAIL_MS - 1000);
  });

  it("os comandos respondem e avisam do tempo de espera", async () => {
    const group = "cmd-economia@g.us";
    const first = fakeProps({ remoteJid: group, userLid: "3@lid" });
    await trabalhar.handle(first.props);
    assert.match(first.out.replies[0], /ganhou/);
    assert.ok(getBalance(group, "3@lid") >= 60);

    await assert.rejects(trabalhar.handle(fakeProps({ remoteJid: group, userLid: "3@lid" }).props), WarningError);

    const fishing = fakeProps({ remoteJid: group, userLid: "3@lid" });
    await pescar.handle(fishing.props);
    assert.match(fishing.out.replies[0], /Você pescou/);
    await assert.rejects(pescar.handle(fakeProps({ remoteJid: group, userLid: "3@lid" }).props), WarningError);

    await assert.rejects(trabalhar.handle(fakeProps({ isGroup: false }).props), WarningError);
  });

  it("a pescaria sorteia pelos pesos e o valor fica na faixa", () => {
    assert.strictEqual(pickWeighted([["a", 1], ["b", 3]], () => 0)[0], "a");
    assert.strictEqual(pickWeighted([["a", 1], ["b", 3]], () => 0.2)[0], "a");
    assert.strictEqual(pickWeighted([["a", 1], ["b", 3]], () => 0.5)[0], "b");
    assert.strictEqual(pickWeighted([["a", 1], ["b", 3]], () => 0.999)[0], "b");

    for (let i = 0; i < 300; i++) {
      const caught = fish();
      const entry = PESCARIA.find(([, name]) => name === caught.name);
      assert.ok(entry, caught.name);
      assert.ok(caught.value >= entry[3] && caught.value <= entry[4], `${caught.name}: ${caught.value}`);
      assert.ok(RARIDADES[caught.rarity], caught.rarity);
    }
  });
});

describe("crime", () => {
  it("ganha, paga multa ou vai preso, e respeita o tempo de espera", () => {
    const group = "crime-teste@g.us";
    const now = 10_000_000;

    const success = commitCrime(group, "4@lid", () => 0, now);
    assert.strictEqual(success.result, "success");
    assert.strictEqual(success.amount, 250);

    const cooldown = commitCrime(group, "4@lid", () => 0, now + 1000);
    assert.strictEqual(cooldown.result, "cooldown");

    // 1º sorteio: deu errado (0.99); 2º sorteio: multa mínima (0).
    const sequence = [0.99, 0];
    const fined = commitCrime(group, "4@lid", () => sequence.shift(), now + CRIME_COOLDOWN_MS);
    assert.strictEqual(fined.result, "fined");
    assert.strictEqual(fined.fine, 150);
    assert.strictEqual(getBalance(group, "4@lid"), 100);
  });

  it("o comando conta a história", async () => {
    const { props, out } = fakeProps({ remoteJid: "crime-cmd@g.us", userLid: "5@lid" });
    await crime.handle(props);
    assert.ok(out.replies[0].length > 10);
    await assert.rejects(crime.handle(fakeProps({ remoteJid: "crime-cmd@g.us", userLid: "5@lid" }).props), WarningError);
  });
});

describe("casamento", () => {
  const group = "casamento-teste@g.us";
  const ana = "100@lid";
  const bia = "200@lid";
  const caio = "300@lid";

  beforeEach(() => {
    for (const id of [ana, bia, caio]) removeMarriage(group, id);
  });

  it("pedido, aceite, status, lista e divórcio", async () => {
    const proposal = fakeProps({ remoteJid: group, userLid: ana, webMessage: mention(bia) });
    await casar.handle(proposal.props);
    assert.match(proposal.out.texts[0].text, /pedindo/);

    // Só quem foi pedido pode aceitar.
    await assert.rejects(aceitar.handle(fakeProps({ remoteJid: group, userLid: caio }).props), WarningError);

    const accept = fakeProps({ remoteJid: group, userLid: bia });
    await aceitar.handle(accept.props);
    assert.match(accept.out.texts[0].text, /VIVA OS NOIVOS/);
    assert.strictEqual(getMarriage(group, ana).partner, bia);
    assert.strictEqual(getMarriage(group, bia).partner, ana);

    const status = fakeProps({ remoteJid: group, userLid: caio, webMessage: mention(ana) });
    await casamento.handle(status.props);
    assert.match(status.out.texts[0].text, /casado\(a\) com @200/);

    const list = fakeProps({ remoteJid: group, userLid: caio, commandName: "casais" });
    await casamento.handle(list.props);
    assert.match(list.out.texts[0].text, /CASAIS DO GRUPO\* \(1\)/);

    // Casado não pode casar de novo, e ninguém casa com quem já é casado.
    await assert.rejects(casar.handle(fakeProps({ remoteJid: group, userLid: ana, webMessage: mention(caio) }).props), WarningError);
    const taken = fakeProps({ remoteJid: group, userLid: caio, webMessage: mention(bia) });
    await casar.handle(taken.props);
    assert.match(taken.out.texts[0].text, /já é casado/);

    const divorce = fakeProps({ remoteJid: group, userLid: bia });
    await divorciar.handle(divorce.props);
    assert.match(divorce.out.texts[0].text, /divorciaram/);
    assert.strictEqual(getMarriage(group, ana), null);
    assert.strictEqual(getMarriage(group, bia), null);

    await assert.rejects(divorciar.handle(fakeProps({ remoteJid: group, userLid: bia }).props), WarningError);
  });

  it("recusar, pedido duplo e casar com o bot", async () => {
    await casar.handle(fakeProps({ remoteJid: group, userLid: ana, webMessage: mention(bia) }).props);

    const busy = fakeProps({ remoteJid: group, userLid: caio, webMessage: mention(bia) });
    await casar.handle(busy.props);
    assert.match(busy.out.texts[0].text, /já tem um pedido/);

    const refuse = fakeProps({ remoteJid: group, userLid: bia });
    await recusar.handle(refuse.props);
    assert.match(refuse.out.texts[0].text, /recusou/);
    assert.strictEqual(getMarriage(group, bia), null);
    await assert.rejects(recusar.handle(fakeProps({ remoteJid: group, userLid: bia }).props), WarningError);

    // Os dois se pedem: o segundo pedido vale como aceite.
    await casar.handle(fakeProps({ remoteJid: group, userLid: ana, webMessage: mention(caio) }).props);
    const mutual = fakeProps({ remoteJid: group, userLid: caio, webMessage: mention(ana) });
    await casar.handle(mutual.props);
    assert.match(mutual.out.texts[0].text, /VIVA OS NOIVOS/);
    assert.strictEqual(getMarriage(group, caio).partner, ana);

    const bot = fakeProps({ remoteJid: group, userLid: bia, webMessage: mention("999@lid") });
    await casar.handle(bot.props);
    assert.match(bot.out.replies[0], /servidor/);

    await assert.rejects(casar.handle(fakeProps({ remoteJid: group, userLid: bia, webMessage: mention(bia) }).props), WarningError);
  });

  it("guarda os dois lados e lista cada casal uma vez", () => {
    assert.strictEqual(saveMarriage(group, ana, bia, 1000), true);
    assert.strictEqual(saveMarriage(group, bia, caio, 2000), false);
    assert.strictEqual(saveMarriage(group, caio, caio, 2000), false);

    const couples = listCouples({ [ana]: { partner: bia, since: 1 }, [bia]: { partner: ana, since: 1 } });
    assert.deepStrictEqual(couples, [{ a: ana, b: bia, since: 1 }]);

    const day = 24 * 60 * 60 * 1000;
    assert.strictEqual(marriageAge(0, 1000), "desde hoje");
    assert.strictEqual(marriageAge(0, day), "há 1 dia");
    assert.strictEqual(marriageAge(0, 12 * day + 5), "há 12 dias");
  });
});

describe("charada", () => {
  it("todas têm pergunta e resposta, e a resposta principal é aceita", () => {
    assert.ok(CHARADAS.length >= 40);
    for (const [question, ...answers] of CHARADAS) {
      assert.ok(question.length > 5, question);
      assert.ok(answers.length, question);
      assert.ok(matchesRiddle(answers[0], answers), question);
    }
  });

  it("aceita jeitos diferentes de responder", () => {
    assert.ok(matchesRiddle("É o pente!", ["pente"]));
    assert.ok(matchesRiddle("acho que é o pente", ["pente"]));
    assert.ok(matchesRiddle("guarda-chuva", ["guarda chuva"]));
    assert.ok(matchesRiddle("pentes", ["pente"]));
    assert.ok(matchesRiddle("eco", ["eco"]));
    assert.ok(!matchesRiddle("garfo", ["pente"]));
    assert.ok(!matchesRiddle("", ["pente"]));
  });

  it("não repete as últimas charadas do grupo", () => {
    const seen = new Set();
    for (let i = 0; i < 15; i++) seen.add(pickRiddle("charada-repete@g.us").question);
    assert.strictEqual(seen.size, 15);
  });

  it("jogo completo: erro, dica, acerto e moedas", async () => {
    const group = "charada-teste@g.us";
    const start = fakeProps({ remoteJid: group });
    await charada.handle(start.props);
    assert.match(start.out.replies[0], /CHARADA/);

    const game = getGame(group, "charada");
    game.answers = ["pente", "serrote"];
    game.answer = normalizeWord("pente");

    const wrong = fakeProps({ remoteJid: group, fullArgs: "garfo" });
    await charada.handle(wrong.props);
    assert.deepStrictEqual(wrong.out.reacts, ["❌"]);

    const hint = fakeProps({ remoteJid: group, fullArgs: "dica" });
    await charada.handle(hint.props);
    assert.match(hint.out.replies[0], /P _ _ _ _/);

    const before = getBalance(group, "111@lid");
    const right = fakeProps({ remoteJid: group, fullArgs: "é o serrote" });
    await charada.handle(right.props);
    assert.match(right.out.texts[0].text, /acertou/);
    assert.strictEqual(getBalance(group, "111@lid"), before + 40);
    assert.strictEqual(getGame(group, "charada"), null);
  });

  it("pular revela a resposta", async () => {
    const group = "charada-pular@g.us";
    await charada.handle(fakeProps({ remoteJid: group }).props);
    const game = getGame(group, "charada");
    const skip = fakeProps({ remoteJid: group, fullArgs: "pular" });
    await charada.handle(skip.props);
    assert.match(skip.out.replies[0], new RegExp(game.answers[0].toUpperCase()));
    assert.strictEqual(getGame(group, "charada"), null);
  });
});
