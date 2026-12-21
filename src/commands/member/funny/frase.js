import { randomInt } from "node:crypto";
import { PREFIX } from "../../../config.js";
import { FRASES } from "../../../data/jogos.js";

export default {
  name: "frase",
  description: "Manda uma frase para pensar (ou para mandar de status).",
  commands: ["frase", "frases", "reflexao", "pensamento"],
  usage: `${PREFIX}frase`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ sendReply, sendReact }) => {
    await sendReact("💭");
    await sendReply(`💭 _${FRASES[randomInt(FRASES.length)]}_`);
  },
};
