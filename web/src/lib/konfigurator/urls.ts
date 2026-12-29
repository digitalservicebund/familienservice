/**
 * Konfigurator user flow: an intro, one page per fact, then the result. The URLs carry no answers:
 * those stay in the browser (see ./storage.ts).
 */
import { type Answers, isAsked } from "./engine";
import { facts } from "./data";
import type { Fact, Task } from "./types";

export const KONFIGURATOR_PATH = "/konfigurator";
export const RESULT_PATH = `${KONFIGURATOR_PATH}/ergebnis`;

export function factPath(fact: Fact): string {
  return `${KONFIGURATOR_PATH}/${fact.key}`;
}

/** The detail page of a step, only for steps whose texts are published in the CMS */
export function taskPath(task: Task): string {
  return `${KONFIGURATOR_PATH}/schritt/${task.id}`;
}

/** The first question, e.g. for "Neu starten". */
export const FIRST_FACT_PATH = factPath(facts[0]);

/** The next question that is asked with these answers, or the result. */
export function nextPath(fact: Fact, answers: Answers): string {
  const next = facts.slice(facts.indexOf(fact) + 1).find((other) => isAsked(other, answers));
  return next ? factPath(next) : RESULT_PATH;
}

/** The previous question that is asked with these answers, or the intro. */
export function previousPath(fact: Fact, answers: Answers): string {
  const previous = facts
    .slice(0, Math.max(facts.indexOf(fact), 0))
    .findLast((other) => isAsked(other, answers));
  return previous ? factPath(previous) : KONFIGURATOR_PATH;
}

/**
 * "Frage 3 von 9": counts the questions that are asked with these answers. Those that depend on an
 * open answer count too, so the total only gets smaller along the way.
 */
export function factProgress(fact: Fact, answers: Answers): { value: number; max: number } {
  const asked = facts.filter((other) => other === fact || isAsked(other, answers));
  return { value: asked.indexOf(fact) + 1, max: asked.length };
}

/** Where to continue: the first unanswered question, or the result if all are answered. */
export function resumePath(answers: Answers): string {
  const unanswered = facts.find((fact) => !answers[fact.key] && isAsked(fact, answers));
  return unanswered ? factPath(unanswered) : RESULT_PATH;
}
