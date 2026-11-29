import { PREFIX } from "../../config.js";
import { InvalidParameterError, WarningError } from "../../errors/index.js";
import {
  isActiveGroupRestriction,
  updateIsActiveGroupRestriction,
} from "../../utils/database.js";
import { isFalse, isTrue } from "../../utils/index.js";

export default {
  name: "modo18",
  description: "Liga/desliga a parte +18 (brincadeiras picantes em texto) neste grupo. Só para grupos de adultos.",
  commands: ["modo18", "modo-18", "liberar18"],
  usage: `${PREFIX}modo18 1 (ligar) | ${PREFIX}modo18 0 (desligar)`,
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

    if (turnOn === isActiveGroupRestriction(remoteJid, "modo-18")) {
      throw new WarningError(`O modo +18 já está ${turnOn ? "ligado" : "desligado"}!`);
    }

    updateIsActiveGroupRestriction(remoteJid, "modo-18", turnOn);

    await sendSuccessReply(
      turnOn
        ? `🔞 Modo +18 *ligado*.\n\nAo ligar, você confirma que *todos os membros deste grupo são maiores de 18 anos*.\nSão brincadeiras picantes em texto, sem conteúdo explícito.\n\nVeja os comandos com ${PREFIX}menu18`
        : "Modo +18 desligado.",
    );
  },
};
