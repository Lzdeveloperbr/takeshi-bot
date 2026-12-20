/**
 * Conserto automático de mensagens que não dá para descriptografar.
 *
 * Quando a "chave" (sessão Signal) com uma pessoa dessincroniza, TODAS as
 * mensagens dela chegam vazias (só um aviso CIPHERTEXT), e o bot não
 * consegue ler nem responder. Se isso se repete com a mesma pessoa
 * (inclusive você mesmo, no chat consigo), o bot apaga só a sessão dela:
 * o WhatsApp cria uma nova e reenvia a mensagem.
 */
import fs from "node:fs";
import path from "node:path";
import { ASSETS_DIR } from "../config.js";
import { infoLog, warningLog } from "./logger.js";

export const CIPHERTEXT_STUB = 2;
const FAILURES_TO_REPAIR = 2;
const FAILURE_WINDOW_MS = 5 * 60 * 1000;
const REPAIR_COOLDOWN_MS = 10 * 60 * 1000;

const failures = new Map();
const lastRepair = new Map();
const lastWarning = new Map();

const userOf = (jid) => String(jid || "").split("@")[0].split(":")[0];

export function isDecryptFailure(webMessage) {
  return webMessage?.messageStubType === CIPHERTEXT_STUB && !webMessage?.message;
}

/** Quem mandou a mensagem que falhou (você mesmo, se foi do seu celular). */
export function failedSender(webMessage, socket) {
  if (webMessage?.key?.fromMe) {
    return [socket?.user?.id, socket?.user?.lid].filter(Boolean);
  }

  return [webMessage?.key?.participant || webMessage?.key?.remoteJid, webMessage?.key?.participantAlt].filter(Boolean);
}

/** Apaga as sessões de criptografia de um contato (todas as variações). */
export function deleteSessionsFor(jids, authFolder = path.resolve(ASSETS_DIR, "auth", "baileys")) {
  if (!fs.existsSync(authFolder)) return 0;

  const users = [...new Set(jids.map(userOf).filter(Boolean))];
  let removed = 0;

  for (const file of fs.readdirSync(authFolder)) {
    if (!file.startsWith("session-")) continue;

    const owner = file.slice("session-".length).split(/[._]/)[0];
    if (users.includes(owner)) {
      fs.unlinkSync(path.join(authFolder, file));
      removed++;
    }
  }

  return removed;
}

/**
 * Registra uma falha; ao repetir, conserta a sessão daquela pessoa.
 * @param {{ senderJids: string[], isSelf: boolean, group?: string }} failure
 * @returns {"logged" | "repaired" | "ignored"}
 */
export function registerDecryptFailure({ senderJids, isSelf, group }, { now = Date.now(), authFolder } = {}) {
  const jids = (senderJids || []).filter(Boolean);
  if (!jids.length) return "ignored";

  const key = userOf(jids[0]);
  const recent = (failures.get(key) || []).filter((time) => now - time < FAILURE_WINDOW_MS);
  recent.push(now);
  failures.set(key, recent);

  if (!lastWarning.has(key) || now - lastWarning.get(key) > 60_000) {
    lastWarning.set(key, now);
    const where = group ? ` no grupo ${userOf(group)}` : "";
    warningLog(
      `Não consegui ler uma mensagem ${isSelf ? "sua (do seu próprio número)" : `de ${key}`}${where} (falha de criptografia).`,
    );
  }

  const canRepair = !lastRepair.has(key) || now - lastRepair.get(key) > REPAIR_COOLDOWN_MS;

  if (recent.length >= FAILURES_TO_REPAIR && canRepair) {
    lastRepair.set(key, now);
    failures.delete(key);

    const removed = deleteSessionsFor(jids, authFolder);
    infoLog(
      `🔧 Renovei a conexão segura com ${isSelf ? "o seu próprio número" : key} (${removed} arquivo(s)). Mande a mensagem de novo em alguns segundos.`,
    );
    return "repaired";
  }

  return "logged";
}

/**
 * Lê os registros internos do Baileys: mensagens com "Key used already or
 * never filled" são descartadas por ele sem chegar ao bot, então este é o
 * único lugar onde dá para perceber a falha.
 */
export function onBaileysLog(entry, ownJids = []) {
  if (!entry || typeof entry !== "object") return null;
  if (entry.msg !== "failed to decrypt message") return null;

  const isSelf = !!entry.key?.fromMe;
  const chat = entry.key?.remoteJid || entry.sender;
  const group = String(chat || "").endsWith("@g.us") ? chat : undefined;

  // Em grupo, quem mandou é o "author" (participante), não o grupo: a conta
  // e o conserto são da PESSOA (antes, falhas de pessoas diferentes do mesmo
  // grupo somavam juntas e o aviso mostrava o número do grupo).
  const senderJids = isSelf
    ? ownJids
    : group
      ? [entry.author || entry.key?.participant, entry.key?.participant, entry.key?.participantAlt]
      : [entry.sender, entry.author, entry.key?.remoteJid, entry.key?.remoteJidAlt];

  return registerDecryptFailure({ senderJids, isSelf, group });
}

export function resetSessionRepair() {
  failures.clear();
  lastRepair.clear();
  lastWarning.clear();
}
