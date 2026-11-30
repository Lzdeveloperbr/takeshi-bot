/**
 * Menu do bot
 *
 * @author Dev Gui
 */
import pkg from "../package.json" with { type: "json" };
import { BOT_NAME } from "./config.js";
import { getPrefix } from "./utils/database.js";
import { listButton, quickReply } from "./utils/buttons.js";
import { readMore } from "./utils/index.js";

export function menuMessage(groupJid) {
  const date = new Date();

  const prefix = getPrefix(groupJid);

  return `╭━━⪩ BEM VINDO! ⪨━━${readMore()}
▢
▢ • ${BOT_NAME}
▢ • Data: ${date.toLocaleDateString("pt-br")}
▢ • Hora: ${date.toLocaleTimeString("pt-br")}
▢ • Prefixo: ${prefix}
▢ • Versão: ${pkg.version}
▢
╰━━─「🪐」─━━

╭━━⪩ DONO ⪨━━
▢
▢ • ${prefix}backup
▢ • ${prefix}bc
▢ • ${prefix}dar-moedas
▢ • ${prefix}exec
▢ • ${prefix}get-group-id
▢ • ${prefix}grupos
▢ • ${prefix}diagnostico
▢ • ${prefix}off
▢ • ${prefix}on
▢ • ${prefix}set-menu-image
▢ • ${prefix}set-prefix
▢ • ${prefix}set-spider-api-token
▢
╰━━─「🌌」─━━

╭━━⪩ ADMINS ⪨━━
▢
▢ • ${prefix}abrir
▢ • ${prefix}add
▢ • ${prefix}add-palavra
▢ • ${prefix}add-auto-responder
▢ • ${prefix}agendar-mensagem
▢ • ${prefix}anti-flood (1/0)
▢ • ${prefix}anti-palavra (1/0)
▢ • ${prefix}aprovar
▢ • ${prefix}anti-audio (1/0)
▢ • ${prefix}anti-call (1/0)
▢ • ${prefix}anti-document (1/0)
▢ • ${prefix}anti-event (1/0)
▢ • ${prefix}anti-image (1/0)
▢ • ${prefix}anti-link (1/0)
▢ • ${prefix}anti-lottie-sticker (1/0)
▢ • ${prefix}anti-payment (1/0)
▢ • ${prefix}anti-product (1/0)
▢ • ${prefix}anti-sticker (1/0)
▢ • ${prefix}anti-status-grupo (1/0)
▢ • ${prefix}anti-video (1/0)
▢ • ${prefix}auto-responder (1/0)
▢ • ${prefix}ativar-cmd
▢ • ${prefix}auto-download (1/0)
▢ • ${prefix}auto-sticker (1/0)
▢ • ${prefix}ban
▢ • ${prefix}blacklist
▢ • ${prefix}cmds-desativados
▢ • ${prefix}delete
▢ • ${prefix}delete-auto-responder
▢ • ${prefix}desativar-cmd
▢ • ${prefix}del-palavra
▢ • ${prefix}exit (1/0)
▢ • ${prefix}fechar
▢ • ${prefix}inativos
▢ • ${prefix}hidetag
▢ • ${prefix}horario-grupo
▢ • ${prefix}limpar-chat
▢ • ${prefix}link-grupo
▢ • ${prefix}mensagem-diaria
▢ • ${prefix}list-auto-responder
▢ • ${prefix}modo18 (1/0)
▢ • ${prefix}mute
▢ • ${prefix}only-admin (1/0)
▢ • ${prefix}palavras
▢ • ${prefix}promover
▢ • ${prefix}rebaixar
▢ • ${prefix}reset-rank
▢ • ${prefix}revogar-link
▢ • ${prefix}revelar
▢ • ${prefix}saldo
▢ • ${prefix}set-boasvindas
▢ • ${prefix}set-desc
▢ • ${prefix}set-foto
▢ • ${prefix}set-proxy
▢ • ${prefix}set-regras
▢ • ${prefix}set-saida
▢ • ${prefix}sortear-rifa
▢ • ${prefix}unblacklist
▢ • ${prefix}unmute
▢ • ${prefix}welcome (1/0)
▢
╰━━─「⭐」─━━

╭━━⪩ PRINCIPAL ⪨━━
▢
▢ • ${prefix}attp
▢ • ${prefix}brat
▢ • ${prefix}bratvid
▢ • ${prefix}cep
▢ • ${prefix}enquete
▢ • ${prefix}exemplos-de-mensagens
▢ • ${prefix}fake-chat
▢ • ${prefix}gerar-link
▢ • ${prefix}grupo
▢ • ${prefix}info
▢ • ${prefix}meu-lid
▢ • ${prefix}painel (botões)
▢ • ${prefix}perfil
▢ • ${prefix}ping
▢ • ${prefix}raw-message
▢ • ${prefix}rename
▢ • ${prefix}removebg
▢ • ${prefix}report (falar com o dono)
▢ • ${prefix}sticker
▢ • ${prefix}som (figurinha com som)
▢ • ${prefix}suporte
▢ • ${prefix}status
▢ • ${prefix}sorteio [quantidade]
▢ • ${prefix}to-gif
▢ • ${prefix}to-image
▢ • ${prefix}to-mp3
▢ • ${prefix}ttp
▢ • ${prefix}yt-search
▢
╰━━─「🚀」─━━

╭━━⪩ UTILIDADES ⪨━━
▢
▢ • ${prefix}admins
▢ • ${prefix}aleatorio
▢ • ${prefix}aniversariantes
▢ • ${prefix}base64
▢ • ${prefix}calc
▢ • ${prefix}clima
▢ • ${prefix}contar
▢ • ${prefix}cor
▢ • ${prefix}cotacao
▢ • ${prefix}dias-ate
▢ • ${prefix}encurtar
▢ • ${prefix}idade
▢ • ${prefix}imc
▢ • ${prefix}kcal
▢ • ${prefix}lembrete
▢ • ${prefix}niver
▢ • ${prefix}qrcode
▢ • ${prefix}nivel
▢ • ${prefix}rank
▢ • ${prefix}regras
▢ • ${prefix}senha
▢ • ${prefix}signo
▢ • ${prefix}traduzir
▢ • ${prefix}wiki
▢
╰━━─「🧰」─━━

╭━━⪩ CONSULTAS ⪨━━
▢
▢ • ${prefix}banco
▢ • ${prefix}cep
▢ • ${prefix}cnpj
▢ • ${prefix}cripto
▢ • ${prefix}ddd
▢ • ${prefix}dominio
▢ • ${prefix}feriados
▢ • ${prefix}isbn
▢ • ${prefix}nasa
▢ • ${prefix}taxas
▢
╰━━─「🔎」─━━

╭━━⪩ EFEITOS DE ÁUDIO ⪨━━
▢ (responda a um áudio ou vídeo)
▢
▢ • ${prefix}grave
▢ • ${prefix}graveforte
▢ • ${prefix}lento
▢ • ${prefix}rapido
▢ • ${prefix}nightcore
▢ • ${prefix}vaporwave
▢ • ${prefix}8d
▢ • ${prefix}eco
▢ • ${prefix}reverb
▢ • ${prefix}esquilo
▢ • ${prefix}grossa
▢ • ${prefix}robo
▢ • ${prefix}radio
▢ • ${prefix}abafado
▢ • ${prefix}alto
▢ • ${prefix}reverso-audio
▢
╰━━─「🎛️」─━━

╭━━⪩ TEXTO ⪨━━
▢
▢ • ${prefix}binario
▢ • ${prefix}fonte
▢ • ${prefix}letra
▢ • ${prefix}morse
▢ • ${prefix}reverso
▢
╰━━─「🔤」─━━

╭━━⪩ DOWNLOADS ⪨━━
▢
▢ • ${prefix}baixar (qualquer site)
▢ • ${prefix}baixar-audio (qualquer site)
▢ • ${prefix}facebook
▢ • ${prefix}instagram
▢ • ${prefix}play-audio
▢ • ${prefix}play-video
▢ • ${prefix}pinterest
▢ • ${prefix}tik-tok
▢ • ${prefix}tik-tok-audio
▢ • ${prefix}xtwitter
▢ • ${prefix}yt-mp3
▢ • ${prefix}yt-mp4
▢
╰━━─「🎶」─━━

╭━━⪩ BRINCADEIRAS ⪨━━
▢
▢ • ${prefix}abracar
▢ • ${prefix}beijar
▢ • ${prefix}biscoito
▢ • ${prefix}cachorro
▢ • ${prefix}cantada
▢ • ${prefix}casal-do-dia
▢ • ${prefix}chance
▢ • ${prefix}curiosidade
▢ • ${prefix}escolher
▢ • ${prefix}eu-nunca
▢ • ${prefix}gato
▢ • ${prefix}jantar
▢ • ${prefix}lutar
▢ • ${prefix}matar
▢ • ${prefix}menu18 (+18, se o admin ligar)
▢ • ${prefix}pergunta
▢ • ${prefix}piada
▢ • ${prefix}pokemon
▢ • ${prefix}ship
▢ • ${prefix}socar
▢ • ${prefix}tapa
▢ • ${prefix}top5
▢ • ${prefix}vd (verdade ou desafio)
▢
╰━━─「🎡」─━━

╭━━⪩ ECONOMIA ⪨━━
▢
▢ • ${prefix}apostar
▢ • ${prefix}carteira
▢ • ${prefix}cassino
▢ • ${prefix}depositar
▢ • ${prefix}diario
▢ • ${prefix}pix
▢ • ${prefix}ricos
▢ • ${prefix}rifa
▢ • ${prefix}roleta
▢ • ${prefix}roubar
▢ • ${prefix}sacar
▢
╰━━─「💰」─━━

╭━━⪩ JOGOS ⪨━━
▢
▢ • ${prefix}adivinhar
▢ • ${prefix}chute
▢ • ${prefix}dado
▢ • ${prefix}forca
▢ • ${prefix}moeda
▢ • ${prefix}placar
▢ • ${prefix}ppt
▢ • ${prefix}quiz
▢ • ${prefix}r (responder o quiz)
▢ • ${prefix}rolar (dados de RPG)
▢ • ${prefix}velha (jogo da velha)
▢
╰━━─「🎮」─━━

╭━━⪩ IA ⪨━━
▢
▢ • ${prefix}deepseek
▢ • ${prefix}flux
▢ • ${prefix}gemini
▢ • ${prefix}gpt-5-mini
▢ • ${prefix}ia-sticker
▢ • ${prefix}transcrever
▢ • ${prefix}tts
▢
╰━━─「🚀」─━━

╭━━⪩ CANVAS ⪨━━
▢
▢ • ${prefix}blur
▢ • ${prefix}bolsonaro
▢ • ${prefix}cadeia
▢ • ${prefix}contraste
▢ • ${prefix}espelhar
▢ • ${prefix}gray
▢ • ${prefix}inverter
▢ • ${prefix}pixel
▢ • ${prefix}rip
▢
╰━━─「❇」─━━`;
}

