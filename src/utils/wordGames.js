/**
 * Funções dos jogos /termo, /anagrama, /bandeira, /matematica e /charada.
 * Ficam aqui (separadas dos comandos) para serem fáceis de testar.
 */
import { randomInt } from "node:crypto";

/** "Ação!" -> "acao" (minúsculas, sem acento, só letras e espaços). */
export function normalizeWord(text) {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Compara o chute com a palavra do /termo (as duas já normalizadas).
 * Retorna 5 itens: "correct" (🟩), "present" (🟨) ou "absent" (⬛).
 * Letras repetidas contam certinho: se a palavra tem um "a" só, só um "a"
 * do chute fica colorido.
 */
export function scoreTermo(answer, guess) {
  const result = Array(answer.length).fill("absent");
  const remaining = {};

  for (let i = 0; i < answer.length; i++) {
    if (guess[i] === answer[i]) {
      result[i] = "correct";
    } else {
      remaining[answer[i]] = (remaining[answer[i]] || 0) + 1;
    }
  }

  for (let i = 0; i < answer.length; i++) {
    if (result[i] === "correct") continue;

    if (remaining[guess[i]] > 0) {
      result[i] = "present";
      remaining[guess[i]]--;
    }
  }

  return result;
}

const SQUARES = { correct: "🟩", present: "🟨", absent: "⬛" };

export function termoRow(guess, result) {
  return `${result.map((r) => SQUARES[r]).join("")}  ${guess.toUpperCase().split("").join(" ")}`;
}

/** Letras que com certeza não estão na palavra (para ajudar no próximo chute). */
export function termoDiscardedLetters(guesses) {
  const found = new Set();
  const discarded = new Set();

  for (const { guess, result } of guesses) {
    result.forEach((r, i) => {
      if (r === "absent") discarded.add(guess[i]);
      else found.add(guess[i]);
    });
  }

  return [...discarded].filter((letter) => !found.has(letter)).sort();
}

/** Embaralha as letras (nunca devolve a própria palavra, se der para evitar). */
export function scramble(word, random = randomInt) {
  const letters = [...word];
  const canChange = new Set(letters).size > 1;

  for (let attempt = 0; attempt < 20; attempt++) {
    for (let i = letters.length - 1; i > 0; i--) {
      const j = random(i + 1);
      [letters[i], letters[j]] = [letters[j], letters[i]];
    }

    if (!canChange || letters.join("") !== word) break;
  }

  return letters.join("");
}

/** "BR" -> 🇧🇷 */
export function flagEmoji(code) {
  return String(code)
    .toUpperCase()
    .split("")
    .map((letter) => String.fromCodePoint(0x1f1e6 + letter.charCodeAt(0) - 65))
    .join("");
}

/** A resposta bate com algum dos nomes aceitos? (sem acento, espaço ou "o/a" na frente) */
export function matchesAnswer(input, accepted) {
  const clean = (text) => normalizeWord(text).replace(/^(o|a|os|as) /, "").replace(/ /g, "");
  const wanted = clean(input);

  return Boolean(wanted) && accepted.some((name) => clean(name) === wanted);
}

/**
 * Resposta de charada: aceita "pente", "é o pente", "acho que é o pente"...
 */
export function matchesRiddle(input, accepted) {
  const text = normalizeWord(input).replace(/^(acho que e|acho que|sera que e|e|eh|seria|resposta)\s+/, "");
  // "pentes" também vale para "pente".
  return matchesAnswer(text, accepted) || (text.length > 3 && matchesAnswer(text.replace(/s$/, ""), accepted));
}

/** Dica progressiva: "B R _ _ _ L" (mostra as primeiras letras). */
export function revealHint(word, shown) {
  return [...word]
    .map((letter, i) => (letter === " " ? " " : i < shown ? letter.toUpperCase() : "_"))
    .join(" ");
}

/**
 * Conta do /matematica. Retorna { question, answer, reward }.
 * @param {(min: number, max: number) => number} random sorteia inteiro em [min, max)
 */
export function mathProblem(random = randomInt) {
  const between = (min, max) => random(min, max + 1);

  switch (random(0, 6)) {
    case 0: {
      const a = between(12, 99);
      const b = between(12, 99);
      return { question: `${a} + ${b}`, answer: a + b, reward: 30 };
    }
    case 1: {
      const a = between(60, 250);
      const b = between(11, 59);
      return { question: `${a} - ${b}`, answer: a - b, reward: 35 };
    }
    case 2: {
      const a = between(3, 15);
      const b = between(4, 25);
      return { question: `${a} × ${b}`, answer: a * b, reward: 45 };
    }
    case 3: {
      const divisor = between(3, 12);
      const answer = between(4, 20);
      return { question: `${divisor * answer} ÷ ${divisor}`, answer, reward: 45 };
    }
    case 4: {
      const a = between(5, 40);
      const b = between(2, 9);
      const c = between(2, 9);
      return { question: `${a} + ${b} × ${c}`, answer: a + b * c, reward: 60 };
    }
    default: {
      const a = between(2, 15);
      const b = between(2, 15);
      const c = between(2, 6);
      return { question: `(${a} + ${b}) × ${c}`, answer: (a + b) * c, reward: 60 };
    }
  }
}

/** Lê a resposta numérica ("1.234", "-5", "42") ou null. */
export function parseNumberAnswer(text) {
  const clean = String(text || "").trim().replace(/\./g, "").replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(clean)) return null;
  return Number(clean);
}
