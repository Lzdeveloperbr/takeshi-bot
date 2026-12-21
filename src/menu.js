/**
 * Menu do bot.
 *
 * Tudo sai da lista MENU_CATEGORIES: o índice (/menu), cada categoria
 * (/menu jogos), o menu completo (/menu completo) e a busca (/buscar).
 * Para mudar o menu, edite só a lista: cada item é
 * ["comando argumentos", "descrição curta"].
 *
 * @author Dev Gui
 */
import pkg from "../package.json" with { type: "json" };
import { BOT_NAME } from "./config.js";
import { getPrefix } from "./utils/database.js";
import { listButton, quickReply } from "./utils/buttons.js";
import { readMore } from "./utils/index.js";

const TIMEZONE = process.env.BOT_TIMEZONE || "America/Sao_Paulo";

export const MENU_CATEGORIES = [
  {
    title: "FIGURINHAS",
    emoji: "🖼️",
    word: "figurinhas",
    aliases: ["figu", "figus", "figurinha", "sticker", "stickers"],
    items: [
      ["sticker", "imagem ou vídeo vira figurinha"],
      ["som", "figurinha com som"],
      ["attp texto", "figurinha de texto animada"],
      ["ttp texto", "figurinha de texto"],
      ["brat texto", "figurinha estilo brat"],
      ["bratvid texto", "brat animada"],
      ["rename pacote / autor", "troca o nome da figurinha"],
      ["to-image", "figurinha vira imagem"],
      ["to-gif", "figurinha animada vira GIF"],
      ["removebg", "tira o fundo da imagem"],
    ],
  },
  {
    title: "DOWNLOADS",
    emoji: "⬇️",
    word: "downloads",
    aliases: ["baixar", "download", "musica", "musicas", "youtube", "yt"],
    items: [
      ["play nome", "música pelo nome"],
      ["play-video nome", "vídeo pelo nome"],
      ["yt-search nome", "pesquisa no YouTube"],
      ["yt-mp3 link", "áudio de um link do YouTube"],
      ["yt-mp4 link", "vídeo de um link do YouTube"],
      ["mp3", "vídeo vira áudio MP3"],
      ["baixar link", "vídeo de quase qualquer site"],
      ["baixar-audio link", "áudio de quase qualquer site"],
      ["tik-tok link", "vídeo do TikTok"],
      ["tik-tok-audio link", "áudio do TikTok"],
      ["instagram link", "vídeo ou reels do Instagram"],
      ["facebook link", "vídeo do Facebook"],
      ["xtwitter link", "vídeo ou foto do X (Twitter)"],
      ["pinterest nome", "imagens do Pinterest"],
    ],
  },
  {
    title: "EFEITOS DE ÁUDIO",
    emoji: "🎛️",
    word: "efeitos",
    aliases: ["efeito", "audio", "audios"],
    hint: "Responda a um áudio ou vídeo com o comando.",
    items: [
      ["grave", "reforça o grave"],
      ["graveforte", "grave estourado"],
      ["lento", "deixa mais lento"],
      ["rapido", "deixa mais rápido"],
      ["nightcore", "rápido e agudo"],
      ["vaporwave", "lento e grave"],
      ["8d", "som girando (use fone)"],
      ["eco", "adiciona eco"],
      ["reverb", "efeito de salão"],
      ["esquilo", "voz fininha"],
      ["grossa", "voz grossa"],
      ["robo", "voz de robô"],
      ["radio", "som de rádio antigo"],
      ["abafado", "som abafado"],
      ["alto", "aumenta o volume"],
      ["reverso-audio", "áudio ao contrário"],
    ],
  },
  {
    title: "IA",
    emoji: "🤖",
    word: "ia",
    aliases: ["ai", "inteligencia", "inteligenciaartificial", "chat"],
    items: [
      ["gemini pergunta", "conversa com o Gemini"],
      ["gpt pergunta", "conversa com o GPT-5 Mini"],
      ["deepseek pergunta", "conversa com o DeepSeek"],
      ["flux descrição", "cria uma imagem"],
      ["ia-sticker descrição", "cria uma figurinha"],
      ["tts texto", "transforma texto em voz"],
      ["transcrever", "transforma áudio em texto"],
      ["suporte dúvida", "tira dúvidas sobre o bot"],
    ],
  },
  {
    title: "JOGOS",
    emoji: "🎮",
    word: "jogos",
    aliases: ["jogo", "game", "games"],
    items: [
      ["quiz", "pergunta valendo ponto"],
      ["r resposta", "responde o quiz"],
      ["termo", "adivinhe a palavra de 5 letras"],
      ["anagrama", "desembaralhe a palavra"],
      ["matematica", "conta rápida valendo moedas"],
      ["bandeira", "de que país é a bandeira?"],
      ["charada", "o que é, o que é?"],
      ["forca", "jogo da forca"],
      ["adivinhar", "adivinhe o número"],
      ["chute número", "chute no adivinhar"],
      ["velha @membro", "jogo da velha"],
      ["ppt pedra", "pedra, papel e tesoura"],
      ["dado", "joga um dado"],
      ["moeda", "cara ou coroa"],
      ["rolar 2d6", "dados de RPG"],
      ["placar", "ranking dos jogos"],
    ],
  },
  {
    title: "BRINCADEIRAS",
    emoji: "😂",
    word: "brincadeiras",
    aliases: ["brincadeira", "diversao", "zoeira", "fun"],
    items: [
      ["piada", "conta uma piada"],
      ["cantada @membro", "manda uma cantada"],
      ["curiosidade", "fato curioso"],
      ["frase", "frase para pensar"],
      ["biscoito", "biscoito da sorte do dia"],
      ["pergunta pergunta", "bola 8 mágica"],
      ["chance algo", "chance de acontecer"],
      ["escolher a / b", "escolhe por você"],
      ["ship @a @b", "compatibilidade do casal"],
      ["casal-do-dia", "sorteia o casal do dia"],
      ["top5 tema", "top 5 do grupo"],
      ["vd", "verdade ou desafio"],
      ["eu-nunca", "jogo do eu nunca"],
      ["abracar @membro", "abraça alguém"],
      ["beijar @membro", "beija alguém"],
      ["jantar @membro", "chama para jantar"],
      ["tapa @membro", "dá um tapa"],
      ["socar @membro", "dá um soco"],
      ["lutar @membro", "briga com alguém"],
      ["matar @membro", "\"mata\" alguém"],
      ["gato", "foto de gato"],
      ["cachorro", "foto de cachorro"],
      ["pokemon", "Pokémon aleatório"],
      ["menu18", "+18 em texto (se liberado)"],
    ],
  },
  {
    title: "CASAMENTO",
    emoji: "💍",
    word: "casamento",
    aliases: ["casar", "casais", "amor", "namoro"],
    items: [
      ["casar @membro", "pede em casamento"],
      ["aceitar", "aceita o pedido"],
      ["recusar", "recusa o pedido"],
      ["casamento @membro", "com quem está casado"],
      ["casais", "todos os casais do grupo"],
      ["divorciar", "termina o casamento"],
    ],
  },
  {
    title: "ECONOMIA",
    emoji: "💰",
    word: "economia",
    aliases: ["moedas", "dinheiro", "money", "grana"],
    items: [
      ["diario", "moedas grátis do dia"],
      ["trabalhar", "ganha moedas (1x por hora)"],
      ["pescar", "pesca e vende o peixe"],
      ["crime", "arrisca um crime por moedas"],
      ["carteira", "suas moedas"],
      ["depositar valor", "guarda no banco"],
      ["sacar valor", "tira do banco"],
      ["pix @membro valor", "transfere moedas"],
      ["apostar valor", "dobra ou perde"],
      ["cassino valor", "caça-níquel"],
      ["roleta valor", "roleta-russa"],
      ["roubar @membro", "tenta roubar alguém"],
      ["rifa", "compra bilhete da rifa"],
      ["ricos", "mais ricos do grupo"],
    ],
  },
  {
    title: "UTILIDADES",
    emoji: "🧰",
    word: "utilidades",
    aliases: ["utilidade", "util", "ferramentas"],
    items: [
      ["calc 2+2", "calculadora"],
      ["converter 10 km mi", "converte medidas"],
      ["hora cidade", "que horas são no mundo"],
      ["clima cidade", "previsão do tempo"],
      ["cotacao", "dólar, euro e bitcoin"],
      ["traduzir texto", "traduz textos"],
      ["wiki assunto", "resumo da Wikipédia"],
      ["lembrete 10m texto", "te lembra depois"],
      ["enquete pergunta / a / b", "cria uma votação"],
      ["sorteio", "sorteia membros"],
      ["aleatorio 1 100", "número aleatório"],
      ["qrcode texto", "gera um QR Code"],
      ["encurtar link", "encurta um link"],
      ["gerar-link", "imagem vira link"],
      ["senha", "gera senha forte"],
      ["dias-ate 25/12", "dias até uma data"],
      ["idade 01/01/2000", "calcula a idade"],
      ["signo 01/01", "descobre o signo"],
      ["imc 70 1.75", "calcula o IMC"],
      ["kcal", "calorias por dia"],
      ["cor azul", "mostra uma cor"],
      ["contar texto", "conta letras e palavras"],
      ["base64 texto", "codifica e decodifica"],
    ],
  },
  {
    title: "TEXTO",
    emoji: "🔤",
    word: "texto",
    aliases: ["textos", "fontes", "letras"],
    items: [
      ["fonte texto", "texto em fontes estilosas"],
      ["letra música", "letra de música"],
      ["morse texto", "código Morse"],
      ["binario texto", "texto em binário"],
      ["reverso texto", "texto ao contrário"],
      ["fake-chat @membro / texto", "citação falsa"],
    ],
  },
  {
    title: "CONSULTAS",
    emoji: "🔎",
    word: "consultas",
    aliases: ["consulta", "pesquisa", "pesquisas"],
    items: [
      ["cep 01001000", "endereço pelo CEP"],
      ["ddd 11", "cidades de um DDD"],
      ["cnpj número", "dados públicos de empresa"],
      ["banco 001", "banco pelo código"],
      ["cripto", "preço das criptomoedas"],
      ["taxas", "Selic, CDI e IPCA"],
      ["feriados", "feriados do ano"],
      ["isbn número", "livro pelo ISBN"],
      ["dominio nome.com.br", "domínio .br está livre?"],
      ["nasa", "foto do espaço do dia"],
    ],
  },
  {
    title: "EDIÇÃO DE IMAGEM",
    emoji: "🎨",
    word: "imagem",
    aliases: ["imagens", "canvas", "montagem", "montagens", "edicao", "foto", "fotos"],
    hint: "Mande ou responda a uma imagem com o comando.",
    items: [
      ["contraste", "melhora a imagem"],
      ["blur", "embaça"],
      ["gray", "preto e branco"],
      ["inverter", "inverte as cores"],
      ["espelhar", "espelha"],
      ["pixel", "vira pixel art"],
      ["cadeia", "atrás das grades"],
      ["rip", "lápide de cemitério"],
      ["bolsonaro", "montagem do Bolsonaro"],
    ],
  },
  {
    title: "GRUPO E BOT",
    emoji: "ℹ️",
    word: "grupo",
    aliases: ["bot", "principal", "geral", "info", "informacoes"],
    items: [
      ["info comando", "como usar um comando"],
      ["buscar palavra", "acha um comando"],
      ["painel", "menu com botões"],
      ["ping", "o bot está online?"],
      ["status", "saúde do bot"],
      ["grupo", "dados do grupo"],
      ["regras", "regras do grupo"],
      ["admins", "chama os admins"],
      ["rank", "quem mais conversa"],
      ["nivel", "seu nível no grupo"],
      ["perfil @membro", "perfil de alguém"],
      ["foto-perfil @membro", "foto de perfil de alguém"],
      ["niver 25/12", "cadastra seu aniversário"],
      ["aniversariantes", "próximos aniversários"],
      ["meu-lid", "mostra seu LID"],
      ["afk motivo", "avisa que você está ausente"],
      ["report texto", "fala com o dono do bot"],
      ["exemplos", "exemplos para programadores"],
      ["raw-message", "dados da mensagem (programadores)"],
    ],
  },
  {
    title: "ADMINS",
    emoji: "🛡️",
    word: "admins",
    aliases: ["adm", "adms", "administrador", "administracao", "gerenciar", "moderacao"],
    hint: "Só administradores do grupo podem usar.",
    items: [
      ["ban @membro", "remove do grupo"],
      ["add número", "adiciona pelo número"],
      ["promover @membro", "dá admin"],
      ["rebaixar @membro", "tira o admin"],
      ["aprovar", "aceita pedidos de entrada"],
      ["warn @membro motivo", "dá uma advertência"],
      ["unwarn @membro", "tira uma advertência"],
      ["reativar-advt @membro", "devolve uma advertência"],
      ["advertencias", "quem tem advertências"],
      ["limite-advertencias 3", "limite de advertências"],
      ["mute @membro", "silencia um membro"],
      ["unmute @membro", "tira o silêncio"],
      ["blacklist @membro", "lista negra"],
      ["unblacklist @membro", "tira da lista negra"],
      ["hidetag texto", "marca todo mundo"],
      ["delete", "apaga a mensagem respondida"],
      ["limpar-chat", "limpa o chat"],
      ["abrir", "abre o grupo"],
      ["fechar", "fecha o grupo"],
      ["horario-grupo 23:00 08:00", "abre e fecha sozinho"],
      ["link-grupo", "link do grupo"],
      ["revogar-link", "gera um link novo"],
      ["set-name nome", "muda o nome do grupo"],
      ["set-desc texto", "muda a descrição"],
      ["set-foto", "muda a foto do grupo"],
      ["set-regras texto", "define as regras"],
      ["welcome 1/0", "boas-vindas"],
      ["set-boasvindas texto", "texto de boas-vindas"],
      ["exit 1/0", "aviso de quem sai"],
      ["set-saida texto", "texto de saída"],
      ["agendar 10m texto", "agenda uma mensagem"],
      ["mensagem-diaria", "mensagem todo dia"],
      ["inativos", "quem não fala"],
      ["reset-rank", "zera o ranking"],
      ["sortear-rifa", "sorteia a rifa"],
      ["revelar", "abre visualização única"],
      ["desativar-cmd comando", "bloqueia um comando"],
      ["ativar-cmd comando", "libera um comando"],
      ["cmds-desativados", "comandos bloqueados"],
      ["add-auto-responder a / b", "cria resposta automática"],
      ["list-auto-responder", "lista as respostas"],
      ["delete-auto-responder id", "apaga uma resposta"],
      ["block-wpp número", "bloqueia no WhatsApp do bot"],
      ["saldo", "saldo da Spider X API"],
    ],
  },
  {
    title: "PROTEÇÕES",
    emoji: "🔒",
    word: "protecoes",
    aliases: ["protecao", "anti", "antis", "seguranca", "defesa"],
    hint: "Use 1 para ligar e 0 para desligar.",
    items: [
      ["anti-link 1/0", "apaga links"],
      ["anti-flood 1/0", "segura quem floda"],
      ["anti-palavra 1/0", "apaga palavras proibidas"],
      ["add-palavra palavra", "proíbe uma palavra"],
      ["del-palavra palavra", "libera uma palavra"],
      ["palavras", "lista as proibidas"],
      ["anti-call 1/0", "remove quem liga"],
      ["anti-payment 1/0", "barra golpe de pagamento"],
      ["anti-status-grupo 1/0", "status marcando o grupo"],
      ["anti-audio 1/0", "apaga áudios"],
      ["anti-image 1/0", "apaga imagens"],
      ["anti-video 1/0", "apaga vídeos"],
      ["anti-sticker 1/0", "apaga figurinhas"],
      ["anti-lottie-sticker 1/0", "apaga figurinhas lottie"],
      ["anti-document 1/0", "apaga documentos"],
      ["anti-event 1/0", "apaga eventos"],
      ["anti-product 1/0", "apaga produtos"],
      ["only-admin 1/0", "só admins usam o bot"],
      ["auto-responder 1/0", "respostas automáticas"],
      ["auto-download 1/0", "baixa links sozinho"],
      ["auto-sticker 1/0", "figurinha automática"],
      ["modo18 1/0", "libera o +18 em texto"],
    ],
  },
  {
    title: "DONO",
    emoji: "👑",
    word: "dono",
    aliases: ["owner", "criador"],
    hint: "Só o dono do bot pode usar.",
    items: [
      ["on", "liga o bot no grupo"],
      ["off", "desliga o bot no grupo"],
      ["grupos", "grupos em que o bot está"],
      ["bc texto", "aviso para todos os grupos"],
      ["backup", "backup dos dados no privado"],
      ["diagnostico", "saúde técnica do bot"],
      ["dar-moedas @membro valor", "dá ou tira moedas"],
      ["set-prefix !", "muda o prefixo"],
      ["set-menu-image", "troca a foto do menu"],
      ["set-spider-api-token token", "token da Spider X API"],
      ["get-group-id", "ID do grupo"],
      ["exec comando", "roda comando no terminal"],
    ],
  },
];

