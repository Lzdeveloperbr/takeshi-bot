import { PREFIX } from "../../../config.js";
import { InvalidParameterError, WarningError } from "../../../errors/index.js";
import { getMarriage, getPrefix, saveMarriage } from "../../../utils/database.js";
import { onlyNumbers } from "../../../utils/index.js";
import { clearProposal, createProposal, getProposal, isBotId } from "../../../utils/marriage.js";
import { resolveTarget } from "../../../utils/mentions.js";

const tag = (memberId) => `@${onlyNumbers(memberId)}`;

export default {
  name: "casar",
  description: "Pede alguém do grupo em casamento. A pessoa responde com /aceitar ou /recusar (o pedido vale 5 minutos).",
  commands: ["casar", "pedir-em-casamento", "casa-comigo"],
  usage: `${PREFIX}casar @pessoa`,
  cooldownSeconds: 5,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ isGroup, remoteJid, userLid, fullArgs, isReply, replyLid, webMessage, socket, sendText, sendReply, sendReact }) => {
    if (!isGroup) {
      throw new WarningError("O casamento funciona dentro dos grupos.");
    }

    const prefix = getPrefix(remoteJid);
    const target = resolveTarget({ webMessage, fullArgs, isReply, replyLid, userLid });

    if (!target) {
      throw new InvalidParameterError(`Marque quem você quer pedir em casamento! Exemplo: ${prefix}casar @pessoa`);
    }

    if (target === userLid) {
      throw new WarningError("Se amar é importante, mas casar consigo mesmo não dá! 😅");
    }

    if (isBotId(target, socket)) {
      await sendReact("🤖");
      await sendReply("Fico lisonjeado, mas sou casado com o meu servidor. 🤖💔");
      return;
    }

    const myMarriage = getMarriage(remoteJid, userLid);

    if (myMarriage) {
      throw new WarningError(
        myMarriage.partner === target
          ? "Vocês já são casados! 💑"
          : `Você já é casado(a)! 😳 Para casar de novo, use ${prefix}divorciar primeiro.`,
      );
    }

    if (getMarriage(remoteJid, target)) {
      await sendText(`💔 ${tag(target)} já é casado(a)! Procure outra pessoa.`, [target]);
      return;
    }

    // A outra pessoa já tinha pedido você: vale como "aceito".
    const reverse = getProposal(remoteJid, userLid);

    if (reverse?.from === target) {
      clearProposal(remoteJid, userLid);
      saveMarriage(remoteJid, target, userLid);
      await sendReact("💒");
      await sendText(
        `💒 *VIVA OS NOIVOS!* 💒\n\n${tag(target)} 💍 ${tag(userLid)}\n\nOs dois se pediram ao mesmo tempo... é amor! 🎉💕\n_Veja com ${prefix}casamento_`,
        [target, userLid],
      );
      return;
    }

    const pending = getProposal(remoteJid, target);

    if (pending && pending.from !== userLid) {
      await sendText(`⏳ ${tag(target)} já tem um pedido de casamento esperando resposta. Tente daqui a pouco!`, [target]);
      return;
    }

    createProposal(remoteJid, userLid, target);

    await sendReact("💍");
    await sendText(
      `💍 ${tag(userLid)} está pedindo ${tag(target)} em casamento! 💕\n\n${tag(target)}, responda com:\n✅ *${prefix}aceitar*\n❌ *${prefix}recusar*\n\n_O pedido vale por 5 minutos._`,
      [userLid, target],
    );
  },
};
