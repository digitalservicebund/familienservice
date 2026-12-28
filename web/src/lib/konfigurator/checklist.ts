/**
 * The personal checklist from the answers: the relevant tasks, ahead and past.
 * Pure function on top of the engine, so it runs in the browser (and in tests) alike.
 */
import { type Answers, getRelevantTasks, isPast } from "./engine";
import type { Task } from "./types";

export type Checklist = {
  /** The relevant tasks still ahead */
  tasks: Task[];
  /** The relevant tasks that lie in the past ("Vergangene Schritte"), see isPast */
  pastTasks: Task[];
};

export function createChecklist(answers: Answers): Checklist {
  const relevantTasks = getRelevantTasks(answers);
  return {
    tasks: relevantTasks.filter((task) => !isPast(task, answers)),
    pastTasks: relevantTasks.filter((task) => isPast(task, answers)),
  };
}

/**
 * Event "Checkliste erzeugt", dispatched on `document` whenever the result page shows a
 * checklist. Hook for measuring (e.g. a privacy-friendly counter); the detail deliberately holds
 * no answers and nothing derived from them except the number of relevant tasks (past ones
 * included).
 */
export const CHECKLIST_CREATED = "konfigurator:checkliste-erzeugt";

export type ChecklistCreatedDetail = { taskCount: number };

export function dispatchChecklistCreated(target: EventTarget, checklist: Checklist): void {
  target.dispatchEvent(
    new CustomEvent<ChecklistCreatedDetail>(CHECKLIST_CREATED, {
      detail: { taskCount: checklist.tasks.length + checklist.pastTasks.length },
    }),
  );
}
