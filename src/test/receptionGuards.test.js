/**
 * Recepção de mensagens: o bot não pode ficar "surdo".
 *
 * - O WhatsApp manda os status dos contatos como <status>. Sem confirmar
 *   (ack), o servidor para de entregar todas as mensagens.
 * - O vigia reconecta quando as mensagens chegam do WhatsApp, mas não viram
 *   evento para o bot.
 * - O patch da Baileys aplica essas correções sem quebrar o npm install.
 */
import assert from "node:assert";
import { execFileSync } from "node:child_process";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { attachReceptionGuards } from "../connection.js";
import { createReceptionWatchdog } from "../utils/receptionWatchdog.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

function fakeSocket({ withStatusHandler = false } = {}) {
  const ws = new EventEmitter();
  const ev = new EventEmitter();
  const acks = [];
  const ends = [];

  if (withStatusHandler) {
    ws.on("CB:status", () => {});
  }

  return {
    ws,
    ev,
    acks,
    ends,
    sendMessageAck: async (node) => {
      acks.push(node);
    },
    end: (error) => {
      ends.push(error);
    },
  };
}

const messageNode = (attrs = {}) => ({
  tag: "message",
  attrs: { from: "5511999999999@s.whatsapp.net", id: "ABC", ...attrs },
});

describe("vigia da recepção", () => {
  it("só pede para reconectar com várias mensagens paradas por um tempo", () => {
    let now = 1_000_000;
    const watchdog = createReceptionWatchdog({ now: () => now });

    watchdog.onIncoming();
    watchdog.onIncoming();
    now += 10 * 60_000;
    assert.strictEqual(watchdog.shouldRecover(), false, "2 mensagens não bastam");

    watchdog.onIncoming();
    assert.strictEqual(watchdog.shouldRecover(), true);
    assert.strictEqual(watchdog.stats().pending, 0, "zera a contagem depois de avisar");
  });

  it("não reconecta se as mensagens estão sendo entregues", () => {
    let now = 0;
    const watchdog = createReceptionWatchdog({ now: () => now });

    for (let i = 0; i < 10; i++) {
      watchdog.onIncoming();
      now += 60_000;
      watchdog.onDelivered();
    }

    assert.strictEqual(watchdog.shouldRecover(), false);
  });

  it("espera pelo menos 2 minutos e respeita o intervalo entre reconexões", () => {
    let now = 0;
    const watchdog = createReceptionWatchdog({ now: () => now });

    for (let i = 0; i < 5; i++) watchdog.onIncoming();
    now += 60_000;
    assert.strictEqual(watchdog.shouldRecover(), false, "1 minuto ainda não é travamento");

    now += 61_000;
    assert.strictEqual(watchdog.shouldRecover(), true);

    for (let i = 0; i < 5; i++) watchdog.onIncoming();
    now += 3 * 60_000;
    assert.strictEqual(watchdog.shouldRecover(), false, "não reconecta de novo logo em seguida");

    now += 10 * 60_000;
    assert.strictEqual(watchdog.shouldRecover(), true);
  });
});

describe("proteções da recepção no socket", () => {
  it("confirma os <status> quando a biblioteca não confirma", async () => {
    const socket = fakeSocket();
    attachReceptionGuards(socket, createReceptionWatchdog());

    const node = { tag: "status", attrs: { from: "status@broadcast", id: "S1" } };
    socket.ws.emit("CB:status", node);
    await new Promise((resolve) => setImmediate(resolve));

    assert.deepStrictEqual(socket.acks, [node]);
  });

  it("não confirma duas vezes quando a biblioteca já trata os <status>", async () => {
    const socket = fakeSocket({ withStatusHandler: true });
    attachReceptionGuards(socket, createReceptionWatchdog());

    socket.ws.emit("CB:status", { tag: "status", attrs: { from: "status@broadcast" } });
    await new Promise((resolve) => setImmediate(resolve));

    assert.strictEqual(socket.acks.length, 0);
  });

  it("conta só mensagens ao vivo de pessoas e grupos e zera ao entregar", () => {
    const socket = fakeSocket();
    const watchdog = createReceptionWatchdog();
    attachReceptionGuards(socket, watchdog);

    socket.ws.emit("CB:message", messageNode());
    socket.ws.emit("CB:message", messageNode({ from: "120363000000000000@g.us", participant: "5511888888888@s.whatsapp.net" }));
    socket.ws.emit("CB:message", messageNode({ offline: "1" }));
    socket.ws.emit("CB:message", messageNode({ from: "status@broadcast" }));
    socket.ws.emit("CB:message", messageNode({ from: "120363111111111111@newsletter" }));
    assert.strictEqual(watchdog.stats().pending, 2);

    socket.ev.emit("messages.upsert", { messages: [], type: "notify" });
    assert.strictEqual(watchdog.stats().pending, 0);

    socket.ev.emit("connection.update", { connection: "close" });
  });

  it("ignora sockets sem a conexão interna (não quebra o bot)", () => {
    assert.doesNotThrow(() => attachReceptionGuards({ ev: new EventEmitter() }, createReceptionWatchdog()));
  });
});

