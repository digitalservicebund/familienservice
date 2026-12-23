import { tasks } from "./data";
import type { Expression, Fact, Task } from "./types";

/** Fact.key -> chosen values */
export type Answers = Record<string, string[]>;

/** met / unmet once the answers decide it, open while answers are missing */
export type Status = "met" | "open" | "unmet";

/** Whether the question is asked: its askIf is met or still open. */
export function isAsked(fact: Fact, answers: Answers): boolean {
  return !fact.askIf || evaluate(fact.askIf, answers) !== "unmet";
}

/**
 * Three-valued: a condition on an unanswered question is open (unless the question is skipped,
 * then nothing is chosen). "all" is unmet as soon as one part is unmet, "any" met as soon as one
 * part is met, "not" turns met and unmet around and keeps open.
 */
export function evaluate(expression: Expression, answers: Answers): Status {
  if ("fact" in expression) {
    const { fact, matchingValues } = expression;
    if (!Object.hasOwn(answers, fact.key)) return isAsked(fact, answers) ? "open" : "unmet";
    const chosen = answers[fact.key] ?? [];
    return chosen.some((value) => matchingValues.includes(value)) ? "met" : "unmet";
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
