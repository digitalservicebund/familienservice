import { type FamilienleistungSlug, requirements, tasks } from "./data";
import type { Condition, Task } from "./types";

/** Fact.key -> chosen values */
export type Answers = Record<string, string[]>;

export type Evaluation =
  | { status: "met" }
  | { status: "open" }
  | { status: "unmet"; citation: string };

export type Status = Evaluation["status"];

function isMet(condition: Condition, answers: Answers): boolean {
  return (answers[condition.fact.key] ?? []).some((value) =>
    condition.matchingValues.includes(value),
  );
}

/**
 * A requirement is met if one of its conditions fits.
 * unmet as soon as a requirement can no longer be met (all its conditions answered, none fits),
 * met if every requirement is met, open otherwise.
 */
export function evaluateFamilienleistung(
  familienleistung: FamilienleistungSlug,
  answers: Answers,
): Evaluation {
  let anyOpen = false;

  for (const requirement of requirements[familienleistung]) {
    // One condition fits -> requirement met, check the next one
    if (requirement.some((condition) => isMet(condition, answers))) {
      continue;
    }

    // All answered, none fits -> requirement failed, the other requirements don't matter
    if (requirement.every((condition) => Object.hasOwn(answers, condition.fact.key))) {
      return {
        status: "unmet",
        citation: requirement.map((condition) => condition.citation).join(", "),
      };
    }

    // Some still unanswered -> may still be met; keep checking, a later one may fail
    anyOpen = true;
  }

  // None failed -> open if any is still open, otherwise all are met
  return { status: anyOpen ? "open" : "met" };
}

export function getRelevantTasks(answers: Answers): Task[] {
  return tasks.filter(
    (task) =>
      // Tasks without a Familienleistung are always relevant
      !task.familienleistung ||
      // Otherwise relevant while the requirements for its Familienleistung are met or still open
      evaluateFamilienleistung(task.familienleistung, answers).status !== "unmet",
  );
}
