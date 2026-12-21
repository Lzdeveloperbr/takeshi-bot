import { PREFIX } from "../../config.js";
import { getPrefix } from "../../utils/database.js";
import { InvalidParameterError } from "../../errors/index.js";
import { getWarnLimit, setWarnLimit } from "../../utils/warnSystem.js";

export default {
  name: "limite-advertencias",
  description: "Define quantas advertências tiram um membro do grupo (de 1 a 10; padrão: 3).",
  commands: ["limite-advertencias", "limite-warn", "warn-limit", "limite-advt"],
  usage: `${PREFIX}limite-advertencias 3`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, remoteJid, sendReply, sendSuccessReact }) => {
    const value = Number(String(fullArgs).trim());

    if (!fullArgs.trim()) {
      await sendReply(`📊 Limite atual: *${getWarnLimit(remoteJid)}* advertências.\n\nPara mudar: ${getPrefix(remoteJid)}limite-advertencias 5`);
      return;
    }

    if (!Number.isInteger(value) || value < 1 || value > 10) {
      throw new InvalidParameterError("Informe um número de 1 a 10.");
    }

    const limit = setWarnLimit(remoteJid, value);
    await sendSuccessReact();
    await sendReply(`✅ Agora quem chegar a *${limit}* advertência(s) é removido do grupo.`);
  },
};
