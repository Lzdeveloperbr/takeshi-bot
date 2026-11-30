import { PREFIX } from "../../config.js";
import { InvalidParameterError, WarningError } from "../../errors/index.js";
import { getGroupMessages, setGroupMessage } from "../../utils/database.js";

export default {
  name: "set-saida",
  description: "Define a mensagem de saída deste grupo (use @member, @group, @count e @prefix).",
  commands: ["set-saida", "set-exit", "msg-saida", "texto-saida"],
  usage: `${PREFIX}set-saida Tchau, @member! 👋\n${PREFIX}set-saida padrao (volta ao texto padrão)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ isGroup, remoteJid, fullMessage, fullArgs, replyText, sendReply, sendSuccessReply }) => {
    if (!isGroup) {
      throw new WarningError("Este comando só deve ser usado em grupos!");
    }

    const arg = (fullArgs || "").trim().toLowerCase();

    if (["padrao", "padrão", "reset", "remover"].includes(arg)) {
      setGroupMessage(remoteJid, "exit", null);
      await sendSuccessReply("Mensagem de saída voltou ao texto padrão.");
      return;
    }

    // Mantém as quebras de linha do texto digitado.
    const text = fullMessage?.replace(/^\S+\s?/, "").trim() || replyText?.trim();

    if (!text) {
      const current = getGroupMessages(remoteJid).exit;
      await sendReply(
        `✏️ *Mensagem de saída*\n\n${current ? `Atual:\n${current}` : "Usando o texto padrão do bot."}\n\nPara mudar: ${PREFIX}set-saida seu texto\nVariáveis: @member (pessoa), @group (nome do grupo), @count (membros), @prefix\n\n_Ligue/desligue com ${PREFIX}exit 1/0_`,
      );
      return;
    }

    if (text.length > 1500) {
      throw new InvalidParameterError("A mensagem pode ter no máximo 1500 caracteres.");
    }

    setGroupMessage(remoteJid, "exit", text);

    await sendSuccessReply(`Mensagem de saída salva!\n\nPrévia:\n${text}\n\n_Lembre de ligar com ${PREFIX}exit 1_`);
  },
};
