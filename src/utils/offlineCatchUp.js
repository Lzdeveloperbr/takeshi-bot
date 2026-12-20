/**
 * Entrega das mensagens acumuladas (de quando o bot estava desligado).
 *
 * Ao conectar, o WhatsApp entrega primeiro tudo o que acumulou, em lotes de
 * 100 (um lote por pedido), e SEGURA as mensagens novas até terminar. Com
 * muita coisa acumulada, isso leva minutos, e parece que o bot não responde.
 *
 * Este vigia:
 * - mostra o andamento no Termux, para ninguém achar que o bot travou;
 * - se a entrega parar no meio, pede o próximo lote (rede de segurança: a
 *   correção principal está no patch da Baileys, scripts/patch-baileys.mjs).
 */

// Sem nenhuma mensagem acumulada chegando por 5s: pede o próximo lote.
const STALL_MS = 5_000;
// Depois de 1 min sem nada chegando, mesmo pedindo, desiste (algo mudou).
const MAX_RESCUES_IN_A_ROW = 12;
// Só mostra o andamento se a entrega demorar.
const SHOW_PROGRESS_AFTER_MS = 5_000;
const PROGRESS_EVERY_MS = 15_000;
// Acúmulo grande: avisa logo no começo.
const BIG_BACKLOG = 300;
const MAX_CATCH_UP_MS = 60 * 60_000;

const formatCount = (value) => Number(value || 0).toLocaleString("pt-BR");

/** Lê o atributo count do filho <tag> de um nó <ib> do WhatsApp. */
export function readOfflineCount(node, tag) {
  const children = Array.isArray(node?.content) ? node.content : [];
  const child = children.find((item) => item?.tag === tag);
  const count = Number(child?.attrs?.count ?? node?.attrs?.count);

  return Number.isFinite(count) && count > 0 ? count : 0;
}

/** O pedaço que chegou é uma mensagem/aviso acumulado (atributo "offline")? */
export function isOfflineStanza(frame) {
  return !!frame && !(frame instanceof Uint8Array) && frame.attrs?.offline !== undefined;
}

/**
 * @param {{
 *   requestBatch: () => void,
 *   log: (message: string) => void,
 *   now?: () => number,
 * }} options
 */
export function createOfflineCatchUp({
  requestBatch,
  log,
  now = () => Date.now(),
  stallMs = STALL_MS,
  maxRescuesInARow = MAX_RESCUES_IN_A_ROW,
  showProgressAfterMs = SHOW_PROGRESS_AFTER_MS,
  progressEveryMs = PROGRESS_EVERY_MS,
  maxCatchUpMs = MAX_CATCH_UP_MS,
} = {}) {
  let active = false;
  let startedAt = 0;
  let lastActivityAt = 0;
  let lastProgressAt = 0;
  let received = 0;
  let expected = 0;
  let announced = false;
  let rescues = 0;
  let rescuesInARow = 0;

  const stop = () => {
    active = false;
  };

  return {
    isActive: () => active,

    /** O WhatsApp avisou quantas mensagens acumuladas vai entregar. */
    onPreview(node) {
      active = true;
      startedAt = now();
      lastActivityAt = startedAt;
      lastProgressAt = startedAt;
      received = 0;
      rescues = 0;
      rescuesInARow = 0;
      announced = false;
      expected = readOfflineCount(node, "offline_preview");

      if (expected >= BIG_BACKLOG) {
        announced = true;
        log(
          `📥 O WhatsApp vai entregar ${formatCount(expected)} mensagens que chegaram enquanto o bot estava desligado. Comandos mandados agora serão respondidos assim que isso terminar.`,
        );
      }
    },

    onFrame(frame) {
      if (!active || !isOfflineStanza(frame)) return;

      received++;
      rescuesInARow = 0;
      lastActivityAt = now();
    },

    /** Chamado periodicamente enquanto a entrega está em andamento. */
    tick() {
      if (!active) return;

      const current = now();

      if (current - startedAt > maxCatchUpMs) {
        stop();
        return;
      }

      if (current - lastActivityAt >= stallMs) {
        if (rescuesInARow >= maxRescuesInARow) {
          stop();
          return;
        }

        rescues++;
        rescuesInARow++;
        lastActivityAt = current;
        requestBatch();
      }

      if (current - startedAt >= showProgressAfterMs && (!announced || current - lastProgressAt >= progressEveryMs)) {
        announced = true;
        lastProgressAt = current;
        log(
          `📥 Recebendo as mensagens acumuladas: ${formatCount(received)}${expected ? ` de ~${formatCount(expected)}` : ""}... (comandos novos são respondidos logo depois)`,
        );
      }
    },

    /** O WhatsApp terminou de entregar as acumuladas. */
    onDone(node) {
      if (!active) return;
      stop();

      if (announced) {
        const total = readOfflineCount(node, "offline") || received;
        const seconds = Math.max(1, Math.round((now() - startedAt) / 1000));
        log(`✅ Mensagens acumuladas recebidas (${formatCount(total)} em ${seconds}s). Agora respondo na hora!`);
      }
    },

    onClose: stop,

    stats: () => ({ active, received, expected, rescues }),
  };
}