const FULL_MENU_WORDS = ["completo", "tudo", "full", "all", "todos"];

export const normalizeName = (text) =>
  String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");

// Transforma "warn @membro motivo" em: *(prefixo)warn* _@membro motivo_
function formatItem(prefix, [usage, description]) {
  const [command, ...rest] = usage.split(" ");
  const args = rest.length ? ` _${rest.join(" ")}_` : "";
  return `• *${prefix}${command}*${args} — ${description}`;
}

function sectionText(prefix, category) {
  const hint = category.hint ? `_${category.hint}_\n` : "";
  const firstCommand = category.items[0][0].split(" ")[0];

  return `${category.emoji} *${category.title}* — ${category.items.length} comandos
${hint}━━━━━━━━━━━━━━━━━
${category.items.map((item) => formatItem(prefix, item)).join("\n")}
━━━━━━━━━━━━━━━━━
💡 *${prefix}info ${firstCommand}* mostra como usar qualquer comando.
↩️ *${prefix}menu* volta para as categorias.`;
}

/** Seções do menu: [{ key, title, emoji, word, text, count, items }]. */
export function menuSections(groupJid) {
  const prefix = getPrefix(groupJid);

  return MENU_CATEGORIES.map((category) => ({
    key: normalizeName(category.title),
    title: category.title,
    emoji: category.emoji,
    word: category.word,
    aliases: category.aliases || [],
    items: category.items,
    count: category.items.length,
    text: sectionText(prefix, category),
  }));
}

