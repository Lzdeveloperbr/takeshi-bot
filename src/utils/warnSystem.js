/**
 * Sistema de advertências progressivas
 *
 * @author HunterTheCraft-OFICIAL
 */
import { readWarnsDatabase, saveWarnsDatabase } from "./database.js";
import { resolveTarget } from "./mentions.js";

const INITIAL_WARN_LIMIT = 3;

// Leitura e escrita pelo database.js: gravação atômica e um arquivo
// corrompido não derruba o comando.
function loadDB() {
  return readWarnsDatabase();
}

function saveDB(data) {
  saveWarnsDatabase(data);
}

function ensureGroup(db, groupId) {
  if (!db[groupId]) {
    db[groupId] = {
      warnLimit: INITIAL_WARN_LIMIT,
      warns: {},
    };
  }
  return db[groupId];
}

function ensureUser(db, groupId, userLid) {
  const group = ensureGroup(db, groupId);
  if (!group.warns[userLid]) group.warns[userLid] = [];
  return group.warns[userLid];
}

export function addWarn(groupId, userLid, reason = "Advertência genérica") {
  const db = loadDB();
  const user = ensureUser(db, groupId, userLid);

  user.push({ reason, timestamp: Date.now(), valid: true });
  saveDB(db);

  return user.filter((w) => w.valid).length;
}
export function getAllWarns(groupId, userLid) {
  const db = loadDB();
  return db[groupId]?.warns?.[userLid] || [];
}

export function getWarnLimit(groupId) {
  const db = loadDB();
  return db[groupId]?.warnLimit || INITIAL_WARN_LIMIT;
}

export function removeLastWarn(groupId, userLid) {
  const db = loadDB();

  const user = db[groupId]?.warns?.[userLid];

  if (!user) {
    return 0;
  }

  for (let i = user.length - 1; i >= 0; i--) {
    if (user[i].valid) {
      user[i].valid = false;
      break;
    }
  }

  saveDB(db);

  return getAllWarns(groupId, userLid).filter((w) => w.valid).length;
}

export function revokeWarnByIndex(groupId, userLid, index) {
  const db = loadDB();

  const user = db[groupId]?.warns?.[userLid];

  if (!user) {
    return false;
  }

  const validWarns = user.filter((w) => w.valid);

  if (index < 0 || index >= validWarns.length) {
    return false;
  }

  let found = 0;

  for (let i = 0; i < user.length; i++) {
    if (user[i].valid) {
      if (found === index) {
        user[i].valid = false;
        saveDB(db);
        return true;
      }
      found++;
    }
  }
  return false;
}

export function reactivateWarnByIndex(groupId, userLid, index) {
  const db = loadDB();

  const user = db[groupId]?.warns?.[userLid];
  if (!user) {
    return false;
  }

  const invalidWarns = user.filter((w) => !w.valid);

  if (index < 0 || index >= invalidWarns.length) {
    return false;
  }

  let found = 0;

  for (let i = 0; i < user.length; i++) {
    if (!user[i].valid) {
      if (found === index) {
        user[i].valid = true;
        saveDB(db);
        return true;
      }
      found++;
    }
  }

  return false;
}

/** Muda quantas advertências levam à remoção do grupo (1 a 10). */
export function setWarnLimit(groupId, limit) {
  const value = Math.min(10, Math.max(1, Math.floor(Number(limit))));
  const db = loadDB();
  ensureGroup(db, groupId).warnLimit = value;
  saveDB(db);
  return value;
}

/**
 * Quem recebe a advertência: a pessoa marcada (@) ou, sem marcação, a dona
 * da mensagem respondida. O resto do texto (sem as marcações) é o motivo
 * ou a ação ("lista", "2"...).
 * @returns {{ targetLid: string | null, rest: string[] }}
 */
export function parseWarnTarget({ webMessage, fullArgs = "", isReply, replyLid, userLid }) {
  const targetLid = resolveTarget({ webMessage, fullArgs, isReply, replyLid, userLid });
  const rest = String(fullArgs)
    .split(/\s+/)
    .filter((word) => word && !word.startsWith("@"));

  return { targetLid, rest };
}

const userPart = (jid) => String(jid || "").split("@")[0].split(":")[0];

/** O dono do bot, o próprio bot e quem deu o comando não levam advertência. */
export function isProtectedFromWarns(targetLid, { userLid, ownerLid, botLids = [] } = {}) {
  const target = userPart(targetLid);
  if (!target) return true;

  return [userLid, ownerLid, ...botLids].filter(Boolean).some((jid) => userPart(jid) === target);
}

/** Membros do grupo com advertências ativas: [{ lid, count }], do maior para o menor. */
export function listWarnedMembers(groupId) {
  const warns = loadDB()[groupId]?.warns || {};

  return Object.entries(warns)
    .map(([lid, list]) => ({ lid, count: (list || []).filter((warn) => warn.valid).length }))
    .filter((member) => member.count > 0)
    .sort((a, b) => b.count - a.count);
}
