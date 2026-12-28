/**
 * The personal checklist from the answers: the relevant tasks, ahead, past and marked.
 * Pure function on top of the engine, so it runs in the browser (and in tests) alike.
 */
import { type Answers, getRelevantTasks, isPast } from "./engine";
import type { Task, TaskMarks } from "./types";

export type Checklist = {
  /** The relevant tasks still ahead */
  tasks: Task[];
  /** The relevant tasks that lie in the past ("Vergangene Schritte"), see isPast */
  pastTasks: Task[];
  /** The tasks the user marked, ahead or past: they are in none of the lists above */
  doneTasks: Task[];
  notNeededTasks: Task[];
};

export function createChecklist(answers: Answers, marks: TaskMarks = {}): Checklist {
  const relevantTasks = getRelevantTasks(answers);
  const openTasks = relevantTasks.filter((task) => !marks[task.id]);
  return {
    tasks: openTasks.filter((task) => !isPast(task, answers)),
    pastTasks: openTasks.filter((task) => isPast(task, answers)),
    doneTasks: relevantTasks.filter((task) => marks[task.id] === "done"),
    notNeededTasks: relevantTasks.filter((task) => marks[task.id] === "not-needed"),
  };
}

/**
 * Event "Checkliste erzeugt", dispatched on `document` whenever the result page shows a
 * checklist. Hook for measuring (e.g. a privacy-friendly counter); the detail deliberately holds
 * no answers and nothing derived from them except the number of relevant tasks (past and
 * marked ones included).
 */
export const CHECKLIST_CREATED = "konfigurator:checkliste-erzeugt";

export type ChecklistCreatedDetail = { taskCount: number };

export function dispatchChecklistCreated(target: EventTarget, checklist: Checklist): void {
  target.dispatchEvent(
    new CustomEvent<ChecklistCreatedDetail>(CHECKLIST_CREATED, {
      detail: { taskCount: Object.values(checklist).flat().length },
    }),
  );
}