// ------------------------------------------------------------------
// Menu por categorias: /menu mostra o índice, /menu jogos mostra só a
// seção, /menu completo mostra tudo. As seções vêm do próprio texto de
// menuMessage(), então basta editar o menu acima.
// ------------------------------------------------------------------

const CATEGORY_EMOJIS = {
  dono: "👑", admins: "🛡️", principal: "⭐", utilidades: "🧰", consultas: "🔎",
  efeitosdeaudio: "🎛️", texto: "🔤", downloads: "⬇️", brincadeiras: "😂",
  economia: "💰", jogos: "🎮", ia: "🤖", canvas: "🎨",
};

const normalizeName = (text) =>
  String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");

/** Seções do menu: [{ key, title, text, count }] (sem o cabeçalho BEM VINDO). */
export function menuSections(groupJid) {
  const full = menuMessage(groupJid);
  const blocks = full.match(/╭━━⪩ [^\n]+ ⪨━━[\s\S]*?╰━━─「[^」]*」─━━/g) || [];

  return blocks
    .map((text) => {
      const title = text.match(/⪩ (.+?) ⪨/)[1];
      return {
        key: normalizeName(title),
        title,
        text,
        count: (text.match(/^▢ • /gm) || []).length,
      };
    })
    .filter((section) => section.count > 0 && section.key !== "bemvindo");
}

