/**
 * /baixar, /baixar-audio e download automático (yt-dlp falso, sem internet).
 */
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import * as database from "../utils/database.js";
import { useGroupRestrictionsCleanup } from "./helpers/groupRestrictions.js";

const fakeDir = fs.mkdtempSync(path.join(os.tmpdir(), "fake-ytdlp-auto-"));
const fakeYtDlp = path.join(fakeDir, "yt-dlp");
fs.writeFileSync(
  fakeYtDlp,
  `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
if (args.includes("--skip-download")) {
  const target = args.at(-1);
  // Simula um encurtador que leva a um site adulto.
  console.log(target.includes("bit.ly") ? "https://www.xvideos.com/video1\\nXVideos" : target + "\\ngeneric");
  process.exit(0);
}
const template = args[args.indexOf("-o") + 1];
const file = template.replace("%(ext)s", args.includes("-x") ? "mp3" : "mp4");
fs.writeFileSync(file, "fake");
console.log(JSON.stringify({ title: "Vídeo legal", uploader: "Fulano" }));
console.log(file);
`,
  { mode: 0o755 },
);
process.env.YT_DLP_PATH = fakeYtDlp;

const { handleAutoDownload } = await import("../utils/autoDownload.js");
const { default: baixar } = await import("../commands/member/downloads/baixar.js");
const { default: baixarAudio } = await import("../commands/member/downloads/baixar-audio.js");
const { resetCommandCooldowns } = await import("../utils/cooldown.js");

const remoteJid = "autodl-teste@g.us";
const created = [];

after(() => {
  for (const file of created) fs.rmSync(file, { force: true });
  fs.rmSync(fakeDir, { recursive: true, force: true });
});

function props(extra) {
  const calls = { videos: [], audios: [], reacts: [] };
  return {
    calls,
    remoteJid,
    fullArgs: "",
    replyText: "",
    sendReact: async (e) => calls.reacts.push(e),
    sendWaitReact: async () => {},
    sendSuccessReact: async () => {},
    sendVideoFromURL: async (file, caption) => {
      created.push(file);
      calls.videos.push({ file, caption, exists: fs.existsSync(file) });
    },
    sendAudioFromURL: async (file) => {
      created.push(file);
      calls.audios.push(file);
    },
    ...extra,
  };
}

describe("/baixar e /baixar-audio", () => {
  it("baixa vídeo de um link qualquer", async () => {
    const p = props({ fullArgs: "https://www.kwai.com/@x/video/1" });
    await baixar.handle(p);
    assert.strictEqual(p.calls.videos.length, 1);
    assert.ok(p.calls.videos[0].exists);
    assert.match(p.calls.videos[0].caption, /Vídeo legal/);
  });

  it("pega o link da mensagem respondida e baixa o áudio", async () => {
    const p = props({ replyText: "olha isso https://soundcloud.com/a/b" });
    await baixarAudio.handle(p);
    assert.match(p.calls.audios[0], /\.mp3$/);
  });

  it("recusa encurtador que leva a site adulto", async () => {
    await assert.rejects(baixar.handle(props({ fullArgs: "https://bit.ly/abc" })), /não é suportado/);
  });

  it("aceita link de site desconhecido que não é adulto", async () => {
    const p = props({ fullArgs: "https://www.site-de-videos.com/v/1" });
    await baixar.handle(p);
    assert.strictEqual(p.calls.videos.length, 1);
  });

  it("recusa sites adultos", async () => {
    await assert.rejects(baixar.handle(props({ fullArgs: "https://www.xvideos.com/video1" })), /não é suportado/);
  });
});

describe("download automático", () => {
  it("desligado: ignora links", async () => {
    resetCommandCooldowns();
    const p = props({ fullMessage: "https://vm.tiktok.com/abc/" });
    assert.strictEqual(await handleAutoDownload(p), false);
    assert.strictEqual(p.calls.videos.length, 0);
  });

  describe("ligado", () => {
    useGroupRestrictionsCleanup(() => {
      database.updateIsActiveGroupRestriction(remoteJid, "auto-download", true);
    });

    it("baixa links do TikTok e respeita o intervalo do grupo", async () => {
      resetCommandCooldowns();
      const p = props({ fullMessage: "kkkk https://vm.tiktok.com/abc/" });
      assert.strictEqual(await handleAutoDownload(p), true);
      assert.strictEqual(p.calls.videos.length, 1);
      assert.deepStrictEqual(p.calls.reacts, ["⏳", "✅"]);

      const again = props({ fullMessage: "https://instagram.com/reel/x" });
      assert.strictEqual(await handleAutoDownload(again), false);
    });

    it("ignora vídeos longos do YouTube e mensagens sem link", async () => {
      resetCommandCooldowns();
      assert.strictEqual(await handleAutoDownload(props({ fullMessage: "https://www.youtube.com/watch?v=1" })), false);
      assert.strictEqual(await handleAutoDownload(props({ fullMessage: "bom dia" })), false);
    });
  });
});
