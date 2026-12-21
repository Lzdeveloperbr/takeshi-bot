import path from "node:path";
import { ASSETS_DIR, PREFIX } from "../../config.js";
import { findMenuSection, isFullMenuChoice, menuIndex, menuMessage, menuSections } from "../../menu.js";
import { getPrefix } from "../../utils/database.js";

export default {
  name: "menu",
  description: "Menu por categorias: /menu (lista), /menu jogos (uma categoria), /menu completo (tudo).",
  commands: ["menu", "help", "ajuda"],
  usage: `${PREFIX}menu | ${PREFIX}menu jogos | ${PREFIX}menu completo`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ args, fullArgs, remoteJid, socket, webMessage, sendReply, sendSuccessReact }) => {
    await sendSuccessReact();

    const choice = String(fullArgs || args?.[0] || "").trim();
    const name = webMessage?.pushName;

    // /menu jogos, /menu economia...: só a categoria, em texto (rápido).
    if (choice && !isFullMenuChoice(choice)) {
      const section = findMenuSection(remoteJid, choice);

      if (section) {
        await sendReply(section.text);
        return;
      }

      const prefix = getPrefix(remoteJid);
      const options = menuSections(remoteJid)
        .map((s) => `${s.emoji} ${prefix}menu ${s.word}`)
        .join("\n");
      await sendReply(`Categoria não encontrada. 😕\n\nEscolha uma destas:\n${options}\n\n🔎 Procurando um comando? Use *${prefix}buscar ${choice}*`);
      return;
    }

    const caption = choice ? menuMessage(remoteJid, { name }) : menuIndex(remoteJid, { name });

    // Enviado pelo caminho do arquivo para o Baileys reaproveitar o upload
    // (o banner sobe uma vez só, os próximos /menu saem bem mais rápido).
    await socket.sendMessage(
      remoteJid,
      {
        image: { url: path.join(ASSETS_DIR, "images", "takeshi-bot.png") },
        caption,
      },
      { quoted: JSON.parse(JSON.stringify(webMessage)) },
    );
  },
};
