import { PREFIX } from "../../config.js";
import { InvalidParameterError, WarningError } from "../../errors/index.js";
import { getDailyMessages, saveGroupDailyMessages } from "../../utils/database.js";
import { formatTime, toMinutes } from "../../utils/scheduler.js";

const MAX_PER_GROUP = 10;

export default {
  name: "mensagem-diaria",
  description: "Mensagens que o bot envia sozinho todo dia no horário escolhido (horário de Brasília).",
  commands: ["mensagem-diaria", "msg-diaria", "aviso-diario", "mensagens-diarias"],
  usage: `${PREFIX}mensagem-diaria 08:00 Bom dia, grupo! ☀️\n${PREFIX}mensagem-diaria (lista) | ${PREFIX}mensagem-diaria remover 1`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ isGroup, remoteJid, fullMessage, fullArgs, sendReply, sendSuccessReply }) => {
    if (!isGroup) {
      throw new WarningError("Este comando só deve ser usado em grupos!");
    }

    const list = [...(getDailyMessages()[remoteJid] || [])];
    const input = (fullArgs || "").trim();
    const removeMatch = input.match(/^(remover|apagar|del)\s+(\d+)$/i);

    if (!input) {
      if (!list.length) {
        throw new WarningError(`Nenhuma mensagem diária. Crie com ${PREFIX}mensagem-diaria 08:00 Bom dia!`);
      }

      await sendReply(
        `⏰ *Mensagens diárias*\n\n${list
          .map((item, i) => `${i + 1}. *${item.time}* — ${item.text.length > 60 ? `${item.text.slice(0, 60)}...` : item.text}`)
          .join("\n")}\n\nRemover: ${PREFIX}mensagem-diaria remover número`,
      );
      return;
    }

    if (removeMatch) {
      const index = Number(removeMatch[2]) - 1;

      if (!list[index]) {
        throw new WarningError("Não existe mensagem com esse número.");
      }

      list.splice(index, 1);
      saveGroupDailyMessages(remoteJid, list);
      await sendSuccessReply("Mensagem diária removida.");
      return;
    }

    // Horário no começo e o texto (com quebras de linha) depois.
    const body = fullMessage?.replace(/^\S+\s?/, "").trim() || "";
    const match = body.match(/^(\d{1,2}[:h]\d{0,2})\s+([\s\S]+)$/i);
    const minutes = match ? toMinutes(match[1]) : null;

    if (minutes === null) {
      throw new InvalidParameterError(`Use: ${PREFIX}mensagem-diaria 08:00 Bom dia, grupo! ☀️`);
    }

    if (list.length >= MAX_PER_GROUP) {
      throw new WarningError(`O limite é de ${MAX_PER_GROUP} mensagens diárias por grupo.`);
    }

    const text = match[2].trim().slice(0, 2000);
    list.push({ time: formatTime(minutes), text });
    list.sort((a, b) => toMinutes(a.time) - toMinutes(b.time));
    saveGroupDailyMessages(remoteJid, list);

    await sendSuccessReply(`Todo dia às *${formatTime(minutes)}* vou enviar:\n\n${text}`);
  },
};
