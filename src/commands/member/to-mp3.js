import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PREFIX, TEMP_DIR } from "../../config.js";
import { InvalidParameterError, WarningError } from "../../errors/index.js";
import { getRandomName, getRandomNumber } from "../../utils/index.js";
import playAudio from "./downloads/play-audio.js";
import ytMp3 from "./downloads/yt-mp3.js";

/** Extrai o som do vídeo em MP3 de verdade (antes copiava o áudio para .aac e falhava em vídeos com outro formato de som). */
function extractAudio(videoPath) {
  const audioPath = path.resolve(TEMP_DIR, `${getRandomNumber(10_000, 99_999)}.mp3`);

  return new Promise((resolve, reject) => {
    execFile(
      "ffmpeg",
      ["-y", "-i", videoPath, "-vn", "-c:a", "libmp3lame", "-q:a", "4", audioPath],
      { timeout: 120_000 },
      (error) => {
        fs.rmSync(videoPath, { force: true });

        if (error) {
          fs.rmSync(audioPath, { force: true });
          reject(
            error.code === "ENOENT"
              ? new WarningError("O ffmpeg não está instalado. No Termux: pkg install -y ffmpeg")
              : new WarningError("Não consegui tirar o áudio desse vídeo (ele tem som?)."),
          );
          return;
        }

        resolve(audioPath);
      },
    );
  });
}

export default {
  name: "to-mp3",
  description: "Transforma um vídeo em áudio MP3. Também baixa do YouTube: /mp3 link ou /mp3 nome da música.",
  commands: ["to-mp3", "video2mp3", "mp3"],
  usage: `${PREFIX}mp3 (respondendo a um vídeo)
${PREFIX}mp3 https://youtu.be/... (baixa do YouTube)
${PREFIX}mp3 nome da música (procura no YouTube)`,

  /**
   * @param {CommandHandleProps} props
   */
  handle: async (props) => {
    const { isVideo, webMessage, fullArgs, sendWaitReact, sendSuccessReact, sendAudioFromFile, downloadVideo } = props;

    // Sem vídeo, mas com texto: baixa do YouTube (link) ou procura pelo nome.
    if (!isVideo && fullArgs?.trim()) {
      const isLink = /https?:\/\/|youtu\.?be/i.test(fullArgs);
      await (isLink ? ytMp3 : playAudio).handle(props);
      return;
    }

    if (!isVideo) {
      throw new InvalidParameterError(
        `Responda a um vídeo com ${PREFIX}mp3 (ou mande o vídeo com ${PREFIX}mp3 na legenda). Para música do YouTube: ${PREFIX}mp3 nome da música`,
      );
    }

    await sendWaitReact();

    const videoPath = await downloadVideo(webMessage, getRandomName());
    const output = await extractAudio(videoPath);

    try {
      await sendSuccessReact();
      await sendAudioFromFile(output);
    } finally {
      fs.rmSync(output, { force: true });
    }
  },
};
