import { PREFIX } from "../../../config.js";
import { InvalidParameterError, WarningError } from "../../../errors/index.js";
import { getPrefix } from "../../../utils/database.js";

/**
 * Unidades por grupo. O número é quanto 1 unidade vale na unidade base do
 * grupo (metro, quilo, litro...). Temperatura é tratada à parte.
 */
const GROUPS = {
  comprimento: {
    mm: 0.001, cm: 0.01, m: 1, km: 1000,
    pol: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344, nmi: 1852,
  },
  massa: {
    mg: 0.000001, g: 0.001, kg: 1, t: 1000,
    lb: 0.45359237, oz: 0.028349523125, arroba: 15,
  },
  volume: {
    ml: 0.001, l: 1, m3: 1000, gal: 3.785411784, xicara: 0.24, colher: 0.015,
  },
  velocidade: {
    "m/s": 1, "km/h": 1 / 3.6, mph: 0.44704, nos: 0.514444,
  },
  tempo: {
    ms: 0.001, s: 1, min: 60, h: 3600, dia: 86400, semana: 604800, mes: 2629800, ano: 31557600,
  },
  dados: {
    bit: 0.125, b: 1, kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3, tb: 1024 ** 4,
  },
  area: {
    m2: 1, km2: 1_000_000, ha: 10_000, alqueire: 24_200, acre: 4046.8564224,
  },
  temperatura: { c: 1, f: 1, k: 1 },
};

/** Outros jeitos de escrever cada unidade. */
const ALIASES = {
  milimetro: "mm", milimetros: "mm", centimetro: "cm", centimetros: "cm",
  metro: "m", metros: "m", quilometro: "km", quilometros: "km",
  in: "pol", polegada: "pol", polegadas: "pol", pe: "ft", pes: "ft", feet: "ft", foot: "ft",
  jarda: "yd", jardas: "yd", milha: "mi", milhas: "mi", milhanautica: "nmi",
  miligrama: "mg", miligramas: "mg", grama: "g", gramas: "g", quilo: "kg", quilos: "kg",
  kilo: "kg", kilos: "kg", quilograma: "kg", quilogramas: "kg", tonelada: "t", toneladas: "t", ton: "t",
  libra: "lb", libras: "lb", lbs: "lb", onca: "oz", oncas: "oz", arrobas: "arroba",
  mililitro: "ml", mililitros: "ml", litro: "l", litros: "l", "m³": "m3",
  galao: "gal", galoes: "gal", xicaras: "xicara", colheres: "colher",
  kmh: "km/h", "km/hr": "km/h", no: "nos", knot: "nos", knots: "nos",
  milissegundo: "ms", milissegundos: "ms", seg: "s", segundo: "s", segundos: "s",
  minuto: "min", minutos: "min", hora: "h", horas: "h", d: "dia", dias: "dia",
  semanas: "semana", meses: "mes", anos: "ano",
  byte: "b", bytes: "b", bits: "bit", kib: "kb", mib: "mb", gib: "gb", tib: "tb",
  "m²": "m2", "km²": "km2", hectare: "ha", hectares: "ha", alqueires: "alqueire", acres: "acre",
  celsius: "c", "°c": "c", fahrenheit: "f", "°f": "f", kelvin: "k",
};

const normalizeUnit = (text) => {
  const unit = String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[º°]/g, "")
    .replace(/\.$/, "")
    .trim();
  return ALIASES[unit] || unit;
};

function groupOf(unit) {
  return Object.entries(GROUPS).find(([, units]) => unit in units)?.[0] || null;
}

function convertTemperature(value, from, to) {
  const celsius = from === "c" ? value : from === "f" ? ((value - 32) * 5) / 9 : value - 273.15;
  if (to === "c") return celsius;
  if (to === "f") return (celsius * 9) / 5 + 32;
  return celsius + 273.15;
}

/** Converte value de from para to. Lança erro se não der. */
export function convertUnits(value, fromText, toText) {
  const from = normalizeUnit(fromText);
  const to = normalizeUnit(toText);
  const fromGroup = groupOf(from);
  const toGroup = groupOf(to);

  if (!fromGroup) throw new WarningError(`Não conheço a unidade "${fromText}".`);
  if (!toGroup) throw new WarningError(`Não conheço a unidade "${toText}".`);
  if (fromGroup !== toGroup) {
    throw new WarningError(`Não dá para converter ${fromGroup} (${from}) em ${toGroup} (${to}). 😅`);
  }

  if (fromGroup === "temperatura") {
    return { result: convertTemperature(value, from, to), from, to, group: fromGroup };
  }

  return { result: (value * GROUPS[fromGroup][from]) / GROUPS[fromGroup][to], from, to, group: fromGroup };
}

export function formatNumber(value) {
  if (!Number.isFinite(value)) return String(value);
  const abs = Math.abs(value);

  if (abs !== 0 && (abs >= 1e12 || abs < 0.0001)) {
    return value.toExponential(4).replace(/\.?0+e/, "e").replace(".", ",");
  }

  return value.toLocaleString("pt-BR", { maximumFractionDigits: abs >= 100 ? 2 : 4 });
}

/** "10 km mi", "10km para mi", "30,5 °C em F" -> { value, from, to } */
export function parseConversion(text) {
  const clean = String(text || "")
    .toLowerCase()
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(/\s+(para|pra|em|to|->|=>|=)\s+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const match = clean.match(/^(-?\d+(?:\.\d+)?)\s*([^\s\d][^\s]*)\s+([^\s]+)$/);
  if (!match) return null;

  return { value: Number(match[1]), from: match[2], to: match[3] };
}

export default {
  name: "converter",
  description: "Converte medidas: distância, peso, volume, velocidade, tempo, dados, área e temperatura.",
  commands: ["converter", "conversor", "conv", "converte", "unidade"],
  usage: `${PREFIX}converter 10 km mi | ${PREFIX}converter 30 c f | ${PREFIX}converter 5 kg lb | ${PREFIX}converter 2 gb mb`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, remoteJid, sendReply, sendReact }) => {
    const prefix = getPrefix(remoteJid);
    const parsed = parseConversion(fullArgs);

    if (!parsed) {
      throw new InvalidParameterError(`Escreva o valor, a unidade e para qual unidade converter.

Exemplos:
${prefix}converter 10 km mi
${prefix}converter 30 c f
${prefix}converter 5 kg lb
${prefix}converter 100 km/h m/s
${prefix}converter 2 gb mb

📏 mm, cm, m, km, pol, ft, yd, mi
⚖️ mg, g, kg, t, lb, oz, arroba
🧪 ml, l, m3, gal, xicara, colher
🚗 km/h, m/s, mph, nos
⏱️ ms, s, min, h, dia, semana, mes, ano
💾 bit, b, kb, mb, gb, tb
🌾 m2, km2, ha, alqueire, acre
🌡️ c, f, k`);
    }

    const { result, from, to } = convertUnits(parsed.value, parsed.from, parsed.to);

    await sendReact("📐");
    await sendReply(`📐 ${formatNumber(parsed.value)} ${from} = *${formatNumber(result)} ${to}*`);
  },
};