/** Acha a seção pelo nome ou apelido (aceita só o começo: "efeitos", "admin"...). */
export function findMenuSection(groupJid, name) {
  const wanted = normalizeName(name);
  if (!wanted) return null;

  const sections = menuSections(groupJid);
  const mainNames = (section) => [section.key, normalizeName(section.word)];
  const names = (section) => [...mainNames(section), ...section.aliases.map(normalizeName)];

  return (
    // 1º nome exato, 2º começo do nome principal, 3º começo de um apelido,
    // 4º o que foi digitado começa com um nome ("jogoss" -> jogos).
    sections.find((section) => names(section).includes(wanted)) ||
    sections.find((section) => mainNames(section).some((n) => n.startsWith(wanted))) ||
    sections.find((section) => section.aliases.some((alias) => normalizeName(alias).startsWith(wanted))) ||
    sections.find((section) => names(section).some((n) => n.length >= 2 && wanted.startsWith(n))) ||
    null
  );
}

/** Todos os itens do menu: [{ command, usage, description, category, categoryWords, emoji }]. */
export function menuEntries() {
  return MENU_CATEGORIES.flatMap((category) =>
    category.items.map(([usage, description]) => ({
      command: usage.split(" ")[0],
      usage,
      description,
      category: category.title,
      categoryWords: [category.word, ...category.aliases],
      emoji: category.emoji,
    })),
  );
}

