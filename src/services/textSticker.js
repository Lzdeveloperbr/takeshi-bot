/**
 * Figurinhas de texto feitas no próprio celular (ffmpeg), sem API paga:
 * - ttp: texto branco com contorno, fundo transparente
 * - attp: o mesmo, piscando nas cores do arco-íris (animada)
 * - brat: texto preto em fundo branco, meio embaçado (estilo "brat")
 * - bratvid: brat animada, aparecendo palavra por palavra
 *
 * Usado quando o token da Spider X API não está configurado (ou ela falha).
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { ASSETS_DIR, TEMP_DIR } from "../config.js";
import { WarningError } from "../errors/index.js";
import { addStickerMetadata } from "./sticker.js";

const run = promisify(execFile);

const SIZE = 512;
const MAX_TEXT_LENGTH = 120;
const MAX_ANIMATED_WORDS = 30;

/** Fontes procuradas, na ordem (a primeira que existir é usada). */
const FONT_CANDIDATES = [
  process.env.BOT_STICKER_FONT,
  path.join(ASSETS_DIR, "fonts", "sticker.ttf"),
  "/system/fonts/Roboto-Black.ttf",
  "/system/fonts/Roboto-Bold.ttf",
  "/system/fonts/Roboto-Regular.ttf",
  "/system/fonts/RobotoStatic-Regular.ttf",
  "/system/fonts/NotoSans-Bold.ttf",
  "/system/fonts/NotoSans-Regular.ttf",
  "/system/fonts/DroidSans-Bold.ttf",
  "/system/fonts/DroidSans.ttf",
  "/data/data/com.termux/files/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
  "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
  "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf",
  "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
  "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf",
  "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
  "C:\\Windows\\Fonts\\arialbd.ttf",
];

export function findStickerFont(candidates = FONT_CANDIDATES) {
  return candidates.find((file) => file && fs.existsSync(file)) || null;
}

/**
 * Tira emojis e caracteres invisíveis (a fonte do sistema não tem emoji
 * colorido: eles virariam quadradinhos) e limita o tamanho.
 */
export function cleanStickerText(text) {
  return [...String(text || "")
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u{FE0F}\u{200D}\u{20E3}]/gu, "")
    .replace(/[\u200B-\u200F\u2060\uFEFF]/g, "")
    .replace(/[^\S\n]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim()]
    .slice(0, MAX_TEXT_LENGTH)
    .join("")
    .trim();
}

/** Quebra o texto em linhas de no máximo maxChars letras (palavras longas são cortadas). */
export function wrapText(text, maxChars) {
  const lines = [];

  for (const paragraph of text.split("\n")) {
    let line = "";

    for (let word of paragraph.split(" ").filter(Boolean)) {
      while ([...word].length > maxChars) {
        if (line) {
          lines.push(line);
          line = "";
        }
        lines.push([...word].slice(0, maxChars).join(""));
        word = [...word].slice(maxChars).join("");
      }

      if (!line) line = word;
      else if ([...`${line} ${word}`].length <= maxChars) line = `${line} ${word}`;
      else {
        lines.push(line);
        line = word;
      }
    }

    if (line) lines.push(line);
  }

  return lines;
}

/**
 * Escolhe a quebra de linhas que deixa a letra maior possível dentro da
 * figurinha. Retorna { lines, fontSize, lineHeight }.
 */
export function layoutText(text, { size = SIZE, margin = 36, charWidth = 0.66, lineSpacing = 1.2, maxFont = 170 } = {}) {
  const available = size - margin * 2;
  const longestWord = Math.max(...text.split(/\s+/).map((word) => [...word].length), 1);
  let best = null;

  // Só quebra uma palavra no meio se ela for enorme (mais de 14 letras).
  for (let maxChars = Math.min(longestWord, 14); maxChars <= 28; maxChars++) {
    const lines = wrapText(text, maxChars);
    const longest = Math.max(...lines.map((line) => [...line].length), 1);
    const fontSize = Math.floor(
      Math.min(available / (longest * charWidth), available / (lines.length * lineSpacing), maxFont),
    );

    if (!best || fontSize > best.fontSize) {
      best = { lines, fontSize, lineHeight: Math.round(fontSize * lineSpacing) };
    }
  }

  return best;
}

/** Caminho para dentro do filtro do ffmpeg (":" e "\" precisam de escape). */
const filterPath = (file) => file.replace(/\\/g, "/").replace(/:/g, "\\\\:").replace(/'/g, "\\\\'");

const tempName = (suffix) =>
  path.join(TEMP_DIR, `textsticker_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${suffix}`);

/** Um drawtext por linha (assim cada linha pode ser centralizada). */
function drawLines({ lines, fontSize, lineHeight }, { font, align, color, border, files }) {
  const top = Math.round((SIZE - lines.length * lineHeight) / 2 + (lineHeight - fontSize) / 2);

  return lines.map((line, i) => {
    const file = tempName(`_${i}.txt`);
    fs.writeFileSync(file, line);
    files.push(file);

    const x = align === "center" ? "(w-text_w)/2" : "36";
    const options = [
      `fontfile=${filterPath(font)}`,
      `textfile=${filterPath(file)}`,
      "expansion=none",
      `fontsize=${fontSize}`,
      `fontcolor=${color}`,
      `x=${x}`,
      `y=${top + i * lineHeight}`,
    ];

    if (border) options.push(`borderw=${Math.max(2, Math.round(fontSize / 14))}`, "bordercolor=black");

    return `drawtext=${options.join(":")}`;
  });
}

async function ffmpeg(args) {
  try {
    await run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { timeout: 60_000 });
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new WarningError("O ffmpeg não está instalado. No Termux, rode: pkg install -y ffmpeg");
    }
    throw new Error(`ffmpeg falhou ao criar a figurinha de texto: ${String(error.stderr || error.message).trim().slice(0, 300)}`);
  }
}

