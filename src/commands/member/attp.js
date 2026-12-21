import fs from "node:fs";
import { BOT_EMOJI, BOT_NAME, PREFIX } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";
import { attp, hasSpiderApiToken } from "../../services/spider-x-api.js";
import { buildTextSticker } from "../../services/textSticker.js";
import { getUserName } from "../../utils/index.js";
import { errorLog } from "../../utils/logger.js";

export default {
  name: "attp",
  description: "Faz figurinhas animadas de texto, piscando em várias cores (funciona mesmo sem token da Spider X).",
  commands: ["attp"],
  usage: `${PREFIX}attp Bom dia grupo`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, webMessage, userLid, sendWaitReact, sendSuccessReact, sendStickerFromURL, sendStickerFromFile }) => {
    const text = String(fullArgs || "").trim();

    if (!text) {
      throw new InvalidParameterError("Você precisa informar o texto que deseja transformar em figurinha.");
    }

    await sendWaitReact();

    // Com token, usa a Spider X; sem token (ou se ela falhar), faz aqui mesmo.
    if (hasSpiderApiToken()) {
      try {
        const url = await attp(text);
        const response = await fetch(url);

        if (response.ok) {
          await sendSuccessReact();
          await sendStickerFromURL(url);
          return;
        }
      } catch (error) {
        errorLog(`attp pela Spider X falhou, fazendo no aparelho: ${error.message}`);
      }
    }

    const sticker = await buildTextSticker(text, "attp", {
      username: getUserName(webMessage, userLid),
      botName: `${BOT_EMOJI} ${BOT_NAME}`,
    });

    try {
      await sendSuccessReact();
      await sendStickerFromFile(sticker);
    } finally {
      fs.rmSync(sticker, { force: true });
    }
  },
};
