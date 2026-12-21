import { PREFIX } from "../../../config.js";
import { WarningError } from "../../../errors/index.js";
import { getPrefix } from "../../../utils/database.js";

const HOME_ZONE = process.env.BOT_TIMEZONE || "America/Sao_Paulo";

/** [fuso, nome mostrado, bandeira, nomes aceitos...] */
const PLACES = [
  ["America/Sao_Paulo", "Brasília", "🇧🇷", "brasilia", "brasil", "sao paulo", "sp", "rio de janeiro", "rio", "rj", "belo horizonte", "bh", "curitiba", "porto alegre", "salvador", "recife", "fortaleza", "belem", "goiania", "florianopolis", "vitoria", "natal", "joao pessoa", "maceio", "aracaju", "teresina", "sao luis", "palmas", "macapa"],
  ["America/Manaus", "Manaus", "🇧🇷", "manaus", "amazonas", "boa vista", "roraima", "porto velho", "rondonia"],
  ["America/Cuiaba", "Cuiabá", "🇧🇷", "cuiaba", "mato grosso", "campo grande", "mato grosso do sul", "ms", "mt"],
  ["America/Rio_Branco", "Rio Branco", "🇧🇷", "rio branco", "acre"],
  ["America/Noronha", "Fernando de Noronha", "🇧🇷", "fernando de noronha", "noronha"],
  ["Europe/Lisbon", "Lisboa", "🇵🇹", "lisboa", "portugal", "porto"],
  ["Europe/London", "Londres", "🇬🇧", "londres", "inglaterra", "reino unido", "london"],
  ["Europe/Paris", "Paris", "🇫🇷", "paris", "franca"],
  ["Europe/Madrid", "Madri", "🇪🇸", "madri", "madrid", "espanha", "barcelona"],
  ["Europe/Rome", "Roma", "🇮🇹", "roma", "italia", "milao"],
  ["Europe/Berlin", "Berlim", "🇩🇪", "berlim", "alemanha"],
  ["Europe/Amsterdam", "Amsterdã", "🇳🇱", "amsterda", "amsterdam", "holanda"],
  ["Europe/Zurich", "Zurique", "🇨🇭", "zurique", "suica"],
  ["Europe/Moscow", "Moscou", "🇷🇺", "moscou", "russia"],
  ["Europe/Istanbul", "Istambul", "🇹🇷", "istambul", "turquia"],
  ["America/New_York", "Nova York", "🇺🇸", "nova york", "new york", "ny", "eua", "estados unidos", "miami", "washington", "orlando", "boston"],
  ["America/Chicago", "Chicago", "🇺🇸", "chicago", "texas", "dallas", "houston"],
  ["America/Los_Angeles", "Los Angeles", "🇺🇸", "los angeles", "california", "san francisco", "las vegas", "seattle"],
  ["Pacific/Honolulu", "Havaí", "🇺🇸", "havai", "honolulu"],
  ["America/Toronto", "Toronto", "🇨🇦", "toronto", "canada", "montreal"],
  ["America/Mexico_City", "Cidade do México", "🇲🇽", "cidade do mexico", "mexico"],
  ["America/Havana", "Havana", "🇨🇺", "havana", "cuba"],
  ["America/Bogota", "Bogotá", "🇨🇴", "bogota", "colombia"],
  ["America/Lima", "Lima", "🇵🇪", "lima", "peru"],
  ["America/Caracas", "Caracas", "🇻🇪", "caracas", "venezuela"],
  ["America/La_Paz", "La Paz", "🇧🇴", "la paz", "bolivia"],
  ["America/Santiago", "Santiago", "🇨🇱", "santiago", "chile"],
  ["America/Argentina/Buenos_Aires", "Buenos Aires", "🇦🇷", "buenos aires", "argentina"],
  ["America/Montevideo", "Montevidéu", "🇺🇾", "montevideu", "uruguai"],
  ["America/Asuncion", "Assunção", "🇵🇾", "assuncao", "paraguai"],
  ["Africa/Luanda", "Luanda", "🇦🇴", "luanda", "angola"],
  ["Africa/Maputo", "Maputo", "🇲🇿", "maputo", "mocambique"],
  ["Atlantic/Cape_Verde", "Cabo Verde", "🇨🇻", "cabo verde", "praia"],
  ["Africa/Cairo", "Cairo", "🇪🇬", "cairo", "egito"],
  ["Africa/Johannesburg", "Joanesburgo", "🇿🇦", "joanesburgo", "africa do sul"],
  ["Asia/Dubai", "Dubai", "🇦🇪", "dubai", "emirados", "emirados arabes"],
  ["Asia/Jerusalem", "Jerusalém", "🇮🇱", "jerusalem", "israel"],
  ["Asia/Kolkata", "Nova Délhi", "🇮🇳", "nova delhi", "india", "mumbai"],
  ["Asia/Bangkok", "Bangkok", "🇹🇭", "bangkok", "tailandia"],
  ["Asia/Singapore", "Singapura", "🇸🇬", "singapura"],
  ["Asia/Shanghai", "Pequim", "🇨🇳", "pequim", "china", "xangai"],
  ["Asia/Hong_Kong", "Hong Kong", "🇭🇰", "hong kong"],
  ["Asia/Seoul", "Seul", "🇰🇷", "seul", "coreia", "coreia do sul"],
  ["Asia/Tokyo", "Tóquio", "🇯🇵", "toquio", "japao", "tokyo"],
  ["Australia/Sydney", "Sydney", "🇦🇺", "sydney", "australia"],
  ["Pacific/Auckland", "Auckland", "🇳🇿", "auckland", "nova zelandia"],
  ["UTC", "UTC", "🌐", "utc", "gmt"],
];

