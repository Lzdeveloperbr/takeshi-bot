/**
 * Figurinhas de texto feitas no aparelho (ttp, attp, brat, bratvid).
 */
import assert from "node:assert";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { describe, it } from "node:test";
import { WarningError } from "../errors/index.js";
import {
  cleanStickerText,
  createTextSticker,
  findStickerFont,
  layoutText,
  wrapText,
} from "../services/textSticker.js";

function hasFfmpegWithText() {
  try {
    return execFileSync("ffmpeg", ["-hide_banner", "-filters"], { encoding: "utf8" }).includes("drawtext");
  } catch {
    return false;
  }
}

const canRender = hasFfmpegWithText() && Boolean(findStickerFont());

describe("figurinha de texto", () => {
  it("tira emojis e espaços sobrando", () => {
    assert.strictEqual(cleanStickerText("  Bom   dia 🔥🔥 grupo ☠️ "), "Bom dia grupo");
    assert.strictEqual(cleanStickerText("🇧🇷👍🏽"), "");
    assert.strictEqual(cleanStickerText("a".repeat(500)).length, 120);
  });

  it("quebra as linhas sem cortar palavras normais", () => {
    assert.deepStrictEqual(wrapText("nem judas mentiu tanto assim", 11), ["nem judas", "mentiu", "tanto assim"]);
    assert.deepStrictEqual(wrapText("abcdefghij", 4), ["abcd", "efgh", "ij"]);

    const { lines, fontSize } = layoutText("Scarlett Bot é a melhor!");
    assert.ok(lines.includes("Scarlett") || lines.some((line) => line.includes("Scarlett")), "não pode quebrar Scarlett");
    assert.ok(fontSize >= 40 && fontSize <= 170);
  });

  it("texto só com emoji vira aviso", async () => {
    await assert.rejects(createTextSticker("🔥🔥", "ttp"), WarningError);
  });

  for (const style of ["ttp", "attp", "brat", "bratvid"]) {
    it(`gera a figurinha ${style} (webp 512x512)`, { skip: !canRender && "sem ffmpeg com drawtext ou sem fonte" }, async () => {
      const file = await createTextSticker("Bom dia grupo lindo", style);
      try {
        const data = fs.readFileSync(file);
        assert.strictEqual(data.subarray(0, 4).toString(), "RIFF");
        assert.strictEqual(data.subarray(8, 12).toString(), "WEBP");
        assert.ok(data.length < 500_000, `${style} com ${data.length} bytes`);
        assert.strictEqual(data.includes(Buffer.from("ANIM")), style === "attp" || style === "bratvid");
      } finally {
        fs.rmSync(file, { force: true });
      }
    });
  }
});
