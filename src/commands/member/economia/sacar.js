import { PREFIX } from "../../../config.js";
import { InvalidParameterError, WarningError } from "../../../errors/index.js";
import { formatCoins, moveToBank, parseAmount } from "../../../utils/economy.js";
import { getWallet } from "../../../utils/database.js";

export default {
  name: "sacar",
  description: "Tira moedas do banco para a carteira.",
  commands: ["sacar", "retirar", "withdraw"],
  usage: `${PREFIX}sacar 100  (ou ${PREFIX}sacar tudo)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ isGroup, remoteJid, userLid, args, sendReply }) => {
    if (!isGroup) {
      throw new WarningError("A economia funciona dentro dos grupos.");
    }

    const wallet = getWallet(remoteJid, userLid);
    const available = "withdraw" === "deposit" ? wallet.coins : wallet.bank;
    const amount = parseAmount(args[0], available);

    if (!amount) {
      throw new InvalidParameterError(`Diga quanto! Exemplo: ${PREFIX}sacar 100 ou ${PREFIX}sacar tudo`);
    }

    const result = moveToBank(remoteJid, userLid, amount, "withdraw");

    if (!result.ok) {
      throw new WarningError(`Você só tem ${formatCoins(result.available)} no banco.`);
    }

    await sendReply(
      `✅ ${formatCoins(amount)} sacadas para a carteira 👛\n\n👛 Carteira: ${formatCoins(result.coins)}\n🏦 Banco: ${formatCoins(result.bank)}`,
    );
  },
};
