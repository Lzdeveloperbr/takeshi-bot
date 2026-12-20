/**
 * Moderação sem erro repetido nem consultas à toa:
 * - grupo sem proteção ligada não consulta o WhatsApp;
 * - sem admin, o bot avisa uma vez em vez de tentar apagar e dar erro;
 * - grupo sem acesso ("forbidden") não é consultado de novo a cada mensagem;
 * - depois de muito tempo desligado, não sai apagando mensagens antigas.
 */
import assert from "node:assert";
import { afterEach, beforeEach, describe, it } from "node:test";
import { getGroupMetadataSmart, invalidateGroupMetadata } from "../connection.js";
import {
  botIsGroupAdmin,
  messageHandler,
  resetModerationWarnings,
} from "../middlewares/messageHandler.js";
import { onMessagesUpsert } from "../middlewares/onMesssagesUpsert.js";
import * as database from "../utils/database.js";
import { resetMessageTiming } from "../utils/messageTiming.js";
import { useGroupRestrictionsCleanup } from "./helpers/groupRestrictions.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const BOT = { id: "5511999999999:7@s.whatsapp.net", lid: "777777:7@lid" };
const MEMBER = "555@lid";

function sticker(remoteJid, id, timestampSeconds = Math.floor(Date.now() / 1000)) {
  return {
    key: { remoteJid, fromMe: false, id, participant: MEMBER },
    messageTimestamp: timestampSeconds,
    message: { stickerMessage: { url: "x" } },
  };
}

function makeSocket({ botAdmin = true, metadataError = null } = {}) {
  const calls = { metadata: 0, sent: [] };

  return {
    calls,
    user: BOT,
    groupMetadata: async (jid) => {
      calls.metadata++;
      if (metadataError) throw metadataError;
      return {
        id: jid,
        subject: "Grupo Teste",
        owner: "dono@lid",
        participants: [
          { id: "777777@lid", admin: botAdmin ? "admin" : null },
          { id: MEMBER, admin: null },
        ],
      };
    },
    sendMessage: async (jid, content) => {
      calls.sent.push([jid, content]);
      return { key: { id: "x" } };
    },
    groupParticipantsUpdate: async () => {},
    sendPresenceUpdate: async () => {},
  };
}

function captureLogs() {
  const lines = [];
  const original = console.log;
  console.log = (...args) => lines.push(args.join(" "));
  return {
    lines,
    restore: () => {
      console.log = original;
    },
  };
}

describe("moderação: grupo sem proteção", () => {
  it("não consulta os dados do grupo", async () => {
    const socket = makeSocket();
    const punished = await messageHandler(socket, sticker("sem-protecao@g.us", "A1"));

    assert.strictEqual(punished, false);
    assert.strictEqual(socket.calls.metadata, 0);
    assert.strictEqual(socket.calls.sent.length, 0);
  });
});

describe("moderação: bot sem admin", () => {
  const remoteJid = "sem-admin@g.us";

  useGroupRestrictionsCleanup(() => {
    database.updateIsActiveGroupRestriction(remoteJid, "anti-sticker", true);
  });

  beforeEach(() => resetModerationWarnings());

  it("não tenta apagar e avisa uma vez só", async () => {
    const socket = makeSocket({ botAdmin: false });
    const logs = captureLogs();

    try {
      for (let i = 0; i < 5; i++) {
        assert.strictEqual(await messageHandler(socket, sticker(remoteJid, `B${i}`)), false);
      }
    } finally {
      logs.restore();
    }

    assert.strictEqual(socket.calls.sent.length, 0, "não deveria tentar apagar");
    const warnings = logs.lines.filter((line) => line.includes("não sou admin"));
    assert.strictEqual(warnings.length, 1, `avisos: ${warnings.length}`);
    assert.ok(warnings[0].includes("anti-sticker"));
  });

  it("com admin, apaga normalmente", async () => {
    const socket = makeSocket({ botAdmin: true });
    assert.strictEqual(await messageHandler(socket, sticker(remoteJid, "C1")), true);
    assert.ok(socket.calls.sent.some(([, content]) => content.delete?.id === "C1"));
  });
});