// Trecho original da Baileys 7.0.x: pede só UM lote das mensagens acumuladas.
const ORIGINAL_OFFLINE_PREVIEW = `    ws.on('CB:ib,,offline_preview', async (node) => {
        logger.info('offline preview received', JSON.stringify(node));
        await sendNode({
            tag: 'ib',
            attrs: {},
            content: [{ tag: 'offline_batch', attrs: { count: '100' } }]
        });
    });`;

/** O trecho que o patch coloca no socket.js (para rodar num teste). */
function patchedOfflineBlock(contents) {
  const start = contents.indexOf("    // Alterado (Scarlett Bot): o servidor entrega as mensagens acumuladas");
  const endMarker = "        await requestOfflineBatch();\n    });";
  const end = contents.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, "trecho do patch das mensagens acumuladas não encontrado");
  return contents.slice(start, end + endMarker.length);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe("patch da Baileys (recepção)", () => {
  const recvFile = path.join(root, "node_modules", "baileys", "lib", "Socket", "messages-recv.js");
  const socketFile = path.join(root, "node_modules", "baileys", "lib", "Socket", "socket.js");

  function runOfflineBlock(sendNode) {
    const ws = new EventEmitter();
    ws.isOpen = true;
    const logger = { info() {}, warn() {}, debug() {} };
    // eslint-disable-next-line no-new-func
    new Function("ws", "sendNode", "logger", patchedOfflineBlock(fs.readFileSync(socketFile, "utf8")))(ws, sendNode, logger);
    return ws;
  }

  const offlineStanza = () => ({ tag: "message", attrs: { from: "5511999999999@s.whatsapp.net", offline: "0" } });

  it("a Baileys instalada pede TODOS os lotes de mensagens acumuladas", async () => {
    const sent = [];
    const ws = runOfflineBlock(async (node) => {
      sent.push(node);
    });

    ws.emit("CB:ib,,offline_preview", { tag: "ib", attrs: {}, content: [] });
    assert.strictEqual(sent.length, 1, "não pediu o 1º lote");
    assert.deepStrictEqual(sent[0].content[0], { tag: "offline_batch", attrs: { count: "100" } });

    // Chegou um lote: quando para de chegar, pede o próximo.
    for (let i = 0; i < 3; i++) ws.emit("frame", offlineStanza());
    await sleep(200);
    assert.strictEqual(sent.length, 2, "não pediu o próximo lote");

    // Mensagens ao vivo não geram pedido.
    ws.emit("frame", { tag: "message", attrs: { from: "5511999999999@s.whatsapp.net" } });
    await sleep(200);
    assert.strictEqual(sent.length, 2);

    // Acabaram as acumuladas: não pede mais.
    ws.emit("CB:ib,,offline", { tag: "ib", attrs: {}, content: [{ tag: "offline", attrs: { count: "3" } }] });
    ws.emit("frame", offlineStanza());
    await sleep(200);
    assert.strictEqual(sent.length, 2);
  });

  it("se o pedido de um lote falhar, tenta de novo", async () => {
    let calls = 0;
    const ws = runOfflineBlock(async () => {
      calls++;
      if (calls === 1) throw new Error("falhou");
    });

    ws.emit("CB:ib,,offline_preview", { tag: "ib", attrs: {}, content: [] });
    await sleep(1_200);
    assert.strictEqual(calls, 2);

    ws.emit("close");
  });

  it("recoloca o pedido de todos os lotes numa Baileys antiga e é idempotente", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "patch-baileys-"));

    try {
      const baileysCopy = path.join(tmp, "node_modules", "baileys");
      fs.mkdirSync(path.join(tmp, "scripts"), { recursive: true });
      fs.cpSync(path.join(root, "scripts", "patch-baileys.mjs"), path.join(tmp, "scripts", "patch-baileys.mjs"));
      fs.cpSync(path.join(root, "node_modules", "baileys", "lib"), path.join(baileysCopy, "lib"), { recursive: true });

      // Simula a Baileys sem o patch (pede um lote só).
      const copySocket = path.join(baileysCopy, "lib", "Socket", "socket.js");
      const patched = fs.readFileSync(copySocket, "utf8");
      const unpatched = patched.replace(patchedOfflineBlock(patched), ORIGINAL_OFFLINE_PREVIEW);
      assert.ok(!unpatched.includes("requestOfflineBatch"), "a simulação deveria remover o patch");
      fs.writeFileSync(copySocket, unpatched);

      execFileSync(process.execPath, [path.join(tmp, "scripts", "patch-baileys.mjs")], { stdio: "pipe" });
      const once = fs.readFileSync(copySocket, "utf8");
      assert.strictEqual(once.match(/const requestOfflineBatch = async/g)?.length, 1);
      assert.ok(!once.includes(ORIGINAL_OFFLINE_PREVIEW), "o trecho antigo continua lá");

      execFileSync(process.execPath, [path.join(tmp, "scripts", "patch-baileys.mjs")], { stdio: "pipe" });
      assert.strictEqual(fs.readFileSync(copySocket, "utf8"), once, "rodar de novo não pode mudar nada");

      execFileSync(process.execPath, ["--check", copySocket], { stdio: "pipe" });
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("a Baileys instalada confirma os <status> e sincroniza em segundo plano", () => {
    const contents = fs.readFileSync(recvFile, "utf8");
    assert.ok(contents.includes("ws.on('CB:status'"), "sem o tratamento de <status>");
    assert.ok(contents.includes("failed to resync app state in background"), "patch da sincronização não aplicado");
    assert.ok(!contents.includes("await resyncAppState([name], false);"), "ainda espera a sincronização");
  });

  it("recoloca a correção dos <status> numa Baileys antiga e é idempotente", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "patch-baileys-"));

    try {
      const baileysCopy = path.join(tmp, "node_modules", "baileys");
      fs.mkdirSync(path.join(tmp, "scripts"), { recursive: true });
      fs.cpSync(path.join(root, "scripts", "patch-baileys.mjs"), path.join(tmp, "scripts", "patch-baileys.mjs"));
      fs.cpSync(path.join(root, "node_modules", "baileys", "lib"), path.join(baileysCopy, "lib"), { recursive: true });

      // Simula uma Baileys antiga (sem o tratamento de <status>).
      const copyRecv = path.join(baileysCopy, "lib", "Socket", "messages-recv.js");
      const withoutStatus = fs
        .readFileSync(copyRecv, "utf8")
        .replace(/ {4}\/\/ Alterado \(Scarlett Bot\): sem confirmar[^\n]*\n/, "")
        .replace(/ {4}\/\/ WhatsApp delivers contacts' status updates[\s\S]*?\n {4}ws\.on\('CB:status'[\s\S]*?\n {4}\}\);\n/, "");
      assert.ok(!withoutStatus.includes("CB:status"), "a simulação deveria remover o <status>");
      fs.writeFileSync(copyRecv, withoutStatus);

      execFileSync(process.execPath, [path.join(tmp, "scripts", "patch-baileys.mjs")], { stdio: "pipe" });
      const once = fs.readFileSync(copyRecv, "utf8");
      assert.strictEqual(once.match(/ws\.on\('CB:status'/g)?.length, 1);

      execFileSync(process.execPath, [path.join(tmp, "scripts", "patch-baileys.mjs")], { stdio: "pipe" });
      assert.strictEqual(fs.readFileSync(copyRecv, "utf8"), once, "rodar de novo não pode mudar nada");

      execFileSync(process.execPath, ["--check", copyRecv], { stdio: "pipe" });
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
