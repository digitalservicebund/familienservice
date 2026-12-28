/**
 * Keeps the Konfigurator answers in the browser's localStorage, so users can leave the Konfigurator
 * (e.g. to the homepage) and continue later. The answers never leave the device: they are neither
 * in the URL nor in a cookie, so no request to the server carries them.
 *
 * Runs in the browser only. "Angaben löschen" / "Neu starten" deletes them.
 */
import { facts } from "./data";
import { isDate } from "./deadline";
import { type Answers, isAsked } from "./engine";
import type { Fact } from "./types";

export const STORAGE_KEY = "familienservice.konfigurator.antworten";

function knownValues(fact: Fact, given: unknown[]): string[] {
  if (fact.type === "date") {
    return given
      .filter((value): value is string => typeof value === "string" && isDate(value))
      .slice(0, 1);
  }
  const values = fact.answerOptions
    .map((answerOption) => answerOption.value)
    .filter((value) => given.includes(value));
  return fact.type === "single" ? values.slice(0, 1) : values;
}

/**
 * Only known facts and values; anything else (old versions, manual edits) is dropped. So are the
 * answers to skipped questions (see Fact.askIf), e.g. after an earlier answer was changed.
 */
export function sanitizeAnswers(raw: unknown): Answers {
  const answers: Answers = {};
  if (typeof raw !== "object" || raw === null) return answers;
  // In order, so a question's askIf sees the answers it depends on
  for (const fact of facts) {
    const given: unknown = (raw as Record<string, unknown>)[fact.key];
    if (!Array.isArray(given) || !isAsked(fact, answers)) continue;
    const values = knownValues(fact, given);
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
