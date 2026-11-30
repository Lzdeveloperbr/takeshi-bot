/**
 * Download automático: quando ligado no grupo (/auto-download 1), links de
 * vídeos curtos enviados no chat são baixados e reenviados como vídeo.
 */
import { ytDlpDownload } from "../services/free-api.js";
import { checkCommandCooldown } from "./cooldown.js";
import { isActiveGroupRestriction } from "./database.js";
import { errorLog } from "./logger.js";

const AUTO_PATTERNS = [
  /^(www\.|vm\.|vt\.|m\.)?tiktok\.com$/,
  /^(www\.)?instagram\.com$/,
  /^(www\.|mobile\.)?(x|twitter)\.com$/,
  /^(www\.|m\.)?kwai\.com$/,
  /^(www\.)?kw\.ai$/,
  /^(www\.)?threads\.(net|com)$/,
  /^(www\.|m\.)?facebook\.com$/,
  /^fb\.watch$/,
];

const GROUP_INTERVAL_MS = 10_000;

/** Primeiro link do texto que pode ser baixado automaticamente (ou null). */
export function findAutoDownloadUrl(text) {
  for (const match of String(text || "").matchAll(/https?:\/\/\S+/gi)) {
    try {
      const url = new URL(match[0]);
      const host = url.hostname.toLowerCase();

      if (AUTO_PATTERNS.some((pattern) => pattern.test(host))) return url.href;
      if (/(^|\.)youtube\.com$/.test(host) && url.pathname.startsWith("/shorts/")) return url.href;
    } catch {
      // Link inválido: ignora.
    }
  }

  return null;
}

/**
 * @returns {Promise<boolean>} true se a mensagem tinha um link e o download foi tentado.
 */
export async function handleAutoDownload({ remoteJid, fullMessage, sendReact, sendVideoFromURL }) {
  if (!remoteJid?.endsWith("@g.us") || !isActiveGroupRestriction(remoteJid, "auto-download")) {
    return false;
  }

  const url = findAutoDownloadUrl(fullMessage);
  if (!url) return false;

  // Limite por grupo, para ninguém travar o bot mandando vários links.
  if (!checkCommandCooldown(`${remoteJid}:auto-download`, Date.now(), GROUP_INTERVAL_MS).allowed) {
    return false;
  }

  try {
    await sendReact("⏳");
    const data = await ytDlpDownload(url);
    await sendVideoFromURL(data.url, `🎬 ${data.title}`);
    await sendReact("✅");
  } catch (error) {
    errorLog(`Download automático falhou (${url}): ${error.message}`);
    await sendReact("❌").catch(() => {});
  }

  return true;
}
