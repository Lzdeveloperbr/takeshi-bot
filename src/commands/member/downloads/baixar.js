import { PREFIX } from "../../../config.js";
import { InvalidParameterError, WarningError } from "../../../errors/index.js";
import { ytDlpDownload } from "../../../services/free-api.js";
import { errorLog } from "../../../utils/logger.js";

export default {
  name: "baixar",
  description: "Baixa vídeo de quase qualquer site (TikTok, Instagram, Kwai, Threads, Reddit, X, YouTube, Pinterest, Vimeo...).",
  commands: ["baixar", "download", "dl", "baixar-video"],
  usage: `${PREFIX}baixar https://link-do-video (ou responda a uma mensagem com o link)`,
  cooldownSeconds: 5,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, replyText, sendVideoFromURL, sendAudioFromURL, sendWaitReact, sendSuccessReact }) => {
    const url = `${fullArgs || ""} ${replyText || ""}`.match(/https?:\/\/\S+/i)?.[0];

    if (!url) {
      throw new InvalidParameterError(`Envie o link! Exemplo: ${PREFIX}baixar https://www.tiktok.com/...`);
    }

    await sendWaitReact();

    let data;
    try {
      data = await ytDlpDownload(url, { audio: false });
    } catch (error) {
      errorLog(`Erro no baixar: ${error.message}`);
      throw new WarningError(`Não consegui baixar esse link.\n\n📄 ${error.message}`);
    }

    await sendSuccessReact();
    await sendVideoFromURL(data.url, `🎬 *${data.title}*${data.channel?.name && data.channel.name !== "-" ? `\n👤 ${data.channel.name}` : ""}`);
  },
};
