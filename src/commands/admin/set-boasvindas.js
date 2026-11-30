import { PREFIX } from "../../config.js";
import { InvalidParameterError, WarningError } from "../../errors/index.js";
import { getGroupMessages, setGroupMessage } from "../../utils/database.js";

export default {
  name: "set-boasvindas",
  description: "Define a mensagem de boas-vindas deste grupo (use @member, @group, @count e @prefix).",
  commands: ["set-boasvindas", "set-welcome", "msg-boasvindas", "texto-boasvindas"],
  usage: `${PREFIX}set-boasvindas Bem-vindo(a) ao *@group*, @member! 🎉\n${PREFIX}set-boasvindas padrao (volta ao texto padrão)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ isGroup, remoteJid, fullMessage, fullArgs, replyText, sendReply, sendSuccessReply }) => {
    if (!isGroup) {
      throw new WarningError("Este comando só deve ser usado em grupos!");
    }

    const arg = (fullArgs || "").trim().toLowerCase();

    if (["padrao", "padrão", "reset", "remover"].includes(arg)) {
      setGroupMessage(remoteJid, "welcome", null);
      await sendSuccessReply("Mensagem de boas-vindas voltou ao texto padrão.");
      return;
    }

    // Mantém as quebras de linha do texto digitado.
    const text = fullMessage?.replace(/^\S+\s?/, "").trim() || replyText?.trim();

    if (!text) {
      const current = getGroupMessages(remoteJid).welcome;
      await sendReply(
        `✏️ *Mensagem de boas-vindas*\n\n${current ? `Atual:\n${current}` : "Usando o texto padrão do bot."}\n\nPara mudar: ${PREFIX}set-boasvindas seu texto\nVariáveis: @member (pessoa), @group (nome do grupo), @count (membros), @prefix\n\n_Ligue/desligue com ${PREFIX}welcome 1/0_`,
      );
      return;
    }

    if (text.length > 1500) {
      throw new InvalidParameterError("A mensagem pode ter no máximo 1500 caracteres.");
    }

    setGroupMessage(remoteJid, "welcome", text);

    await sendSuccessReply(`Mensagem de boas-vindas salva!\n\nPrévia:\n${text}\n\n_Lembre de ligar com ${PREFIX}welcome 1_`);
  },
};
