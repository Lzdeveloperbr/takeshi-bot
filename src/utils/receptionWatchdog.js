/**
 * Vigia da recepção de mensagens.
 *
 * O WhatsApp entrega as mensagens para a biblioteca (Baileys), que repassa
 * ao bot pelo evento "messages.upsert". Se a biblioteca travar (foi o que
 * aconteceu quando o WhatsApp mudou o formato dos status), o bot continua
 * conectado, mas fica "surdo": as mensagens chegam e nunca viram comando.
 *
 * Este vigia conta as mensagens que chegaram do WhatsApp e as que foram
 * entregues ao bot. Se várias chegam e nenhuma é entregue por um tempo,
 * avisa para reconectar (uma conexão nova começa sem a trava).
 */

/** Tempo sem nenhuma entrega, com mensagens esperando, para considerar travado. */
export const STALL_MS = 2 * 60_000;
/** Mínimo de mensagens esperando (evita alarme por uma mensagem perdida). */
export const MIN_PENDING = 3;
/** Intervalo mínimo entre duas reconexões feitas pelo vigia. */
export const RECOVERY_COOLDOWN_MS = 10 * 60_000;

export function createReceptionWatchdog({
  stallMs = STALL_MS,
  minPending = MIN_PENDING,
  cooldownMs = RECOVERY_COOLDOWN_MS,
  now = Date.now,
} = {}) {
  let pending = 0;
  let firstPendingAt = 0;
  let lastRecoveryAt = 0;

  return {
    /** Chegou uma mensagem do WhatsApp (ainda não entregue ao bot). */
    onIncoming() {
      if (pending === 0) {
        firstPendingAt = now();
      }

      pending++;
    },

    /** A biblioteca entregou mensagens ao bot: a recepção está andando. */
    onDelivered() {
      pending = 0;
      firstPendingAt = 0;
    },

    /**
     * Retorna true quando a recepção parece travada e é hora de reconectar.
     * Depois de avisar, zera a contagem e respeita um intervalo mínimo.
     */
    shouldRecover() {
      if (pending < minPending) return false;

      const current = now();

      if (current - firstPendingAt < stallMs) return false;
      if (lastRecoveryAt && current - lastRecoveryAt < cooldownMs) return false;

      lastRecoveryAt = current;
      pending = 0;
      firstPendingAt = 0;
      return true;
    },

    /** Situação atual (para diagnóstico e testes). */
    stats() {
      return { pending, firstPendingAt, lastRecoveryAt };
    },
  };
}
