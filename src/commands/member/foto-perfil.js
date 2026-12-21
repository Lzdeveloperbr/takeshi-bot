import { PREFIX } from "../../config.js";
import { WarningError } from "../../errors/index.js";
import { onlyNumbers } from "../../utils/index.js";
import { resolveTarget } from "../../utils/mentions.js";

export default {
  name: "foto-perfil",
  description: "Mostra a foto de perfil de alguém (marque, responda ou deixe vazio para ver a sua).",
  commands: ["foto-perfil", "fotoperfil", "foto-de-perfil", "pp", "avatar"],
  usage: `${PREFIX}foto-perfil @membro | ${PREFIX}foto-perfil (respondendo alguém) | ${PREFIX}foto-perfil (a sua)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, isReply, replyLid, userLid, webMessage, socket, remoteJid, sendReact }) => {
    const target = resolveTarget({ webMessage, fullArgs, isReply, replyLid, userLid }) || userLid;

    let url;
    try {
      url = await socket.profilePictureUrl(target, "image");
    } catch {
      url = null;
    }

    if (!url) {
      throw new WarningError(
        target === userLid
          ? "Você não tem foto de perfil, ou ela não está visível para o bot. 🙈"
          : "Essa pessoa não tem foto de perfil, ou ela não está visível para o bot. 🙈",
      );
    }

    await sendReact("📸");
    await socket.sendMessage(
      remoteJid,
      {
        image: { url },
        caption: `📸 Foto de perfil de @${onlyNumbers(target)}`,
        mentions: [target],
      },
      { quoted: JSON.parse(JSON.stringify(webMessage)) },
    );
  },
};