export const isFullMenuChoice = (choice) => FULL_MENU_WORDS.includes(normalizeName(choice));

function partOfDay(date) {
  let hour;
  try {
    hour = Number(
      new Intl.DateTimeFormat("pt-BR", { timeZone: TIMEZONE, hour: "numeric", hourCycle: "h23" }).format(date),
    );
  } catch {
    hour = date.getHours();
  }

  if (hour >= 5 && hour < 12) return { greeting: "Bom dia", emoji: "🌅" };
  if (hour >= 12 && hour < 18) return { greeting: "Boa tarde", emoji: "☀️" };
  return { greeting: "Boa noite", emoji: "🌙" };
}

function formatDateTime(date) {
  try {
    return {
      day: date.toLocaleDateString("pt-BR", { timeZone: TIMEZONE }),
      time: date.toLocaleTimeString("pt-BR", { timeZone: TIMEZONE, hour: "2-digit", minute: "2-digit" }),
    };
  } catch {
    return {
      day: date.toLocaleDateString("pt-BR"),
      time: date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
    };
  }
}

export function formatUptime(totalSeconds) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  if (days) return `${days}d ${hours}h`;
  if (hours) return `${hours}h ${minutes}min`;
  if (minutes) return `${minutes}min`;
  return "menos de 1min";
}

