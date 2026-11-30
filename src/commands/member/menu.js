import path from "node:path";
import { ASSETS_DIR, BOT_EMOJI, PREFIX } from "../../config.js";
import { findMenuSection, menuIndex, menuMessage, menuSections } from "../../menu.js";
import { getPrefix } from "../../utils/database.js";

export default {
  name: "menu",
  description: "Menu por categorias: /menu (lista), /menu jogos (uma categoria), /menu completo (tudo).",
  commands: ["menu", "help"],
  usage: `${PREFIX}menu | ${PREFIX}menu jogos | ${PREFIX}menu completo`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ args, remoteJid, socket, webMessage, sendReply, sendSuccessReact }) => {
    await sendSuccessReact();

    const choice = (args[0] || "").trim().toLowerCase();

    // /menu jogos, /menu economia...: só a categoria, em texto (rápido).
    if (choice && !["completo", "tudo", "full", "all"].includes(choice)) {
      const section = findMenuSection(remoteJid, choice);

      if (section) {
        await sendReply(`\n${section.text}`);
        return;
      }

      const prefix = getPrefix(remoteJid);
      const names = menuSections(remoteJid).map((s) => s.title.split(" ")[0].toLowerCase());
      await sendReply(`Categoria não encontrada. Use: ${names.map((n) => `${prefix}menu ${n}`).join(", ")}`);
      return;
    }

    const caption = choice ? menuMessage(remoteJid) : menuIndex(remoteJid);

    // Enviado pelo caminho do arquivo para o Baileys reaproveitar o upload
    // (o banner sobe uma vez só, os próximos /menu saem bem mais rápido).
    await socket.sendMessage(
      remoteJid,
      {
        image: { url: path.join(ASSETS_DIR, "images", "takeshi-bot.png") },
        caption: `${BOT_EMOJI} \n\n${caption}`,
      },
      { quoted: JSON.parse(JSON.stringify(webMessage)) },
    );
  },
};
