import { PREFIX } from "../../../config.js";
import { WarningError } from "../../../errors/index.js";
import { onlyNumbers } from "../../../utils/index.js";
import { clearProposal, getProposal } from "../../../utils/marriage.js";

const tag = (memberId) => `@${onlyNumbers(memberId)}`;

export default {
  name: "recusar",
  description: "Recusa o pedido de casamento que fizeram para você.",
  commands: ["recusar", "recuso", "recusar-pedido"],
  usage: `${PREFIX}recusar`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ isGroup, remoteJid, userLid, sendText, sendReact }) => {
    if (!isGroup) {
      throw new WarningError("O casamento funciona dentro dos grupos.");
    }

    const proposal = getProposal(remoteJid, userLid);

    if (!proposal) {
      throw new WarningError("Não tem nenhum pedido de casamento para você agora. 😅");
    }

    clearProposal(remoteJid, userLid);

    await sendReact("💔");
    await sendText(`💔 ${tag(userLid)} recusou o pedido de ${tag(proposal.from)}.\nFica para a próxima! 😢`, [userLid, proposal.from]);
  },
};
