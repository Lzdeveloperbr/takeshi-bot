import fs from "node:fs";
import { BOT_EMOJI, BOT_NAME, PREFIX } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";
import { hasSpiderApiToken, ttp } from "../../services/spider-x-api.js";
import { buildTextSticker } from "../../services/textSticker.js";
import { getUserName } from "../../utils/index.js";
import { errorLog } from "../../utils/logger.js";

export default {
  name: "ttp",
  description: "Faz figurinhas de texto (funciona mesmo sem token da Spider X).",
  commands: ["ttp"],
  usage: `${PREFIX}ttp Bom dia grupo`,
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
        const url = await ttp(text);
        const response = await fetch(url);

        if (response.ok) {
          await sendSuccessReact();
          await sendStickerFromURL(url);
          return;
        }
      } catch (error) {
        errorLog(`ttp pela Spider X falhou, fazendo no aparelho: ${error.message}`);
      }
    }

    const sticker = await buildTextSticker(text, "ttp", {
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
