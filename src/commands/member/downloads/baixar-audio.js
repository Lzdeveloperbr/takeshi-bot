import { PREFIX } from "../../../config.js";
import { InvalidParameterError, WarningError } from "../../../errors/index.js";
import { ytDlpDownload } from "../../../services/free-api.js";
import { errorLog } from "../../../utils/logger.js";

export default {
  name: "baixar-audio",
  description: "Baixa só o áudio de um link de quase qualquer site (YouTube, TikTok, SoundCloud, Instagram...).",
  commands: ["baixar-audio", "dl-audio", "audio-link", "mp3-link"],
  usage: `${PREFIX}baixar-audio https://link-do-video (ou responda a uma mensagem com o link)`,
  cooldownSeconds: 5,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, replyText, sendVideoFromURL, sendAudioFromURL, sendWaitReact, sendSuccessReact }) => {
    const url = `${fullArgs || ""} ${replyText || ""}`.match(/https?:\/\/\S+/i)?.[0];

    if (!url) {
      throw new InvalidParameterError(`Envie o link! Exemplo: ${PREFIX}baixar-audio https://www.tiktok.com/...`);
    }

    await sendWaitReact();

    let data;
    try {
      data = await ytDlpDownload(url, { audio: true });
    } catch (error) {
      errorLog(`Erro no baixar-audio: ${error.message}`);
      throw new WarningError(`Não consegui baixar esse link.\n\n📄 ${error.message}`);
    }

    await sendSuccessReact();
    await sendAudioFromURL(data.url);
  },
};
