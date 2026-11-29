import { PREFIX } from "../../../config.js";
import { InvalidParameterError, WarningError } from "../../../errors/index.js";
import { formatCoins, moveToBank, parseAmount } from "../../../utils/economy.js";
import { getWallet } from "../../../utils/database.js";

export default {
  name: "depositar",
  description: "Guarda moedas no banco (lá ninguém consegue roubar).",
  commands: ["depositar", "guardar", "deposit", "dep"],
  usage: `${PREFIX}depositar 100  (ou ${PREFIX}depositar tudo)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ isGroup, remoteJid, userLid, args, sendReply }) => {
    if (!isGroup) {
      throw new WarningError("A economia funciona dentro dos grupos.");
    }

    const wallet = getWallet(remoteJid, userLid);
    const available = "deposit" === "deposit" ? wallet.coins : wallet.bank;
    const amount = parseAmount(args[0], available);

    if (!amount) {
      throw new InvalidParameterError(`Diga quanto! Exemplo: ${PREFIX}depositar 100 ou ${PREFIX}depositar tudo`);
    }

    const result = moveToBank(remoteJid, userLid, amount, "deposit");

    if (!result.ok) {
      throw new WarningError(`Você só tem ${formatCoins(result.available)} na carteira.`);
    }

    await sendReply(
      `✅ ${formatCoins(amount)} guardadas no banco 🏦\n\n👛 Carteira: ${formatCoins(result.coins)}\n🏦 Banco: ${formatCoins(result.bank)}`,
    );
  },
};
