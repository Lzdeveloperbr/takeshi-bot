import { PREFIX } from "../../../config.js";
import { WarningError } from "../../../errors/index.js";
import { getMarriage, getPrefix, saveMarriage } from "../../../utils/database.js";
import { onlyNumbers } from "../../../utils/index.js";
import { clearProposal, getProposal } from "../../../utils/marriage.js";

const tag = (memberId) => `@${onlyNumbers(memberId)}`;

export default {
  name: "aceitar",
  description: "Aceita o pedido de casamento que fizeram para você.",
  commands: ["aceitar", "aceito", "aceitar-pedido"],
  usage: `${PREFIX}aceitar`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ isGroup, remoteJid, userLid, sendText, sendReact }) => {
    if (!isGroup) {
      throw new WarningError("O casamento funciona dentro dos grupos.");
    }

    const prefix = getPrefix(remoteJid);
    const proposal = getProposal(remoteJid, userLid);

    if (!proposal) {
      throw new WarningError(`Ninguém te pediu em casamento agora (ou o pedido expirou). 💔\nPeça alguém com ${prefix}casar @pessoa`);
    }

    clearProposal(remoteJid, userLid);

    const { from } = proposal;

    if (getMarriage(remoteJid, from) || getMarriage(remoteJid, userLid)) {
      await sendText(`😬 Tarde demais: alguém já casou enquanto o pedido de ${tag(from)} esperava resposta.`, [from]);
      return;
    }

    saveMarriage(remoteJid, from, userLid);

    await sendReact("💒");
    await sendText(
      `💒 *VIVA OS NOIVOS!* 💒\n\n${tag(from)} 💍 ${tag(userLid)}\n\nAgora estão oficialmente casados! 🎉💕\n_Veja com ${prefix}casamento • lista de casais: ${prefix}casais_`,
      [from, userLid],
    );
  },
};
