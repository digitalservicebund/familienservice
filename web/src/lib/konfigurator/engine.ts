import { tasks } from "./data";
import type { AnswerOption, Expression, Fact, Task } from "./types";

/** Fact.key -> chosen values */
export type Answers = Record<string, string[]>;

/** met / unmet once the answers decide it, open while answers are missing */
export type Status = "met" | "open" | "unmet";

/** "Weiß ich nicht" and "Möchte ich nicht sagen": such an answer never rules anything out */
export const UNKNOWN_VALUES = ["weiss_nicht", "keine_angabe"];

/** Whether the question is asked, or the answer offered: its askIf is met or still open. */
export function isAsked({ askIf }: Fact | AnswerOption, answers: Answers): boolean {
  return !askIf || evaluate(askIf, answers) !== "unmet";
}

/**
 * Three-valued: a condition on an unanswered question is open (unless the question is skipped,
 * then nothing is chosen), and so is one on an unknown answer (see UNKNOWN_VALUES). "all" is unmet
 * as soon as one part is unmet, "any" met as soon as one part is met, "not" turns met and unmet
 * around and keeps open.
 */
export function evaluate(expression: Expression, answers: Answers): Status {
  if ("fact" in expression) {
    const { fact, matchingValues } = expression;
    if (!Object.hasOwn(answers, fact.key)) return isAsked(fact, answers) ? "open" : "unmet";
    const chosen = answers[fact.key] ?? [];
    if (chosen.some((value) => matchingValues.includes(value))) return "met";
    return chosen.some((value) => UNKNOWN_VALUES.includes(value)) ? "open" : "unmet";
  }
  if ("not" in expression) {
    const status = evaluate(expression.not, answers);
    return status === "met" ? "unmet" : status === "unmet" ? "met" : "open";
  }

  if ("all" in expression) {
    const statuses = expression.all.map((part) => evaluate(part, answers));
    if (statuses.includes("unmet")) return "unmet";
    return statuses.includes("open") ? "open" : "met";
  }
  const statuses = expression.any.map((part) => evaluate(part, answers));
  if (statuses.includes("met")) return "met";
  return statuses.includes("open") ? "open" : "unmet";
}

/** The questions whose unknown answer (see UNKNOWN_VALUES) keeps the expression open */
function openByUnknown(expression: Expression, answers: Answers): Fact[] {
  if (evaluate(expression, answers) !== "open") return [];
  if ("fact" in expression) {
    return Object.hasOwn(answers, expression.fact.key) ? [expression.fact] : [];
  }
  if ("not" in expression) return openByUnknown(expression.not, answers);
  const parts = "all" in expression ? expression.all : expression.any;
  return parts.flatMap((part) => openByUnknown(part, answers));
}

/**
 * The questions with an unknown answer because of which the task may not apply. None if it applies
 * for sure, or if a question is only not answered yet.
 */
export function unknownFacts(task: Task, answers: Answers): Fact[] {
  return task.rule ? [...new Set(openByUnknown(task.rule.condition, answers))] : [];
}

/**
 * "Trifft vielleicht zu": because of an unknown answer (see unknownFacts), or because the answers
 * are not enough to be sure (see Rule.certainIf).
 */
export function mayNotApply(task: Task, answers: Answers): boolean {
  if (unknownFacts(task, answers).length > 0) return true;
  const { condition, certainIf } = task.rule ?? {};
  if (!condition || !certainIf) return false;
  const status = evaluate(condition, answers);
  const certain = evaluate(certainIf, answers);
  return (status === "met" && certain !== "met") || (status === "open" && certain === "unmet");
}

/** The child is born and the task was only relevant before: it lies in the past. */
export function isPast(task: Task, answers: Answers): boolean {
  return Boolean(task.beforeBirth) && (answers.kind_geboren ?? []).includes("ja");
}

export function getRelevantTasks(answers: Answers): Task[] {
  return tasks.filter(
    (task) =>
      // Tasks without a rule are always relevant
      !task.rule ||
      // Otherwise relevant while its rule is met or still open
      evaluate(task.rule.condition, answers) !== "unmet",
  );
}
