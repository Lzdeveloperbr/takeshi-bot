import { PREFIX } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";

export function looksLikeBase64(text) {
  const clean = text.replace(/\s/g, "");
  if (clean.length < 4 || clean.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(clean)) return false;
  const decoded = Buffer.from(clean, "base64").toString("utf8");
  return !decoded.includes("�") && Buffer.from(decoded, "utf8").toString("base64") === clean;
}

export default {
  name: "base64",
  description: "Codifica texto em Base64 ou decodifica Base64 em texto.",
  commands: ["base64", "b64", "codificar"],
  usage: `${PREFIX}base64 olá mundo  |  ${PREFIX}base64 b2zDoSBtdW5kbw==`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, replyText, sendReply }) => {
    const text = (fullArgs?.trim() || replyText?.trim() || "").slice(0, 3000);

    if (!text) {
      throw new InvalidParameterError(`Envie um texto! Exemplo: ${PREFIX}base64 olá mundo`);
    }

    if (looksLikeBase64(text)) {
      await sendReply(`🔓 *Texto:*\n\n${Buffer.from(text.replace(/\s/g, ""), "base64").toString("utf8")}`);
      return;
    }

    await sendReply(`🔐 *Base64:*\n\n${Buffer.from(text, "utf8").toString("base64")}`);
  },
};
