/**
 * Decide se uma mensagem foi enviada ANTES de o bot ligar (aí não vira
 * comando).
 *
 * Por que não basta o tipo "append" do Baileys: logo após conectar, ele
 * junta mensagens antigas e novas numa única entrega e marca TODAS com o
 * tipo da primeira. Por isso a decisão é feita mensagem por mensagem, pelo
 * horário de envio comparado ao momento em que o bot conectou.
 *
 * O horário das mensagens vem do servidor do WhatsApp e o do bot vem do
 * celular; a diferença entre os dois relógios é aprendida com as mensagens
 * que chegam ao vivo ("notify").
 */
// Até 12h de diferença entre o relógio do celular e o do WhatsApp é
// corrigida (celular com hora manual errada, fuso trocado...).
const MAX_REASONABLE_OFFSET_MS = 12 * 60 * 60 * 1000;
const TOLERANCE_MS = 1_000;

let cutoffMs = null;
let disconnectedAt = null;
let clockOffsetMs = null;

const toMs = (timestamp) => Number(timestamp?.toNumber?.() ?? timestamp) * 1000;

/** Conexão caiu: mensagens enviadas a partir daqui ainda serão respondidas. */
export function markDisconnected(now = Date.now()) {
  if (cutoffMs !== null && disconnectedAt === null) {
    disconnectedAt = now;
  }
}

/** Conexão aberta: na 1ª vez, só o que vier depois de agora vira comando. */
export function markConnectionOpen(now = Date.now()) {
  cutoffMs = disconnectedAt ?? cutoffMs ?? now;
  disconnectedAt = null;
}

/** Aprende a diferença entre o relógio do celular e o do WhatsApp. */
export function learnClockOffset(timestamp, now = Date.now()) {
  const sentAt = toMs(timestamp);
  if (!sentAt) return;

  const sample = now - sentAt;
  if (Math.abs(sample) > MAX_REASONABLE_OFFSET_MS) return;

  // O menor atraso visto é o mais próximo da diferença real entre relógios.
  clockOffsetMs = clockOffsetMs === null ? sample : Math.min(clockOffsetMs, sample);
}

/** A mensagem foi enviada antes de o bot ligar? */
export function wasSentBeforeStart(timestamp) {
  const sentAt = toMs(timestamp);
  if (cutoffMs === null || !sentAt) return false;

  return sentAt + (clockOffsetMs ?? 0) < cutoffMs - TOLERANCE_MS;
}

/**
 * A mensagem tem mais de N minutos? Usa a diferença de relógio aprendida,
 * para um celular com a hora errada não fazer TODAS parecerem antigas.
 */
export function isStaleMessage(timestamp, minimumMinutes = 5, now = Date.now()) {
  const sentAt = toMs(timestamp);
  if (!sentAt) return false;

  const age = now - (clockOffsetMs ?? 0) - sentAt;
  return age >= minimumMinutes * 60 * 1000;
}

export function resetMessageTiming() {
  cutoffMs = null;
  disconnectedAt = null;
  clockOffsetMs = null;
}
