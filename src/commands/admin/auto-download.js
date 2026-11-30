import { PREFIX } from "../../config.js";
import { InvalidParameterError, WarningError } from "../../errors/index.js";
import {
  isActiveGroupRestriction,
  updateIsActiveGroupRestriction,
} from "../../utils/database.js";
import { isFalse, isTrue } from "../../utils/index.js";

export default {
  name: "auto-download",
  description: "Liga/desliga o download automático: links de TikTok, Instagram, X, Kwai, Threads, Facebook e Shorts viram vídeo sozinhos.",
  commands: ["auto-download", "autodl", "auto-baixar"],
  usage: `${PREFIX}auto-download (1/0)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ remoteJid, isGroup, args, sendSuccessReply }) => {
    if (!isGroup) {
      throw new WarningError("Este comando só deve ser usado em grupos!");
    }

    const turnOn = isTrue(args[0]);
    const turnOff = isFalse(args[0]);

    if (!turnOn && !turnOff) {
      throw new InvalidParameterError("Você precisa digitar 1 ou 0 (ligar ou desligar)!");
    }

    if (turnOn === isActiveGroupRestriction(remoteJid, "auto-download")) {
      throw new WarningError(`O download automático já está ${turnOn ? "ligado" : "desligado"}!`);
    }

    updateIsActiveGroupRestriction(remoteJid, "auto-download", turnOn);

    await sendSuccessReply(
      turnOn
        ? "Download automático ligado! Links de TikTok, Instagram, X, Kwai, Threads, Facebook e YouTube Shorts vão virar vídeo aqui no grupo.\n\n⚠️ Se o anti-link estiver ligado, quem manda link é removido antes."
        : "Download automático desligado.",
    );
  },
};
