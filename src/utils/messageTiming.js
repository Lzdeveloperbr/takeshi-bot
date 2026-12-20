/**
 * Decide, pelo horário, se uma mensagem pode virar comando.
 *
 * - Enviada ANTES de o bot ligar: não vira comando (é o acúmulo de quando
 *   ele estava desligado).
 * - Enviada DEPOIS de ligar: vira comando, mesmo que o WhatsApp entregue
 *   atrasado. Ao conectar, ele entrega primeiro TUDO o que acumulou e só
 *   depois as mensagens novas; com muita coisa acumulada, isso leva minutos.
 *
 * Por que não basta o tipo "append" do Baileys: ele junta mensagens antigas
 * e novas numa mesma entrega. Por isso a decisão é mensagem por mensagem,
 * pelo horário de envio comparado ao momento em que o bot ligou.
 *
 * O horário das mensagens vem do servidor do WhatsApp e o do bot vem do
 * celular. A diferença entre os dois relógios é aprendida ao conectar (o
 * WhatsApp informa a hora dele) e com as mensagens que chegam ao vivo.
 */
// Até 12h de diferença entre o relógio do celular e o do WhatsApp é
// corrigida (celular com hora manual errada, fuso trocado...).
const MAX_REASONABLE_OFFSET_MS = 12 * 60 * 60 * 1000;
const TOLERANCE_MS = 1_000;

let cutoffMs = null;
let clockOffsetMs = null;
let serverClockKnown = false;

const toMs = (timestamp) => Number(timestamp?.toNumber?.() ?? timestamp) * 1000;

/** O bot está ligando: o que for mandado a partir de agora vira comando. */
export function markBotStarting(now = Date.now()) {
  cutoffMs ??= now;
}

/**
 * Conexão aberta. O início continua sendo o da 1ª vez: depois de uma queda,
 * as mensagens mandadas com o bot ligado (inclusive as que o WhatsApp ainda
 * estava segurando) continuam sendo respondidas.
 */
export function markConnectionOpen(now = Date.now()) {
  cutoffMs ??= now;
}

/** Aprende a diferença entre o relógio do celular e o do WhatsApp. */
export function learnClockOffset(timestamp, now = Date.now()) {
  const sentAt = toMs(timestamp);
  if (!sentAt) return false;

  const sample = now - sentAt;
  if (Math.abs(sample) > MAX_REASONABLE_OFFSET_MS) return false;

  // O menor atraso visto é o mais próximo da diferença real entre relógios.
  clockOffsetMs = clockOffsetMs === null ? sample : Math.min(clockOffsetMs, sample);
  return true;
}

/**
 * Hora do servidor, informada pelo WhatsApp ao conectar: a diferença de
 * relógio fica conhecida antes mesmo da primeira mensagem.
 */
export function learnServerClock(serverSeconds, now = Date.now()) {
  if (learnClockOffset(serverSeconds, now)) {
    serverClockKnown = true;
  }
}

/** O WhatsApp já informou a hora dele (o horário das mensagens é confiável)? */
export function isClockReliable() {
  return serverClockKnown;
}

/** Horário de envio convertido para o relógio do celular. */
function sentAtOnPhoneClock(timestamp) {
  const sentAt = toMs(timestamp);
  return sentAt ? sentAt + (clockOffsetMs ?? 0) : null;
}

/** A mensagem foi enviada antes de o bot ligar? */
export function wasSentBeforeStart(timestamp) {
  const sentAt = sentAtOnPhoneClock(timestamp);
  if (cutoffMs === null || sentAt === null) return false;

  return sentAt < cutoffMs - TOLERANCE_MS;
}

/** A mensagem foi enviada com o bot já ligado? (Sem saber o início: não.) */
export function wasSentAfterStart(timestamp) {
  const sentAt = sentAtOnPhoneClock(timestamp);
  if (cutoffMs === null || sentAt === null) return false;

  return sentAt >= cutoffMs - TOLERANCE_MS;
}

/** Há quanto tempo a mensagem foi enviada (já descontando a diferença de relógio). */
export function messageAgeMs(timestamp, now = Date.now()) {
  const sentAt = toMs(timestamp);
  if (!sentAt) return 0;

  return now - (clockOffsetMs ?? 0) - sentAt;
}

/**
 * A mensagem tem mais de N minutos? Usa a diferença de relógio aprendida,
 * para um celular com a hora errada não fazer TODAS parecerem antigas.
 */
export function isStaleMessage(timestamp, minimumMinutes = 5, now = Date.now()) {
  if (!toMs(timestamp)) return false;

  return messageAgeMs(timestamp, now) >= minimumMinutes * 60 * 1000;
}

export function resetMessageTiming() {
  cutoffMs = null;
  clockOffsetMs = null;
  serverClockKnown = false;
}
