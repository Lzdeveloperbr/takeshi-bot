#!/usr/bin/env node
/**
 * Diagnóstico completo do bot: npm run diagnostico
 *
 * Confere configuração, relógio, conexão (arquivos de autenticação),
 * programas instalados, banco de dados e os erros internos do WhatsApp
 * registrados em assets/temp/wa-logs.txt.
 *
 * Não mostra tokens, chaves nem números completos.
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import https from "node:https";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const authDir = path.join(root, "assets", "auth", "baileys");
const logFile = path.join(root, "assets", "temp", "wa-logs.txt");
const dbDir = path.join(root, "database");

const problems = [];
const ok = (text) => console.log(`  ✅ ${text}`);
const warn = (text, fix) => {
  console.log(`  ⚠️  ${text}`);
  problems.push(fix ? `${text}\n     → ${fix}` : text);
};
const info = (text) => console.log(`  ▪️ ${text}`);
const title = (text) => console.log(`\n━━ ${text} ━━`);
const mask = (value) => {
  const digits = String(value || "").split("@")[0].split(":")[0];
  return digits ? `…${digits.slice(-4)}` : "(vazio)";
};
const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
};
const run = (command) => {
  try {
    return execSync(command, { stdio: ["ignore", "pipe", "ignore"], timeout: 10_000 }).toString().trim();
  } catch {
    return null;
  }
};

console.log("🩺 DIAGNÓSTICO DO BOT");

// 1. Versões
title("Versões");
const pkg = readJson(path.join(root, "package.json"));
info(`Bot: ${pkg?.version}`);
info(`Node: ${process.version}`);
const baileysVersion = readJson(path.join(root, "node_modules", "baileys", "package.json"))?.version;
info(`Baileys: ${baileysVersion || "NÃO INSTALADO"}`);
if (!fs.existsSync(path.join(root, "node_modules", "baileys"))) {
  warn("As dependências não estão instaladas.", "Rode: npm install");
} else if (baileysVersion && baileysVersion !== pkg?.dependencies?.baileys) {
  // Ex.: 7.0.0-rc14 não confirma os <status> do WhatsApp e o servidor para
  // de entregar as mensagens (o bot fica conectado, mas não responde nada).
  warn(
    `A biblioteca do WhatsApp está na versão ${baileysVersion}, mas o bot precisa da ${pkg?.dependencies?.baileys}.`,
    "Rode: npm install",
  );
} else if (baileysVersion) {
  ok("Biblioteca do WhatsApp na versão certa");
}

const receiveFile = path.join(root, "node_modules", "baileys", "lib", "Socket", "messages-recv.js");
if (fs.existsSync(receiveFile) && !fs.readFileSync(receiveFile, "utf8").includes("CB:status")) {
  warn(
    "A biblioteca do WhatsApp não confirma os status dos contatos: o WhatsApp para de entregar as mensagens.",
    "Rode: npm install",
  );
}

// O WhatsApp entrega as mensagens acumuladas um lote por pedido e segura as
// novas até o fim. Sem o patch (ou a Baileys 7.2+), só o 1º lote é pedido.
const socketFile = path.join(root, "node_modules", "baileys", "lib", "Socket", "socket.js");
if (fs.existsSync(socketFile)) {
  const socketCode = fs.readFileSync(socketFile, "utf8");
  if (socketCode.includes("offline_preview") && !socketCode.includes("requestOfflineBatch")) {
    warn(
      "A biblioteca do WhatsApp só pede o 1º lote das mensagens acumuladas: com muita coisa acumulada, as mensagens novas ficam presas e o bot não responde.",
      "Rode: npm install",
    );
  } else {
    ok("Mensagens acumuladas: todos os lotes são pedidos");
  }
}

// 2. Configuração
title("Configuração (src/config.js)");
let config = {};
try {
  config = await import(pathToFileURL(path.join(root, "src", "config.js")).href);
} catch (error) {
  warn(`O config.js tem um erro e não abre: ${error.message}`, "Restaure o backup: cp ~/config-backup.js src/config.js");
}
info(`Prefixo: "${config.PREFIX}"`);
info(`Nome: ${config.BOT_NAME}`);
if (config.ONLY_GROUP_ID) {
  warn(
    `ONLY_GROUP_ID está preenchido (${config.ONLY_GROUP_ID}): o bot só responde NESSE grupo e ignora todo o resto, inclusive o privado.`,
    'No config.js, deixe: export const ONLY_GROUP_ID = "";',
  );
} else {
  ok("ONLY_GROUP_ID vazio (responde em todos os chats)");
}
if (!config.OWNER_LID || config.OWNER_LID.startsWith("12345678901234567890")) {
  info("OWNER_LID não configurado (comandos de dono só funcionam do próprio número do bot)");
} else {
  ok(`OWNER_LID configurado (${mask(config.OWNER_LID)})`);
}

// 3. Relógio
title("Relógio do celular");
const serverDate = await new Promise((resolve) => {
  const request = https.request("https://www.google.com", { method: "HEAD", timeout: 8000 }, (response) => {
    resolve(response.headers.date ? new Date(response.headers.date) : null);
  });
  request.on("error", () => resolve(null));
  request.on("timeout", () => {
    request.destroy();
    resolve(null);
  });
  request.end();
});
if (!serverDate) {
  warn("Não consegui conferir a hora pela internet (sem internet?).", "Confira a conexão do celular.");
} else {
  const diff = Math.round((Date.now() - serverDate.getTime()) / 1000);
  if (Math.abs(diff) > 60) {
    warn(
      `O relógio do celular está ${Math.abs(diff)}s ${diff > 0 ? "adiantado" : "atrasado"}.`,
      "Ative Configurações → Data e hora → Automática.",
    );
  } else {
    ok(`Relógio certo (diferença de ${diff}s)`);
  }
}

// 4. Conexão (autenticação)
title("Conexão com o WhatsApp (assets/auth/baileys)");
const creds = readJson(path.join(authDir, "creds.json"));
if (!creds) {
  warn("Não há conexão salva (creds.json).", "Rode npm start e pareie o bot.");
} else {
  info(`Número do bot: ${mask(creds.me?.id)} | LID: ${creds.me?.lid ? mask(creds.me.lid) : "SEM LID"}`);
  if (!creds.me?.lid) {
    warn("A conexão não tem LID salvo (comum em pareamentos antigos).", "Se o chat com você mesmo não funcionar, pareie de novo: bash reset-qr-auth.sh");
  }
  if (creds.registered === false) warn("A conexão não terminou o pareamento.", "Pareie de novo: bash reset-qr-auth.sh e npm start");

  const files = fs.readdirSync(authDir);
  const sessions = files.filter((file) => file.startsWith("session-"));
  const ownUsers = [creds.me?.id, creds.me?.lid].filter(Boolean).map((jid) => String(jid).split("@")[0].split(":")[0]);
  const ownSessions = sessions.filter((file) => ownUsers.some((user) => file.startsWith(`session-${user}.`) || file.startsWith(`session-${user}_`)));
  info(`${files.length} arquivos | ${sessions.length} sessões | ${files.filter((f) => f.startsWith("pre-key-")).length} pre-keys`);
  info(`Sessões com o seu próprio número: ${ownSessions.length}`);
}

// 5. Processos duplicados
title("Bots rodando agora");
const processes = run("ps -A -o args 2>/dev/null || ps -o args");
if (processes !== null) {
  // Só processos do Node rodando o bot (não a linha de comando do terminal).
  const bots = processes
    .split("\n")
    .filter((line) => /^(\S*\/)?node\s+(\S+\s+)*(\.\/)?src\/index\.js\b/.test(line.trim()));
  if (bots.length > 1) {
    warn(
      `Há ${bots.length} bots rodando ao mesmo tempo neste celular! Isso quebra a criptografia e faz o bot não responder.`,
      "Feche o Termux inteiro (ou rode: pkill -f src/index.js) e inicie só um com npm start.",
    );
  } else {
    info(`${bots.length} bot rodando neste celular agora (rode o diagnóstico com o bot ligado ou desligado)`);
  }
}
info("Lembre: se o bot também estiver ligado na Oracle com o MESMO número, desligue um deles.");

// 6. Programas
title("Programas");
const ffmpeg = run("ffmpeg -version");
ffmpeg ? ok(`ffmpeg: ${ffmpeg.split("\n")[0].split(" ").slice(0, 3).join(" ")}`) : warn("ffmpeg não instalado.", "pkg install -y ffmpeg");
const ytdlp = run("yt-dlp --version");
ytdlp ? ok(`yt-dlp: ${ytdlp}`) : warn("yt-dlp não instalado (downloads grátis não funcionam).", "pkg install -y python python-pip && pip install -U yt-dlp");

// 7. Banco de dados
title("Banco de dados (database/)");
const inactive = readJson(path.join(dbDir, "inactive-groups.json")) || [];
const privateOff = inactive.filter((jid) => !String(jid).endsWith("@g.us"));
if (privateOff.length) {
  warn(`${privateOff.length} conversa(s) PRIVADA(S) estão desligadas (/off).`, "Mande /on nessas conversas.");
} else {
  ok(`Nenhuma conversa privada desligada (${inactive.length} grupo(s) desligado(s))`);
}
const prefixes = readJson(path.join(dbDir, "prefix-groups.json")) || {};
const custom = Object.entries(prefixes);
if (custom.length) info(`Prefixos personalizados: ${custom.map(([, p]) => `"${p}"`).join(", ")}`);
const broken = fs.readdirSync(dbDir).filter((file) => file.includes(".corrupted-"));
if (broken.length) info(`${broken.length} backup(s) de arquivo corrompido em database/ (já recuperados)`);

// 8. Erros internos do WhatsApp
title("Erros internos do WhatsApp (assets/temp/wa-logs.txt)");
if (!fs.existsSync(logFile)) {
  info("Ainda não há registro de erros.");
} else {
  const lines = fs.readFileSync(logFile, "utf8").trim().split("\n").slice(-3000);
  const counts = new Map();
  const recent = [];
  let decryptSelf = 0;
  let decryptOthers = 0;

  for (const line of lines) {
    const entry = (() => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })();
    if (!entry) continue;

    const detail = entry.err?.message || entry.error?.message || "";
    const label = `${entry.msg || "?"}${detail ? ` — ${String(detail).slice(0, 80)}` : ""}`;
    counts.set(label, (counts.get(label) || 0) + 1);
    recent.push(`${String(entry.time || "").slice(11, 19)} ${label}`);

    // Só conta defeito de verdade na sessão com a pessoa. Mensagem repetida
    // ("Key used already") e chave de grupo (skmsg) são normais depois de
    // ficar desligado (mesma regra de src/utils/sessionRepair.js).
    const isRealDecryptFailure =
      entry.msg === "failed to decrypt message" &&
      !/key used already|never filled|old counter/i.test(detail) &&
      entry.messageType !== "skmsg" &&
      !/senderkey|no session found to decrypt message|no sender message key/i.test(detail);

    if (isRealDecryptFailure) {
      if (entry.key?.fromMe) decryptSelf++;
      else decryptOthers++;
    }
  }

  info(`${lines.length} linha(s) analisada(s)`);
  for (const [label, count] of [...counts].sort((a, b) => b[1] - a[1]).slice(0, 8)) {
    info(`${count}x ${label}`);
  }

  if (decryptSelf) {
    warn(
      `${decryptSelf} mensagem(ns) SUAS (do próprio número) não puderam ser lidas: a "chave" entre seu celular e o bot está quebrada.`,
      "Pareie de novo: bash reset-qr-auth.sh, remova o aparelho antigo em Aparelhos conectados e rode npm start.",
    );
  }
  if (decryptOthers > 20) {
    warn(`${decryptOthers} mensagens de outras pessoas não puderam ser lidas.`, "Se continuar, pareie de novo (bash reset-qr-auth.sh).");
  }
  if ([...counts.keys()].some((label) => /conflict|replaced/i.test(label))) {
    warn("A conexão foi SUBSTITUÍDA por outro aparelho/bot com o mesmo número.", "Deixe só um bot ligado por número.");
  }

  console.log("\n  Últimos erros:");
  for (const line of recent.slice(-6)) console.log(`    ${line}`);
}

// Resumo
title("RESUMO");
if (!problems.length) {
  console.log("  ✅ Nada de errado encontrado. Rode o bot com: npm run debug, mande /ping e mande um print.");
} else {
  problems.forEach((problem, i) => console.log(`  ${i + 1}. ${problem}`));
}
console.log("");
