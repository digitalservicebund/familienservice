/**
 * Keeps the Konfigurator answers in the browser's localStorage, so users can leave the Konfigurator
 * (e.g. to the homepage) and continue later. The answers never leave the device: they are neither
 * in the URL nor in a cookie, so no request to the server carries them.
 *
 * Runs in the browser only. "Angaben löschen" / "Neu starten" deletes them.
 */
import { facts, tasks } from "./data";
import { isDate } from "./deadline";
import { type Answers, isAsked } from "./engine";
import type { Fact, TaskMark, TaskMarks } from "./types";

export const STORAGE_KEY = "familienservice.konfigurator.antworten";
/** The marked steps ("Als erledigt markieren", "Das brauche ich nicht"), apart from the answers */
export const MARKS_KEY = "familienservice.konfigurator.schritte";

function knownValues(fact: Fact, given: unknown[], answers: Answers): string[] {
  if (fact.type === "date") {
    return given
      .filter((value): value is string => typeof value === "string" && isDate(value))
      .slice(0, 1);
  }
  const chosen = fact.answerOptions.filter(
    (answerOption) => isAsked(answerOption, answers) && given.includes(answerOption.value),
  );
  // E.g. "Minijob" and "Weiß ich nicht" from an old version: the definite answer counts
  const combinable = chosen.filter(({ exclusive }) => !exclusive);
  const values = (combinable.length > 0 ? combinable : chosen).map(({ value }) => value);
  return fact.type === "single" ? values.slice(0, 1) : values;
}

/**
 * Only known facts and values; anything else (old versions, manual edits) is dropped. So are the
 * answers to skipped questions and those not offered (see askIf), e.g. after an earlier answer was
 * changed.
 */
export function sanitizeAnswers(raw: unknown): Answers {
  const answers: Answers = {};
  if (typeof raw !== "object" || raw === null) return answers;
  // In order, so a question's askIf sees the answers it depends on
  for (const fact of facts) {
    const given: unknown = (raw as Record<string, unknown>)[fact.key];
    if (!Array.isArray(given) || !isAsked(fact, answers)) continue;
    const values = knownValues(fact, given, answers);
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

/** The marked steps; only known steps and marks. */
export function loadMarks(): TaskMarks {
  const marks: TaskMarks = {};
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(MARKS_KEY) ?? "null");
    if (typeof raw !== "object" || raw === null) return marks;
    for (const { id } of tasks) {
      const mark = (raw as Record<string, unknown>)[id];
      if (mark === "done" || mark === "not-needed") marks[id] = mark;
    }
  } catch {
    // See loadAnswers
  }
  return marks;
}

/** Marks a step, or opens it again without a mark. */
export function saveMark(taskId: number, mark?: TaskMark): void {
  const marks = loadMarks();
  if (mark) marks[taskId] = mark;
  else delete marks[taskId];
  try {
    localStorage.setItem(MARKS_KEY, JSON.stringify(marks));
  } catch {
    // See saveAnswers
  }
}

/** Forgets everything: the answers and the marked steps. */
export function clearAnswers(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(MARKS_KEY);
  } catch {
    // See saveAnswers
  }
}
