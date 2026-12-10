/**
 * The personal checklist from the answers: status per Familienleistung and the relevant tasks.
 * Pure function on top of the engine, so it runs in the browser (and in tests) alike.
 */
import { familienleistungen } from "./data";
import { type Answers, type Status, evaluateFamilienleistung, getRelevantTasks } from "./engine";
import type { Task } from "./types";

export type Checklist = {
  /** Familienleistung.slug -> status */
  statuses: Record<string, Status>;
  tasks: Task[];
};

export function createChecklist(answers: Answers): Checklist {
  return {
    statuses: Object.fromEntries(
      familienleistungen.map((familienleistung) => [
        familienleistung.slug,
        evaluateFamilienleistung(familienleistung, answers),
      ]),
    ),
    tasks: getRelevantTasks(answers),
  };
}

/**
 * Event "Checkliste erzeugt", dispatched on `document` whenever the result page shows a
 * checklist. Hook for measuring (e.g. a privacy-friendly counter); the detail deliberately holds
 * no answers and nothing derived from them except the number of tasks.
 */
export const CHECKLIST_CREATED = "konfigurator:checkliste-erzeugt";

export type ChecklistCreatedDetail = { taskCount: number };

export function dispatchChecklistCreated(target: EventTarget, checklist: Checklist): void {
  target.dispatchEvent(
    new CustomEvent<ChecklistCreatedDetail>(CHECKLIST_CREATED, {
      detail: { taskCount: checklist.tasks.length },
    }),
  );
}
