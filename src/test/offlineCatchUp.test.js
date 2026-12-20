/**
 * Entrega das mensagens acumuladas (de quando o bot estava desligado).
 *
 * O WhatsApp entrega tudo o que acumulou ANTES das mensagens novas, um lote
 * por pedido. O bot mostra o andamento e, se a entrega parar no meio, pede o
 * próximo lote.
 */
import assert from "node:assert";
import { EventEmitter } from "node:events";
import { beforeEach, describe, it } from "node:test";
import { attachReceptionGuards } from "../connection.js";
import { isClockReliable, resetMessageTiming } from "../utils/messageTiming.js";
import { createOfflineCatchUp, isOfflineStanza, readOfflineCount } from "../utils/offlineCatchUp.js";
import { createReceptionWatchdog } from "../utils/receptionWatchdog.js";

const preview = (count) => ({
  tag: "ib",
  attrs: {},
  content: [{ tag: "offline_preview", attrs: { count: String(count), message: String(count) } }],
});
const done = (count) => ({ tag: "ib", attrs: {}, content: [{ tag: "offline", attrs: { count: String(count) } }] });
const offlineFrame = () => ({ tag: "message", attrs: { from: "5511999999999@s.whatsapp.net", offline: "0" } });
const liveFrame = () => ({ tag: "message", attrs: { from: "5511999999999@s.whatsapp.net" } });

function setup() {
  const state = { now: 0, logs: [], requests: 0 };
  state.catchUp = createOfflineCatchUp({
    requestBatch: () => {
      state.requests++;
    },
    log: (message) => state.logs.push(message),
    now: () => state.now,
  });

  /** Passa o tempo de 1 em 1s, com (ou sem) mensagens acumuladas chegando. */
  state.advance = (ms, { framesPerSecond = 0 } = {}) => {
    for (let elapsed = 0; elapsed < ms; elapsed += 1_000) {
      state.now += 1_000;
      for (let i = 0; i < framesPerSecond; i++) state.catchUp.onFrame(offlineFrame());
      state.catchUp.tick();
    }
  };

  return state;
}

describe("mensagens acumuladas", () => {
  it("acúmulo grande: avisa no começo, mostra o andamento e avisa quando acabar", () => {
    const state = setup();

    state.catchUp.onPreview(preview(1500));
    assert.match(state.logs[0], /vai entregar 1\.500 mensagens/);

    state.advance(16_000, { framesPerSecond: 50 });
    assert.ok(
      state.logs.some((line) => /Recebendo as mensagens acumuladas: 750 de ~1\.500/.test(line)),
      state.logs.join("\n"),
    );
    assert.strictEqual(state.requests, 0, "as mensagens estavam chegando: não precisava pedir");

    state.catchUp.onDone(done(1500));
    assert.match(state.logs.at(-1), /Mensagens acumuladas recebidas \(1\.500 em 16s\)\. Agora respondo na hora!/);
    assert.strictEqual(state.catchUp.isActive(), false);
  });

  it("acúmulo pequeno e rápido: não mostra nada", () => {
    const state = setup();

    state.catchUp.onPreview(preview(20));
    for (let i = 0; i < 20; i++) state.catchUp.onFrame(offlineFrame());
    state.now += 800;
    state.catchUp.onDone(done(20));

    assert.deepStrictEqual(state.logs, []);
  });

  it("se a entrega parar no meio, pede o próximo lote", () => {
    const state = setup();

    state.catchUp.onPreview(preview(250));
    state.advance(2_000, { framesPerSecond: 50 });
    state.advance(4_000);
    assert.strictEqual(state.requests, 0, "4s parado ainda não é travamento");

    state.advance(1_000);
    assert.strictEqual(state.requests, 1);

    // Voltou a chegar: não pede de novo.
    state.advance(3_000, { framesPerSecond: 50 });
    assert.strictEqual(state.requests, 1);
  });

  it("desiste depois de 1 min sem nada chegando (não fica pedindo para sempre)", () => {
    const state = setup();

    state.catchUp.onPreview(preview(250));
    state.advance(5 * 60_000);

    assert.strictEqual(state.requests, 12);
    assert.strictEqual(state.catchUp.isActive(), false);
  });

  it("conta só as mensagens acumuladas (não as ao vivo nem dados soltos)", () => {
    assert.strictEqual(isOfflineStanza(offlineFrame()), true);
    assert.strictEqual(isOfflineStanza(liveFrame()), false);
    assert.strictEqual(isOfflineStanza(new Uint8Array([1, 2])), false);
    assert.strictEqual(isOfflineStanza(undefined), false);

    assert.strictEqual(readOfflineCount(preview(42), "offline_preview"), 42);
    assert.strictEqual(readOfflineCount(done(7), "offline"), 7);
    assert.strictEqual(readOfflineCount({ tag: "ib", attrs: {} }, "offline"), 0);
  });
});

describe("acompanhamento no socket", () => {
  beforeEach(() => resetMessageTiming());

  function fakeSocket() {
    const ws = new EventEmitter();
    const ev = new EventEmitter();
    const sent = [];

    return {
      ws,
      ev,
      sent,
      sendNode: async (node) => {
        sent.push(node);
      },
      sendMessageAck: async () => {},
      end: () => {},
    };
  }

  async function captureLogs(fn) {
    const lines = [];
    const original = console.log;
    console.log = (...args) => lines.push(args.join(" "));
    try {
      await fn();
    } finally {
      console.log = original;
    }
    return lines.join("\n");
  }

  it("aprende a hora do WhatsApp ao conectar", () => {
    const socket = fakeSocket();
    attachReceptionGuards(socket, createReceptionWatchdog());

    assert.strictEqual(isClockReliable(), false);
    socket.ws.emit("CB:success", { tag: "success", attrs: { t: String(Math.floor(Date.now() / 1000)) } });
    assert.strictEqual(isClockReliable(), true);

    socket.ev.emit("connection.update", { connection: "close" });
  });

  it("mostra no Termux a entrega de um acúmulo grande", async () => {
    const socket = fakeSocket();
    attachReceptionGuards(socket, createReceptionWatchdog());

    const logs = await captureLogs(() => {
      socket.ws.emit("CB:ib,,offline_preview", preview(1000));
      for (let i = 0; i < 1000; i++) socket.ws.emit("frame", offlineFrame());
      socket.ws.emit("CB:ib,,offline", done(1000));
    });

    assert.match(logs, /vai entregar 1\.000 mensagens/);
    assert.match(logs, /Mensagens acumuladas recebidas \(1\.000 em \d+s\)/);
    assert.strictEqual(socket.sent.length, 0, "não pediu lote à toa");

    socket.ev.emit("connection.update", { connection: "close" });
  });
});
