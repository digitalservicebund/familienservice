/**
 * Keeps the Konfigurator answers in the browser's localStorage, so users can leave the Konfigurator
 * (e.g. to the homepage) and continue later. The answers never leave the device: they are neither
 * in the URL nor in a cookie, so no request to the server carries them.
 *
 * Runs in the browser only. "Zurücksetzen" / "Neu starten" deletes them.
 */
import { facts } from "./data";
import type { Answers } from "./engine";

export const STORAGE_KEY = "familienservice.konfigurator.antworten";

/** Only known facts and values; anything else (old versions, manual edits) is dropped. */
export function sanitizeAnswers(raw: unknown): Answers {
  const answers: Answers = {};
  if (typeof raw !== "object" || raw === null) return answers;
  for (const fact of facts) {
    const given: unknown = (raw as Record<string, unknown>)[fact.key];
    if (!Array.isArray(given)) continue;
    const values = fact.answerOptions
      .map((answerOption) => answerOption.value)
      .filter((value) => given.includes(value));
    if (values.length > 0) answers[fact.key] = values;
  }
  return answers;
}

/** The stored answers; empty if there are none, they are unusable or storage is unavailable. */
export function loadAnswers(): Answers {
  try {
    return sanitizeAnswers(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null"));
  } catch {
    // Unusable JSON, or storage blocked: even accessing localStorage throws then (e.g. all site
    // data disabled)
    return {};
  }
}

export function saveAnswers(answers: Answers): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizeAnswers(answers)));
  } catch {
    // Storage full or blocked: the Konfigurator still works, it just can't be continued later
  }
}

export function clearAnswers(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // See saveAnswers
  }
}
