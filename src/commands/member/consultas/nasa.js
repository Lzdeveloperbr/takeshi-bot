import axios from "axios";
import { PREFIX } from "../../../config.js";
import { WarningError } from "../../../errors/index.js";
import { translate } from "../../../services/extra-apis.js";

// DEMO_KEY é a chave pública e gratuita da NASA (limite de uso por IP).
const NASA_API_KEY = process.env.NASA_API_KEY || "DEMO_KEY";

export default {
  name: "nasa",
  description: "Foto astronômica do dia da NASA, com explicação em português.",
  commands: ["nasa", "apod", "espaco", "espaço"],
  usage: `${PREFIX}nasa`,
  cooldownSeconds: 5,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ sendImageFromURL, sendReply, sendWaitReact, sendSuccessReact }) => {
    await sendWaitReact();

    let data;
    try {
      ({ data } = await axios.get("https://api.nasa.gov/planetary/apod", {
        params: { api_key: NASA_API_KEY, thumbs: true },
        timeout: 20_000,
      }));
    } catch {
      throw new WarningError("A NASA não respondeu agora (o limite gratuito pode ter acabado). Tente mais tarde!");
    }

    const [title, explanation] = await Promise.all([
      translate(data.title).then((r) => r.text).catch(() => data.title),
      translate(data.explanation.slice(0, 1500)).then((r) => r.text).catch(() => data.explanation),
    ]);

    const text = `🔭 *${title}*\n📅 ${data.date}${data.copyright ? `\n📸 ${data.copyright.trim()}` : ""}\n\n${explanation}`;
    const image = data.media_type === "image" ? data.url : data.thumbnail_url;

    await sendSuccessReact();

    if (image) await sendImageFromURL(image, data.media_type === "image" ? text : `${text}\n\n🎬 Vídeo: ${data.url}`);
    else await sendReply(`${text}\n\n🔗 ${data.url}`);
  },
};
