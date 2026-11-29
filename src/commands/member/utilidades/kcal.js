import { PREFIX } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";

const ACTIVITY = {
  sedentario: [1.2, "Sedentário"],
  leve: [1.375, "Exercício leve (1-3x/semana)"],
  moderado: [1.55, "Moderado (3-5x/semana)"],
  intenso: [1.725, "Intenso (6-7x/semana)"],
  atleta: [1.9, "Atleta"],
};

/** Gasto em repouso (fórmula de Mifflin-St Jeor). */
export function basalRate({ weight, heightCm, age, sex }) {
  return 10 * weight + 6.25 * heightCm - 5 * age + (sex === "m" ? 5 : -161);
}

export default {
  name: "kcal",
  description: "Calcula quantas calorias você gasta por dia (e quanto comer para emagrecer ou ganhar peso).",
  commands: ["kcal", "calorias", "tmb"],
  usage: `${PREFIX}kcal peso altura idade sexo [atividade]\nEx.: ${PREFIX}kcal 70 1,75 25 m moderado`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, sendReply }) => {
    const text = fullArgs.toLowerCase().replace(/,/g, ".");
    const numbers = (text.match(/\d+(\.\d+)?/g) || []).map(Number);
    const sex = /\b(m|masc|masculino|homem)\b/.test(text) ? "m" : /\b(f|fem|feminino|mulher)\b/.test(text) ? "f" : null;
    const activityKey = Object.keys(ACTIVITY).find((key) => text.includes(key)) || "sedentario";

    let [weight, height, age] = numbers;
    const heightCm = height < 3 ? height * 100 : height;

    if (!weight || !heightCm || !age || !sex || weight > 400 || heightCm < 50 || heightCm > 260 || age < 10 || age > 120) {
      throw new InvalidParameterError(
        `Use: ${PREFIX}kcal peso altura idade sexo [atividade]\nEx.: ${PREFIX}kcal 70 1,75 25 m moderado\nAtividades: ${Object.keys(ACTIVITY).join(", ")}`,
      );
    }

    const bmr = basalRate({ weight, heightCm, age, sex });
    const [factor, label] = ACTIVITY[activityKey];
    const daily = Math.round(bmr * factor);

    await sendReply(
      `🔥 *Calorias por dia*\n\n😴 Em repouso: *${Math.round(bmr)} kcal*\n🏃 Com atividade (${label}): *${daily} kcal*\n\n📉 Para emagrecer: ~${daily - 500} kcal\n⚖️ Para manter: ~${daily} kcal\n📈 Para ganhar peso: ~${daily + 400} kcal\n\n_Estimativa (Mifflin-St Jeor). Consulte um nutricionista._`,
    );
  },
};