describe("moderação: grupo sem acesso (forbidden)", () => {
  const remoteJid = "sem-acesso@g.us";

  useGroupRestrictionsCleanup(() => {
    database.updateIsActiveGroupRestriction(remoteJid, "anti-sticker", true);
  });

  beforeEach(() => resetModerationWarnings());

  it("mostra um aviso só, não um erro por mensagem", async () => {
    const forbidden = Object.assign(new Error("forbidden"), { data: 403 });
    const socket = makeSocket({ metadataError: forbidden });
    const logs = captureLogs();

    try {
      for (let i = 0; i < 6; i++) {
        await messageHandler(socket, sticker(remoteJid, `D${i}`));
      }
    } finally {
      logs.restore();
    }

    assert.strictEqual(logs.lines.filter((line) => line.includes("Não tenho acesso")).length, 1);
    assert.strictEqual(logs.lines.filter((line) => line.includes("forbidden")).length, 0);
  });

  it("não consulta o WhatsApp de novo a cada mensagem", async () => {
    const jid = "removido@g.us";
    let queries = 0;
    const fetch = async () => {
      queries++;
      throw Object.assign(new Error("forbidden"), { data: 403 });
    };

    for (let i = 0; i < 5; i++) {
      await assert.rejects(getGroupMetadataSmart(jid, fetch), /forbidden/);
    }

    assert.strictEqual(queries, 1);

    // O bot foi adicionado de volta (aviso do grupo): consulta de novo.
    invalidateGroupMetadata(jid);
    const metadata = await getGroupMetadataSmart(jid, async () => ({ id: jid, participants: [] }));
    assert.strictEqual(metadata.id, jid);
  });

  it("não usa dados antigos de um grupo em que o bot não está mais", async () => {
    const jid = "saiu@g.us";
    await getGroupMetadataSmart(jid, async () => ({ id: jid, subject: "Antigo", participants: [] }));
    invalidateGroupMetadata(jid);

    await assert.rejects(
      getGroupMetadataSmart(jid, async () => {
        throw Object.assign(new Error("forbidden"), { data: 403 });
      }),
      /forbidden/,
    );
  });
});

describe("bot é admin?", () => {
  const metadata = (admin) => ({
    participants: [{ id: "777777@lid", admin }, { id: MEMBER, admin: null }],
  });

  it("reconhece o bot pelo LID (com ou sem aparelho no número)", () => {
    assert.strictEqual(botIsGroupAdmin(metadata("admin"), { user: BOT }), true);
    assert.strictEqual(botIsGroupAdmin(metadata("superadmin"), { user: BOT }), true);
    assert.strictEqual(botIsGroupAdmin(metadata(null), { user: BOT }), false);
  });

  it("na dúvida (bot não encontrado na lista), não desliga a moderação", () => {
    assert.strictEqual(botIsGroupAdmin(metadata(null), { user: { id: "1@s.whatsapp.net" } }), true);
    assert.strictEqual(botIsGroupAdmin({}, { user: BOT }), true);
  });
});

describe("mensagens atrasadas", () => {
  const remoteJid = "atrasadas@g.us";

  useGroupRestrictionsCleanup(() => {
    database.updateIsActiveGroupRestriction(remoteJid, "anti-sticker", true);
  });

  beforeEach(() => {
    resetMessageTiming();
    resetModerationWarnings();
  });

  afterEach(() => resetMessageTiming());

  it("modera as recentes, mas não as de horas atrás", async () => {
    const socket = makeSocket({ botAdmin: true });
    const now = Math.floor(Date.now() / 1000);

    await onMessagesUpsert({
      socket,
      type: "append",
      startProcess: Date.now(),
      messages: [sticker(remoteJid, "VELHA", now - 3 * 60 * 60), sticker(remoteJid, "RECENTE", now - 8 * 60)],
    });
    await wait(300);

    const deleted = socket.calls.sent.map(([, content]) => content.delete?.id).filter(Boolean);
    assert.deepStrictEqual(deleted, ["RECENTE"]);
  });
});