/**
 * Cria a figurinha e devolve o caminho do .webp (sem os metadados de
 * pacote/autor). Quem chamar apaga o arquivo depois.
 * @param {string} text
 * @param {"ttp" | "attp" | "brat" | "bratvid"} style
 */
export async function createTextSticker(text, style = "ttp") {
  const clean = cleanStickerText(text);

  if (!clean) {
    throw new WarningError("Escreva um texto com letras ou números (emojis não aparecem nessa figurinha).");
  }

  const font = findStickerFont();
  // Roboto/Noto (Android) são mais estreitas que DejaVu/Arial.
  const charWidth = /roboto|noto|droid/i.test(font || "") ? 0.6 : 0.68;

  if (!font) {
    throw new WarningError(
      "Não achei nenhuma fonte no aparelho para escrever a figurinha. Coloque um arquivo .ttf em assets/fonts/sticker.ttf",
    );
  }

  fs.mkdirSync(TEMP_DIR, { recursive: true });

  const output = tempName(".webp");
  const files = [];

  try {
    if (style === "brat" || style === "bratvid") {
      await createBrat(clean, { font, charWidth, output, files, animated: style === "bratvid" });
    } else {
      await createTtp(clean, { font, charWidth, output, files, animated: style === "attp" });
    }
  } finally {
    for (const file of files) fs.rmSync(file, { force: true });
  }

  return output;
}

async function createTtp(text, { font, charWidth, output, files, animated }) {
  const layout = layoutText(text, { charWidth });
  const color = animated ? "red" : "white";
  const filters = drawLines(layout, { font, align: "center", color, border: true, files });

  if (animated) {
    // Gira a cor (vermelho -> arco-íris -> vermelho) em 1,5s, em loop.
    filters.push("format=yuva420p", "hue=h=t*240");

    await ffmpeg([
      "-f", "lavfi", "-i", `color=c=black@0.0:s=${SIZE}x${SIZE}:r=10:d=1.5,format=rgba`,
      "-vf", filters.join(","),
      // Qualidade 50: a figurinha animada precisa ficar abaixo de ~500 KB.
      "-c:v", "libwebp_anim", "-lossless", "0", "-q:v", "50", "-loop", "0",
      "-pix_fmt", "yuva420p", "-an",
      output,
    ]);
    return;
  }

  await ffmpeg([
    "-f", "lavfi", "-i", `color=c=black@0.0:s=${SIZE}x${SIZE},format=rgba`,
    "-vf", [...filters, "format=yuva420p"].join(","),
    "-frames:v", "1", "-c:v", "libwebp", "-lossless", "0", "-q:v", "80", "-pix_fmt", "yuva420p",
    output,
  ]);
}

async function createBrat(text, { font, charWidth, output, files, animated }) {
  const layout = layoutText(text, { charWidth, lineSpacing: 1.2, maxFont: 150 });
  const draw = (lines) =>
    ["format=rgb24", ...drawLines({ ...layout, lines }, { font, align: "left", color: "black", border: false, files }), "gblur=sigma=1.6"].join(",");

  if (!animated) {
    await ffmpeg([
      "-f", "lavfi", "-i", `color=c=white:s=${SIZE}x${SIZE}`,
      "-vf", draw(layout.lines),
      "-frames:v", "1", "-c:v", "libwebp", "-lossless", "0", "-q:v", "80",
      output,
    ]);
    return;
  }

  // Um quadro por palavra (as palavras aparecem no lugar final, sem pular).
  const words = layout.lines.map((line) => line.split(" "));
  const total = Math.min(words.flat().length, MAX_ANIMATED_WORDS);
  const frames = [];

  for (let shown = 1; shown <= total; shown++) {
    let left = shown;
    const partial = words.map((lineWords) => {
      const visible = lineWords.slice(0, Math.max(0, left));
      left -= lineWords.length;
      return visible.join(" ");
    });

    const frame = tempName(`_f${String(shown).padStart(3, "0")}.png`);
    files.push(frame);
    frames.push(frame);

    await ffmpeg([
      "-f", "lavfi", "-i", `color=c=white:s=${SIZE}x${SIZE}`,
      "-vf", draw(partial.map((line) => line || " ")),
      "-frames:v", "1",
      frame,
    ]);
  }

  // Lista de quadros: cada palavra fica 0,45s e o texto completo fica 1,5s.
  const list = tempName("_frames.txt");
  files.push(list);
  const entries = frames.flatMap((frame, i) => [
    `file '${frame.replace(/'/g, "'\\''")}'`,
    `duration ${i === frames.length - 1 ? 1.5 : 0.45}`,
  ]);
  fs.writeFileSync(list, `${entries.join("\n")}\nfile '${frames.at(-1).replace(/'/g, "'\\''")}'\n`);

  await ffmpeg([
    "-f", "concat", "-safe", "0", "-i", list,
    "-c:v", "libwebp_anim", "-lossless", "0", "-q:v", "60", "-loop", "0",
    "-vsync", "vfr", "-an",
    output,
  ]);
}

/**
 * Figurinha de texto pronta para enviar (com nome do pacote e autor).
 * Devolve o caminho do arquivo; quem chamar apaga depois de enviar.
 */
export async function buildTextSticker(text, style, metadata) {
  const raw = await createTextSticker(text, style);

  try {
    return await addStickerMetadata(await fs.promises.readFile(raw), metadata);
  } finally {
    fs.rmSync(raw, { force: true });
  }
}
