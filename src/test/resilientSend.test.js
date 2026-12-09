/**
 * O bot responde mesmo quando partes do envio falham.
 */
import assert from "node:assert";
import { describe, it } from "node:test";
import { attachResilientSend } from "../connection.js";
import { onMessagesUpsert } from "../middlewares/onMesssagesUpsert.js";
import { resetCommandCooldowns } from "../utils/cooldown.js";
import { markConnectionOpen, resetMessageTiming } from "../utils/messageTiming.js";

const OWN_PN = "5511999999999@s.whatsapp.net";
const OWN_LID = "123456789012345@lid";

function makeSocket({ failPresence = false, failQuoted = false, failOwnLid = false } = {}) {
  const sent = [];
  const socket = {
    user: { id: "5511999999999:12@s.whatsapp.net", lid: "123456789012345:12@lid" },
    groupMetadata: async (jid) => ({ id: jid, owner: "1@lid", participants: [] }),
    sendPresenceUpdate: async () => {
      if (failPresence) throw new Error("presence falhou");
    },
    sendMessage: async (jid, content, options = {}) => {
      if (failQuoted && options.quoted) throw new Error("citação inválida");
      if (failOwnLid && jid === OWN_LID && !content.react) throw new Error("não aceito no LID");
      sent.push({ jid, text: content.text || "", react: !!content.react });
      return { key: { id: "x" } };
    },
  };
  attachResilientSend(socket);
  return { socket, sent };
}

async function ping(socket, remoteJid, fromMe = false) {
  resetCommandCooldowns();
  resetMessageTiming();
  markConnectionOpen();
  await onMessagesUpsert({
    socket,
    type: "notify",
    startProcess: Date.now(),
    messages: [
      {
        key: { remoteJid, fromMe, id: `P${Math.random()}`, participant: remoteJid.endsWith("@g.us") ? "777@lid" : undefined },
        messageTimestamp: Math.floor(Date.now() / 1000),
        message: { conversation: "/ping" },
      },
    ],
  });
}

const answered = (sent) => sent.some((m) => m.text.includes("Pong"));

describe("envio resistente", () => {
  it("responde mesmo se o 'digitando...' falhar", async () => {
    const { socket, sent } = makeSocket({ failPresence: true });
    await ping(socket, "grupo-presenca@g.us");
    assert.ok(answered(sent));
  });

  it("responde sem citar se a citação derrubar o envio", async () => {
    const { socket, sent } = makeSocket({ failQuoted: true });
    await ping(socket, "grupo-citacao@g.us");
    assert.ok(answered(sent));
  });

  it("no chat consigo mesmo, cai para o número se o LID falhar", async () => {
    const { socket, sent } = makeSocket({ failOwnLid: true, failPresence: true });
    await ping(socket, OWN_LID, true);
    assert.ok(sent.some((m) => m.jid === OWN_PN && m.text.includes("Pong")));
  });

  it("mostra o erro quando nada funciona", async () => {
    const socket = {
      user: {},
      sendMessage: async () => {
        throw new Error("sem conexão");
      },
    };
    attachResilientSend(socket);
    await assert.rejects(socket.sendMessage("x@g.us", { text: "oi" }, { quoted: {} }), /sem conexão/);
  });
});
