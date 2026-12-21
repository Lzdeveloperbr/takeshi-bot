import fs from "node:fs";
import path from "node:path";
import { BOT_EMOJI, BOT_NAME, PREFIX, TEMP_DIR } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";
import { brat, hasSpiderApiToken } from "../../services/spider-x-api.js";
import { buildTextSticker } from "../../services/textSticker.js";
import { processStaticSticker } from "../../services/sticker.js";
import { getRandomName, getUserName } from "../../utils/index.js";
import { errorLog } from "../../utils/logger.js";

export default {
  name: "brat",
  description: "Figurinha no estilo brat com o texto informado (funciona mesmo sem token da Spider X).",
  commands: ["brat"],
  usage: `${PREFIX}brat Nem judas mentiu tanto assim ☠️`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    sendWaitReact,
    fullArgs,
    sendStickerFromFile,
    sendSuccessReact,
    webMessage,
    userLid,
  }) => {
    if (!fullArgs.length) {
      throw new InvalidParameterError(
        "Você precisa informar o texto que deseja transformar em imagem.",
      );
    }

    await sendWaitReact();

    const text = fullArgs.trim();
    const metadata = {
      username: getUserName(webMessage, userLid),
      botName: `${BOT_EMOJI} ${BOT_NAME}`,
    };

    // Com token, usa a Spider X; sem token (ou se ela falhar), faz aqui mesmo.
    let response = null;
    if (hasSpiderApiToken()) {
      try {
        const result = await fetch(await brat(text));
        if (result.ok) response = result;
        else errorLog(`brat pela Spider X falhou (HTTP ${result.status}), fazendo no aparelho.`);
      } catch (error) {
        errorLog(`brat pela Spider X falhou, fazendo no aparelho: ${error.message}`);
      }
    }

    if (!response) {
      const sticker = await buildTextSticker(text, "brat", metadata);
      try {
        await sendSuccessReact();
        await sendStickerFromFile(sticker);
      } finally {
        fs.rmSync(sticker, { force: true });
      }
      return;
    }

    let inputPath = null;
    let finalStickerPath = null;

    try {
      inputPath = path.resolve(TEMP_DIR, getRandomName("png"));

      const imageBuffer = Buffer.from(await response.arrayBuffer());
      await fs.promises.writeFile(inputPath, imageBuffer);

      finalStickerPath = await processStaticSticker(inputPath, metadata);

      await sendSuccessReact();

      await sendStickerFromFile(finalStickerPath);
    } finally {
      if (inputPath && fs.existsSync(inputPath)) {
        fs.unlinkSync(inputPath);
      }

      if (finalStickerPath && fs.existsSync(finalStickerPath)) {
        fs.unlinkSync(finalStickerPath);
      }
    }
  },
};
