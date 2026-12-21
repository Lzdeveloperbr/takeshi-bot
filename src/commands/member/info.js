/**
 * @author MRX
 */
import { PREFIX } from "../../config.js";
import { InvalidParameterError, WarningError } from "../../errors/index.js";
import { formatCommand, getCommandIndex } from "../../utils/index.js";
import { getPrefix } from "../../utils/database.js";

const WHO_CAN_USE = {
  owner: "👑 só o dono do bot",
  admin: "🛡️ admins do grupo",
  member: "👥 todo mundo",
};

export default {
  name: "info",
  description: "Mostra como usar um comando (funciona com qualquer nome ou atalho dele).",
  commands: ["info", "info-cmd", "info-comando", "info-command", "como-usar"],
  usage: `${PREFIX}info sticker`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ sendReply, sendSuccessReact, args, remoteJid }) => {
    const prefix = getPrefix(remoteJid);
    const wanted = formatCommand(String(args[0] || "").replace(/^[^a-zA-Z0-9]+/, ""));

    if (!wanted) {
      throw new InvalidParameterError(`Diga o nome do comando. Exemplo: ${prefix}info sticker`);
    }

    const index = await getCommandIndex();
    let found = index.get(wanted);

    // Sem o nome exato: o primeiro comando que começa com o que foi digitado.
    if (!found) {
      const key = [...index.keys()].find((name) => name.startsWith(wanted));
      found = key ? index.get(key) : null;
    }

    if (!found) {
      throw new WarningError(`Não achei o comando "${args[0]}". Veja a lista com ${prefix}menu ou procure com ${prefix}buscar ${args[0]}`);
    }

    const { command, type } = found;
    // Troca o prefixo padrão pelo do grupo só no começo dos comandos (links ficam intactos).
    const escaped = PREFIX.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const usage = String(command.usage || `${PREFIX}${command.name}`).replace(
      new RegExp(`(^|\\s|\\()${escaped}(?=[a-z0-9])`, "gim"),
      `$1${prefix}`,
    );
    const aliases = command.commands.filter((alias) => alias !== command.name).map((alias) => `${prefix}${alias}`);

    await sendSuccessReact();
    await sendReply(`📖 *${prefix}${command.name}*

${command.description || "Sem descrição."}

✍️ *Como usar:*
${usage}
${aliases.length ? `\n🔁 *Também funciona:* ${aliases.join(", ")}\n` : ""}
🔐 *Quem pode usar:* ${WHO_CAN_USE[type] || type}`);
  },
};
