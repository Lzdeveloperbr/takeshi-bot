import { PREFIX } from "../../config.js";
import { InvalidParameterError, WarningError } from "../../errors/index.js";
import { menuEntries } from "../../menu.js";
import { getPrefix } from "../../utils/database.js";
import { formatCommand, getCommandIndex } from "../../utils/index.js";

const MAX_RESULTS = 15;

/** Palavras que não ajudam a achar comando nenhum. */
const STOPWORDS = new Set([
  "a", "o", "as", "os", "e", "de", "da", "do", "das", "dos", "um", "uma", "para", "pra", "com",
  "que", "no", "na", "em", "por", "como", "fazer", "faz", "comando", "comandos", "bot", "quero", "eu",
]);

const TYPE_BADGE = { owner: " 👑", admin: " 🛡️", member: "" };

const normalize = (text) =>
  String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Palavras que as pessoas usam no lugar das que estão nas descrições. */
const SYNONYMS = {
  baixar: ["download", "baixa", "baixo"],
  baixa: ["download", "baixar"],
  download: ["baixar", "baixa"],
  musica: ["audio", "mp3", "som"],
  som: ["audio", "musica"],
  audio: ["musica", "som"],
  video: ["mp4", "clipe"],
  foto: ["imagem", "image", "img"],
  imagem: ["foto", "image", "img"],
  figurinha: ["sticker", "fig"],
  sticker: ["figurinha", "fig"],
  apagar: ["deletar", "excluir"],
  deletar: ["apagar", "excluir"],
  expulsar: ["banir", "ban"],
  banir: ["expulsar", "ban"],
  marcar: ["mencionar"],
  dinheiro: ["moedas", "moeda", "coins"],
  traduzir: ["traducao", "tradutor"],
};

/**
 * "figurinhas" também acha "figurinha", e "baixar" também acha "download".
 * Retorna [palavra, éSinônimo].
 */
const variants = (word) => {
  const base = word.length > 4 ? word.replace(/s$/, "") : word;
  const own = [...new Set([word, base])];
  const synonyms = [...new Set([...(SYNONYMS[word] || []), ...(SYNONYMS[base] || [])])].filter(
    (synonym) => !own.includes(synonym),
  );
  return [...own.map((variant) => [variant, false]), ...synonyms.map((variant) => [variant, true])];
};

/**
 * Procura nos itens do menu (nome do comando, descrição curta, apelidos e
 * descrição completa do comando). Retorna os itens do menu mais parecidos.
 */
export async function searchCommands(query) {
  const allWords = normalize(query).split(" ").filter(Boolean);
  const words = allWords.filter((word) => !STOPWORDS.has(word));
  const searchWords = words.length ? words : allWords;

  if (!searchWords.length) return [];

  const index = await getCommandIndex();
  const results = [];
  const seenModules = new Set();

  for (const entry of menuEntries()) {
    const found = index.get(formatCommand(entry.command));
    if (!found) continue;

    const { command, type } = found;
    const name = formatCommand(entry.command);
    const aliases = command.commands.map(formatCommand);
    const shortDescription = normalize(entry.description);
    const longDescription = normalize(command.description);
    const category = normalize(entry.category);
    const categoryWords = (entry.categoryWords || []).map(normalize);

    let score = 0;
    let entryLevel = false;
    let allMatched = true;

    for (const word of searchWords) {
      let best = 0;

      for (const [variant, isSynonym] of variants(word)) {
        const compact = variant.replace(/ /g, "");

        if (isSynonym) {
          // Sinônimo só vale se bater certinho, pra não trazer lixo
          // ("ban" não pode achar "bandeira").
          if (name === compact) { best = Math.max(best, 8); entryLevel = true; }
          if (` ${shortDescription} `.includes(` ${variant} `)) { best = Math.max(best, 3); entryLevel = true; }
          if (aliases.includes(compact)) best = Math.max(best, 5);
          if (` ${longDescription} `.includes(` ${variant} `)) best = Math.max(best, 2);
          if (categoryWords.includes(variant)) best = Math.max(best, 1);
          continue;
        }

        if (name === compact) { best = Math.max(best, 10); entryLevel = true; }
        else if (name.startsWith(compact)) { best = Math.max(best, 7); entryLevel = true; }
        else if (name.includes(compact) && compact.length >= 3) { best = Math.max(best, 5); entryLevel = true; }

        if (` ${shortDescription} `.includes(` ${variant}`)) { best = Math.max(best, 4); entryLevel = true; }
        if (aliases.includes(compact)) best = Math.max(best, 6);
        else if (compact.length >= 3 && aliases.some((alias) => alias.startsWith(compact))) best = Math.max(best, 3);
        if (` ${longDescription} `.includes(` ${variant}`)) best = Math.max(best, 2);
        if (category.includes(variant) || categoryWords.includes(variant)) best = Math.max(best, 1);
      }

      if (!best) allMatched = false;
      score += best;
    }

    if (!allMatched || !score) continue;

    // Vários itens do mesmo comando (os efeitos de áudio, por exemplo) só
    // entram todos se o próprio item combinar com a busca.
    if (!entryLevel) {
      if (seenModules.has(command.name)) continue;
      seenModules.add(command.name);
    }

    results.push({ ...entry, type, score });
  }

  return results.sort((a, b) => b.score - a.score).slice(0, MAX_RESULTS);
}

export default {
  name: "buscar",
  description: "Procura comandos pelo nome ou pelo que eles fazem (ex.: buscar figurinha).",
  commands: ["buscar", "buscar-cmd", "procurar", "procurar-cmd", "achar-comando"],
  usage: `${PREFIX}buscar figurinha | ${PREFIX}buscar baixar música | ${PREFIX}buscar advertência`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, remoteJid, sendReply, sendReact }) => {
    const prefix = getPrefix(remoteJid);
    const query = String(fullArgs || "").trim();

    if (!query) {
      throw new InvalidParameterError(`Diga o que procura. Exemplos:\n${prefix}buscar figurinha\n${prefix}buscar baixar música\n${prefix}buscar advertência`);
    }

    const results = await searchCommands(query);

    if (!results.length) {
      throw new WarningError(`Não achei nenhum comando para "${query}". 😕\nVeja todas as categorias com ${prefix}menu`);
    }

    const lines = results.map(({ usage, description, emoji, type }) => {
      const [command, ...rest] = usage.split(" ");
      const args = rest.length ? ` _${rest.join(" ")}_` : "";
      return `${emoji} *${prefix}${command}*${args} — ${description}${TYPE_BADGE[type] || ""}`;
    });

    const legend = results.some((r) => r.type !== "member") ? "\n🛡️ = só admins  •  👑 = só o dono" : "";

    await sendReact("🔎");
    await sendReply(`🔎 *Resultados para "${query}"* (${results.length})

${lines.join("\n")}
${legend}
💡 *${prefix}info comando* mostra como usar.`);
  },
};
