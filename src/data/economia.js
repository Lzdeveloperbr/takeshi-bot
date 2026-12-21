/**
 * Textos e tabelas dos comandos de economia /trabalhar, /pescar e /crime.
 */

/** [emoji, o que a pessoa fez] */
export const TRABALHOS = [
  ["🍕", "entregou pizzas de moto a noite toda"],
  ["🚗", "fez corridas de aplicativo pela cidade"],
  ["💻", "consertou o computador do vizinho"],
  ["🧹", "faxinou uma casa de três andares"],
  ["🐶", "passeou com todos os cachorros do bairro"],
  ["🍔", "fritou hambúrguer na lanchonete"],
  ["🎨", "pintou o muro da escola"],
  ["📦", "separou encomendas no galpão"],
  ["🌱", "cuidou do jardim da praça"],
  ["🎤", "cantou num barzinho"],
  ["📚", "deu aula particular de matemática"],
  ["✂️", "cortou cabelo na barbearia"],
  ["🧁", "vendeu bolo de pote na rua"],
  ["🔧", "trocou o pneu de um carro"],
  ["📸", "fotografou uma festa de aniversário"],
  ["🎮", "testou jogos para uma empresa"],
  ["🛒", "repôs as prateleiras do mercado"],
  ["🚲", "fez entregas de bicicleta"],
  ["🍦", "vendeu sorvete na praia"],
  ["🧱", "ajudou a levantar um muro"],
  ["🍳", "cozinhou num restaurante"],
  ["🎬", "editou vídeos para um youtuber"],
  ["🧺", "lavou e passou roupa para fora"],
  ["🌽", "vendeu milho cozido na feira"],
  ["📱", "trocou tela de celular na assistência"],
];

/**
 * Peixes e tralhas do /pescar.
 * [emoji, nome, raridade, mínimo, máximo, peso]
 * O peso é a chance relativa de sair (quanto maior, mais comum).
 */
export const PESCARIA = [
  ["👢", "uma bota velha", "lixo", 0, 5, 6],
  ["🥫", "uma lata enferrujada", "lixo", 0, 5, 6],
  ["🌿", "um monte de algas", "lixo", 0, 3, 5],
  ["🐟", "um lambari", "comum", 10, 25, 14],
  ["🐟", "uma tilápia", "comum", 20, 40, 12],
  ["🐟", "uma sardinha", "comum", 10, 30, 12],
  ["🦐", "um camarão", "comum", 15, 35, 11],
  ["🐠", "um tucunaré", "incomum", 40, 70, 8],
  ["🦀", "um caranguejo", "incomum", 35, 60, 7],
  ["🐙", "um polvo", "incomum", 50, 90, 6],
  ["🐡", "um baiacu", "raro", 80, 130, 4],
  ["🦞", "uma lagosta", "raro", 100, 160, 3],
  ["🐟", "um dourado gigante", "raro", 90, 150, 3],
  ["🦈", "um tubarão", "lendário", 250, 400, 1],
  ["💎", "um baú cheio de joias", "lendário", 300, 600, 1],
];

export const RARIDADES = {
  lixo: "🗑️ Lixo",
  comum: "⚪ Comum",
  incomum: "🟢 Incomum",
  raro: "🔵 Raro",
  lendário: "🟡 LENDÁRIO",
};

/** [emoji, o que a pessoa tentou] */
export const CRIMES = [
  ["🍬", "assaltou a loja de doces"],
  ["🏦", "invadiu o cofre do banco do bairro"],
  ["🎰", "hackeou a máquina do cassino"],
  ["🖼️", "furtou um quadro do museu"],
  ["💎", "pegou um diamante da joalheria"],
  ["🚚", "desviou um caminhão de chocolate"],
  ["💿", "vendeu CD pirata no centro"],
  ["🐔", "levou as galinhas do vizinho"],
  ["📶", "vendeu a senha do Wi-Fi da padaria"],
  ["🍩", "sumiu com a caixa de rosquinhas da delegacia"],
  ["🎟️", "vendeu ingresso falso do show"],
  ["🧀", "contrabandeou queijo mineiro"],
];

/** Como a polícia pegou a pessoa no /crime. */
export const FLAGRAS = [
  "mas a polícia chegou na hora",
  "mas esqueceu a carteira na cena do crime",
  "mas foi filmado pela câmera da esquina",
  "mas o comparsa dedurou tudo",
  "mas tropeçou na fuga",
  "mas postou foto do crime nos stories",
];
