import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PREFIX, TEMP_DIR } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";
import { getRandomName, removeFileIfExists } from "../../../utils/index.js";

const NAMED = {
  vermelho: "#E53935", verde: "#43A047", azul: "#1E88E5", amarelo: "#FDD835", laranja: "#FB8C00",
  roxo: "#8E24AA", rosa: "#EC407A", preto: "#000000", branco: "#FFFFFF", cinza: "#9E9E9E",
  marrom: "#6D4C41", ciano: "#00ACC1", dourado: "#FFC107", vinho: "#7B1F2B", lilas: "#B39DDB",
};

/** Aceita #ff0000, ff0000, #f00, "255 0 0", rgb(255,0,0) ou nome. Retorna [r, g, b] ou null. */
export function parseColor(input) {
  const text = String(input || "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const named = NAMED[text];
  const hex = (named || text).toLowerCase().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/)?.[1];

  if (hex) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
    return [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16));
  }

  const rgb = text.match(/\d+/g)?.map(Number);
  if (rgb?.length === 3 && rgb.every((v) => v >= 0 && v <= 255)) return rgb;

  return null;
}

export function toHex([r, g, b]) {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

export function toHsl([r, g, b]) {
  const [rn, gn, bn] = [r, g, b].map((v) => v / 255);
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === rn ? (gn - bn) / d + (gn < bn ? 6 : 0) : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
    h *= 60;
  }

  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
}

export default {
  name: "cor",
  description: "Mostra uma cor (hex, RGB ou nome) com amostra e os códigos para copiar.",
  commands: ["cor", "color", "hex", "rgb"],
  usage: `${PREFIX}cor #ff5733  |  ${PREFIX}cor 255 87 51  |  ${PREFIX}cor roxo`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, sendImageFromFile }) => {
    const rgb = parseColor(fullArgs);

    if (!rgb) {
      throw new InvalidParameterError(`Envie uma cor! Exemplos: ${PREFIX}cor #ff5733, ${PREFIX}cor 255 87 51 ou ${PREFIX}cor roxo`);
    }

    const hex = toHex(rgb);
    const [h, s, l] = toHsl(rgb);
    const imagePath = path.resolve(TEMP_DIR, getRandomName("png"));

    try {
      await new Promise((resolve, reject) =>
        execFile(
          "ffmpeg",
          ["-y", "-loglevel", "error", "-f", "lavfi", "-i", `color=c=0x${hex.slice(1)}:s=512x512`, "-frames:v", "1", imagePath],
          (error) => (error ? reject(error) : resolve()),
        ),
      );

      await sendImageFromFile(imagePath, `🎨 *Cor*\n\nHEX: ${hex}\nRGB: rgb(${rgb.join(", ")})\nHSL: hsl(${h}, ${s}%, ${l}%)`);
    } finally {
      if (fs.existsSync(imagePath)) removeFileIfExists(imagePath);
    }
  },
};