/** Nome para a saudação: sem quebras de linha e no máximo 25 letras. */
function cleanName(name) {
  const text = String(name || "").replace(/[\r\n*_~`]+/g, " ").replace(/\s+/g, " ").trim();
  return [...text].slice(0, 25).join("").trim();
}

function menuHeader(groupJid, { name, now = new Date() } = {}) {
  const prefix = getPrefix(groupJid);
  const { greeting, emoji } = partOfDay(now);
  const { day, time } = formatDateTime(now);
  const who = cleanName(name);
  const total = MENU_CATEGORIES.reduce((sum, category) => sum + category.items.length, 0);

  return `${emoji} *${greeting}${who ? `, ${who}` : ""}!*
🤖 *${BOT_NAME}* às suas ordens.

> 📅 ${day}  •  🕒 ${time}
> ⌨️ Prefixo: *${prefix}*  •  🧩 v${pkg.version}
> ⏱️ Online há ${formatUptime(process.uptime())}  •  📦 ${total} comandos`;
}

/** /menu: saudação + lista de categorias (cabe numa tela). */
export function menuIndex(groupJid, options = {}) {
  const prefix = getPrefix(groupJid);

  const lines = MENU_CATEGORIES.map((category) => {
    const label = normalizeName(category.title) === normalizeName(category.word) ? "" : ` — ${category.title.toLowerCase()}`;
    return `${category.emoji} *${prefix}menu ${category.word}*${label} (${category.items.length})`;
  });

  return `${menuHeader(groupJid, options)}

📚 *CATEGORIAS*
_Mande o comando da categoria que quer ver:_

${lines.join("\n")}

✨ *ATALHOS*
📜 *${prefix}menu completo* — tudo de uma vez
🔎 *${prefix}buscar* _palavra_ — acha um comando
❓ *${prefix}info* _comando_ — como usar
⚡ *${prefix}painel* — menu com botões`;
}

/**
 * /menu completo: todas as categorias (a lista fica atrás do "Ler mais").
 * Só os comandos, sem descrição, para a legenda não ficar enorme: as
 * descrições aparecem em /menu categoria e /info comando.
 */
export function menuMessage(groupJid, options = {}) {
  const prefix = getPrefix(groupJid);

  const sections = MENU_CATEGORIES.map((category) => {
    const commands = category.items.map(([usage]) => {
      const [command, ...rest] = usage.split(" ");
      return `▸ ${prefix}${command}${rest.length ? ` _${rest.join(" ")}_` : ""}`;
    });
    return `${category.emoji} *${category.title}* (${category.items.length})\n${commands.join("\n")}`;
  });

  return `${menuHeader(groupJid, options)}

📜 *MENU COMPLETO* — toque em _Ler mais_ 👇${readMore()}

${sections.join("\n\n")}

💡 *${prefix}menu jogos* (ou outra categoria) mostra o que cada comando faz.
❓ *${prefix}info* _comando_ — como usar  •  🔎 *${prefix}buscar* _palavra_ — acha um comando`;
}

/**
 * Painel de botões do menu.
 *
 * Itens com "run" executam o comando na hora.
 * Itens com "info" mostram como usar o comando (para os que precisam de texto,
 * link ou mídia). O valor de "info" é o nome do arquivo do comando.
 * Edite à vontade: cada seção aceita até 10 itens.
 */
const MENU_SECTIONS = [
  {
    title: "⬇️ Downloads",
    rows: [
      { title: "Baixar de qualquer site", info: "baixar" },
      { title: "Música do YouTube", info: "play-audio" },
      { title: "Vídeo do YouTube", info: "play-video" },
      { title: "TikTok", info: "tik-tok" },
      { title: "Instagram", info: "instagram" },
      { title: "Pesquisar no YouTube", info: "yt-search" },
      { title: "Vídeo para MP3", info: "to-mp3" },
    ],
  },
  {
    title: "🖼️ Figurinhas",
    rows: [
      { title: "Figurinha", info: "sticker" },
      { title: "Figurinha com som", info: "figaudio" },
      { title: "Figurinha de texto (attp)", info: "attp" },
      { title: "Figurinha brat", info: "brat" },
      { title: "Figurinha para imagem", info: "to-image" },
      { title: "Efeitos de áudio (grave, 8D...)", run: "efeitos" },
    ],
  },
  {
    title: "🤖 Inteligência artificial",
    rows: [
      { title: "Gemini", info: "gemini" },
      { title: "GPT-5 Mini", info: "gpt-5-mini" },
      { title: "Gerar imagem (Flux)", info: "flux" },
      { title: "Texto para voz", info: "tts" },
    ],
  },
  {
    title: "🧰 Utilidades",
    rows: [
      { title: "Cotação do dólar", run: "cotacao" },
      { title: "Que horas são no mundo", run: "hora" },
      { title: "Converter medidas", info: "converter" },
      { title: "Calculadora", info: "calc" },
      { title: "Clima", info: "clima" },
      { title: "Wikipédia", info: "wiki" },
      { title: "Lembrete", info: "lembrete" },
      { title: "Gerar senha forte", run: "senha" },
      { title: "Regras do grupo", run: "regras" },
      { title: "Chamar os admins", run: "admins" },
    ],
  },
  {
    title: "🔤 Texto e tradução",
    rows: [
      { title: "Traduzir", info: "traduzir" },
      { title: "Fontes diferentes", info: "fonte" },
      { title: "Letra de música", info: "letra" },
      { title: "Encurtar link", info: "encurtar" },
      { title: "QR Code", info: "qrcode" },
      { title: "Código Morse", info: "morse" },
      { title: "Texto ao contrário", info: "reverso" },
      { title: "IMC", info: "imc" },
      { title: "Quantos dias faltam", info: "dias-ate" },
    ],
  },
  {
    title: "🔎 Consultas",
    rows: [
      { title: "Feriados do ano", run: "feriados" },
      { title: "Taxas Selic/CDI/IPCA", run: "taxas" },
      { title: "Criptomoedas", run: "cripto" },
      { title: "Empresa pelo CNPJ", info: "cnpj" },
      { title: "CEP", info: "cep" },
      { title: "DDD", info: "ddd" },
      { title: "Banco pelo código", info: "banco" },
      { title: "Livro pelo ISBN", info: "isbn" },
      { title: "Domínio .br", info: "dominio" },
    ],
  },
  {
    title: "💰 Economia",
    rows: [
      { title: "Resgatar moedas do dia", run: "diario" },
      { title: "Minha carteira", run: "carteira" },
      { title: "Mais ricos do grupo", run: "ricos" },
      { title: "Apostar moedas", info: "apostar" },
      { title: "Transferir moedas", info: "pix" },
      { title: "Cassino (caça-níquel)", info: "cassino" },
      { title: "Roubar alguém", info: "roubar" },
      { title: "Rifa do grupo", run: "rifa" },
      { title: "Guardar no banco", info: "depositar" },
      { title: "Meu nível", run: "nivel" },
    ],
  },
  {
    title: "🎮 Jogos",
    rows: [
      { title: "Quiz", run: "quiz" },
      { title: "Termo (palavra de 5 letras)", run: "termo" },
      { title: "Anagrama", run: "anagrama" },
      { title: "Desafio de matemática", run: "matematica" },
      { title: "Adivinhe a bandeira", run: "bandeira" },
      { title: "Forca", run: "forca" },
      { title: "Adivinhe o número", run: "adivinhar" },
      { title: "Jogo da velha", info: "velha" },
      { title: "Pedra, papel e tesoura", run: "ppt pedra" },
      { title: "Placar dos jogos", run: "placar" },
    ],
  },
  {
    title: "😂 Brincadeiras",
    rows: [
      { title: "Piada", run: "piada" },
      { title: "Frase para pensar", run: "frase" },
      { title: "Curiosidade", run: "curiosidade" },
      { title: "Casal do dia", run: "casal-do-dia" },
      { title: "Verdade ou desafio", run: "vd" },
      { title: "Eu nunca", run: "eu-nunca" },
      { title: "Top 5 do grupo", info: "top5" },
      { title: "Ship (casal)", info: "ship" },
      { title: "Bola 8 mágica", info: "pergunta" },
      { title: "Cara ou coroa", run: "moeda" },
    ],
  },
  {
    title: "ℹ️ Bot e grupo",
    rows: [
      { title: "Informações do grupo", run: "grupo" },
      { title: "Procurar um comando", info: "buscar" },
      { title: "Falar com o dono", info: "report" },
      { title: "Próximos aniversários", run: "aniversariantes" },
      { title: "Criar enquete", info: "enquete" },
      { title: "Biscoito da sorte", run: "biscoito" },
      { title: "Ping", run: "ping" },
      { title: "Status do bot", run: "status" },
      { title: "Meu perfil", run: "perfil" },
      { title: "Minha foto de perfil", run: "foto-perfil" },
    ],
  },
];

export function menuButtons(groupJid) {
  const prefix = getPrefix(groupJid);

  const sections = MENU_SECTIONS.map((section) => ({
    title: section.title,
    rows: section.rows.map((row) => ({
      title: row.title,
      description: row.run
        ? `Toque para usar (${prefix}${row.run.split(" ")[0]})`
        : `Toque para ver como usar (${prefix}${row.info})`,
      id: row.run ? `${prefix}${row.run}` : `${prefix}info ${row.info}`,
    })),
  }));

  return [
    listButton("📋 Escolher comando", sections),
    quickReply("📚 Menu", `${prefix}menu`),
    quickReply("🏓 Ping", `${prefix}ping`),
  ];
}