/** Acha a seção pelo nome (aceita só o começo: "efeitos", "admin"...). */
export function findMenuSection(groupJid, name) {
  const wanted = normalizeName(name);
  if (!wanted) return null;

  const sections = menuSections(groupJid);
  return (
    sections.find((section) => section.key === wanted) ||
    sections.find((section) => section.key.startsWith(wanted) || wanted.startsWith(section.key)) ||
    null
  );
}

export function menuIndex(groupJid) {
  const prefix = getPrefix(groupJid);
  const header = menuMessage(groupJid).split("╰━━─「🪐」─━━")[0] + "╰━━─「🪐」─━━";
  const sections = menuSections(groupJid);
  const total = sections.reduce((sum, section) => sum + section.count, 0);

  const lines = sections.map((section) => {
    const word = section.title.split(" ")[0].toLowerCase();
    const emoji = CATEGORY_EMOJIS[section.key] || "▢";
    return `${emoji} ${prefix}menu ${word} — ${section.title.toLowerCase()} (${section.count})`;
  });

  return `${header}

╭━━⪩ CATEGORIAS (${total} comandos) ⪨━━
▢
${lines.map((line) => `▢ ${line}`).join("\n")}
▢
▢ 📜 ${prefix}menu completo — tudo de uma vez
▢ ⚡ ${prefix}painel — usar com botões
▢
╰━━─「📚」─━━`;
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
      { title: "Gerar senha forte", run: "senha" },
      { title: "Ranking de ativos", run: "rank" },
      { title: "Regras do grupo", run: "regras" },
      { title: "Chamar os admins", run: "admins" },
      { title: "Calculadora", info: "calc" },
      { title: "Clima", info: "clima" },
      { title: "Wikipédia", info: "wiki" },
      { title: "Lembrete", info: "lembrete" },
      { title: "QR Code", info: "qrcode" },
    ],
  },
  {
    title: "🔤 Texto e tradução",
    rows: [
      { title: "Traduzir", info: "traduzir" },
      { title: "Fontes diferentes", info: "fonte" },
      { title: "Letra de música", info: "letra" },
      { title: "Encurtar link", info: "encurtar" },
      { title: "Código Morse", info: "morse" },
      { title: "Binário", info: "binario" },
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
      { title: "Adivinhe o número", run: "adivinhar" },
      { title: "Forca", run: "forca" },
      { title: "Jogo da velha", info: "velha" },
      { title: "Placar dos jogos", run: "placar" },
      { title: "Verdade ou desafio", run: "vd" },
      { title: "Eu nunca", run: "eu-nunca" },
      { title: "Pedra, papel e tesoura", run: "ppt pedra" },
      { title: "Cara ou coroa", run: "moeda" },
      { title: "Dados de RPG (d20)", run: "rolar" },
    ],
  },
  {
    title: "😂 Brincadeiras",
    rows: [
      { title: "Piada", run: "piada" },
      { title: "Curiosidade", run: "curiosidade" },
      { title: "Cantada", run: "cantada" },
      { title: "Casal do dia", run: "casal-do-dia" },
      { title: "Top 5 do grupo", info: "top5" },
      { title: "Ship (casal)", info: "ship" },
      { title: "Bola 8 mágica", info: "pergunta" },
      { title: "Escolher entre opções", info: "escolher" },
      { title: "Pokémon aleatório", run: "pokemon" },
      { title: "Foto de gato", run: "gato" },
    ],
  },
  {
    title: "ℹ️ Bot e grupo",
    rows: [
      { title: "Informações do grupo", run: "grupo" },
      { title: "Falar com o dono", info: "report" },
      { title: "Próximos aniversários", run: "aniversariantes" },
      { title: "Criar enquete", info: "enquete" },
      { title: "Biscoito da sorte", run: "biscoito" },
      { title: "Foto de cachorro", run: "cachorro" },
      { title: "Ping", run: "ping" },
      { title: "Status do bot", run: "status" },
      { title: "Meu perfil", run: "perfil" },
      { title: "Meu LID", run: "meu-lid" },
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
    quickReply("🏓 Ping", `${prefix}ping`),
    quickReply("💱 Cotação", `${prefix}cotacao`),
  ];
}