/** Mostrados no /hora sem nada escrito. */
const WORLD_CLOCK = ["Brasília", "Manaus", "Lisboa", "Londres", "Paris", "Nova York", "Los Angeles", "Buenos Aires", "Dubai", "Tóquio", "Sydney"];

const normalize = (text) =>
  String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9/_ ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Diferença do fuso para UTC, em minutos, no instante informado. */
export function zoneOffsetMinutes(timeZone, date = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(date)
      .map(({ type, value }) => [type, value]),
  );

  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

export function describeDifference(minutes, home = "Brasília") {
  if (minutes === 0) return `mesmo horário de ${home}`;

  const abs = Math.abs(minutes);
  const hours = Math.floor(abs / 60);
  const rest = abs % 60;
  const amount = `${hours ? `${hours}h` : ""}${rest ? `${String(rest).padStart(hours ? 2 : 1, "0")}min` : ""}`;

  return `${amount} ${minutes > 0 ? "à frente de" : "atrás de"} ${home}`;
}

/** Acha o lugar pelo nome ("toquio", "japão") ou pelo fuso ("Europe/Paris"). */
export function findPlace(query) {
  const wanted = normalize(query);
  if (!wanted) return null;

  const place =
    PLACES.find(([, , , ...names]) => names.includes(wanted)) ||
    PLACES.find(([, , , ...names]) => names.some((name) => name.startsWith(wanted) && wanted.length >= 3));

  if (place) {
    const [zone, label, flag] = place;
    return { zone, label, flag };
  }

  // Fuso escrito direto: "Europe/Paris", "America/Sao_Paulo"...
  const raw = String(query).trim().replace(/\s+/g, "_");
  if (/^[A-Za-z_]+\/[A-Za-z_/]+$/.test(raw)) {
    try {
      const zone = new Intl.DateTimeFormat("en-US", { timeZone: raw }).resolvedOptions().timeZone;
      return { zone, label: zone.split("/").pop().replace(/_/g, " "), flag: "🌐" };
    } catch {
      return null;
    }
  }

  return null;
}

function formatIn(zone, date) {
  return {
    time: date.toLocaleTimeString("pt-BR", { timeZone: zone, hour: "2-digit", minute: "2-digit" }),
    day: date.toLocaleDateString("pt-BR", { timeZone: zone, weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" }),
    weekday: date.toLocaleDateString("pt-BR", { timeZone: zone, weekday: "short" }).replace(".", ""),
  };
}

export default {
  name: "hora",
  description: "Mostra que horas são em uma cidade ou país (ou num relógio mundial).",
  commands: ["hora", "horas", "relogio", "relógio", "fuso", "que-horas"],
  usage: `${PREFIX}hora (relógio mundial) | ${PREFIX}hora Tóquio | ${PREFIX}hora Portugal`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, remoteJid, sendReply, sendReact }) => {
    const prefix = getPrefix(remoteJid);
    const query = String(fullArgs || "").trim();
    const now = new Date();
    const home = zoneOffsetMinutes(HOME_ZONE, now);

    if (!query) {
      const lines = WORLD_CLOCK.map((label) => PLACES.find((place) => place[1] === label)).map(([zone, label, flag]) => {
        const { time, weekday } = formatIn(zone, now);
        return `${flag} ${label} — *${time}* _(${weekday})_`;
      });

      await sendReact("🕒");
      await sendReply(`🌍 *RELÓGIO MUNDIAL*\n\n${lines.join("\n")}\n\n💡 Outra cidade ou país: *${prefix}hora nome*`);
      return;
    }

    const place = findPlace(query);

    if (!place) {
      throw new WarningError(
        `Não conheço "${query}". 😕\nTente uma capital ou país, por exemplo: ${prefix}hora Tóquio, ${prefix}hora Portugal, ${prefix}hora Nova York`,
      );
    }

    const { time, day } = formatIn(place.zone, now);
    const homeLabel = PLACES.find(([zone]) => zone === HOME_ZONE)?.[1] || HOME_ZONE;
    const difference = describeDifference(zoneOffsetMinutes(place.zone, now) - home, homeLabel);

    await sendReact("🕒");
    await sendReply(`${place.flag} *${place.label}*\n\n⏰ *${time}*\n📅 ${day}\n🌐 ${difference}`);
  },
};
