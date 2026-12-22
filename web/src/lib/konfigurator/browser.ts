/**
 * The Konfigurator in the browser. The server renders the questions and all possible results
 * without knowing any answers; these functions read and store the answers on the device (see
 * ./storage.ts), run the engine and show what applies. Nothing is sent to the server.
 *
 * Each page hides its interactive part (`hidden`) until its function has run, so without
 * JavaScript nothing can be entered (and sent along with a form) by accident.
 */
import { createChecklist, dispatchChecklistCreated } from "./checklist";
import {
  dateFromParts,
  deadlineStatus,
  deadlineText,
  formatDate,
  recommendationText,
  today,
} from "./deadline";
import type { Answers } from "./engine";
import { clearAnswers, loadAnswers, saveAnswers } from "./storage";
import { facts, tasks } from "./data";
import { nextPath, previousPath, resumePath } from "./urls";

type Options = {
  navigate?: (path: string) => void;
  /** The day to compare the deadlines with, YYYY-MM-DD (default: today) */
  on?: string;
};

function defaultNavigate(path: string): void {
  window.location.assign(path);
}

/**
 * The back/forward cache restores a page as it was left, e.g. the result with the answers after
 * "Zurücksetzen". Reload such pages, so they show the answers as stored now.
 */
export function reloadWhenRestoredFromCache(
  target: EventTarget = window,
  reload = () => window.location.reload(),
): void {
  target.addEventListener("pageshow", (event) => {
    if ((event as PageTransitionEvent).persisted) reload();
  });
}

/** Links/buttons with data-konfigurator-reset forget the answers before they lead on. */
function initReset(root: ParentNode): void {
  for (const element of root.querySelectorAll("[data-konfigurator-reset]")) {
    element.addEventListener("click", () => clearAnswers());
  }
}

/** Homepage: "Weiter, wo Sie aufgehört haben" instead of "Zum Konfigurator" if answers exist. */
export function initHomepage(root: ParentNode = document): void {
  const answers = loadAnswers();
  if (Object.keys(answers).length === 0) return;

  const start = root.querySelector<HTMLElement>("[data-konfigurator-start]");
  const resume = root.querySelector<HTMLElement>("[data-konfigurator-resume]");
  const resumeLink = resume?.querySelector<HTMLAnchorElement>("[data-konfigurator-resume-link]");
  if (!start || !resume || !resumeLink) return;

  resumeLink.href = resumePath(answers);
  start.hidden = true;
  resume.hidden = false;
  initReset(resume);
}

const SELECT_ONE = "Bitte wählen Sie mindestens eine Antwort aus.";
const VALID_DATE = "Bitte geben Sie ein gültiges Datum ein, zum Beispiel 12 3 2027.";

/** The date fields (day, month, year) of a KERN date input */
function dateParts(form: HTMLFormElement): HTMLInputElement[] {
  return ["day", "month", "year"].flatMap(
    (part) => form.querySelector<HTMLInputElement>(`input[data-date-part="${part}"]`) ?? [],
  );
}

/**
 * Question page: preselects the stored answer, stores the chosen one and goes on to the next
 * question that is asked with the answers (see Fact.askIf). The back link leads to the previous one.
 * The date sets whether the child is born: up to today it is.
 */
export function initFactPage(
  root: ParentNode = document,
  { navigate = defaultNavigate, on = today() }: Options = {},
): void {
  const form = root.querySelector<HTMLFormElement>("form[data-konfigurator-fact]");
  const fact = facts.find((other) => other.key === form?.dataset.konfiguratorFact);
  if (!form || !fact) return;

  const inputs =
    fact.type === "date"
      ? dateParts(form)
      : [...form.querySelectorAll<HTMLInputElement>(`input[name="${fact.key}"]`)];
  const stored = loadAnswers()[fact.key] ?? [];
  if (fact.type === "date") {
    // YYYY-MM-DD -> day, month, year as written: 1 3 2027
    const [year, month, day] = stored[0]?.split("-") ?? [];
    [day, month, year].forEach((value, index) => {
      if (inputs[index]) inputs[index].value = value ? String(Number(value)) : "";
    });
  } else {
    for (const input of inputs) input.checked = stored.includes(input.value);
  }

  const back = root.querySelector<HTMLAnchorElement>("[data-konfigurator-back]");
  if (back) back.href = previousPath(fact, loadAnswers());

  // E.g. "Wann wurde Ihr Kind geboren?" once the child is born
  const born = loadAnswers().kind_geboren?.[0];
  const question = born === "ja" ? fact.questionAfterBirth : born ? fact.questionBeforeBirth : "";
  const heading = form.querySelector("[data-question]");
  if (question && heading) heading.textContent = question;

  // Checkboxes can't require "at least one" by themselves, nor can three fields require a date
  const [first] = inputs;
  if (fact.type !== "single" && first) {
    for (const input of inputs) {
      for (const type of ["change", "input"]) {
        input.addEventListener(type, () => first.setCustomValidity(""));
      }
    }
  }
  const invalid = (message: string) => {
    first?.setCustomValidity(message);
    form.reportValidity();
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    let values: string[];
    if (fact.type === "date") {
      const [day = "", month = "", year = ""] = inputs.map((input) => input.value);
      const date = dateFromParts(day, month, year);
      if (!date) return invalid(VALID_DATE);
      values = [date];
    } else {
      values = inputs.filter((input) => input.checked).map((input) => input.value);
      if (fact.type === "multiple" && values.length === 0) return invalid(SELECT_ONE);
    }
    const answers = { ...loadAnswers(), [fact.key]: values };
    // The date decides whether the child is born: changing it changes that answer too
    if (fact.type === "date") answers.kind_geboren = [values[0] <= on ? "ja" : "nein"];
    saveAnswers(answers);
    navigate(nextPath(fact, loadAnswers()));
  });
  form.hidden = false;
}

/**
 * A card: the deadline in the date field, a badge if it runs out soon or has (see ./deadline.ts),
 * and the recommendation in its own info badge.
 */
function showDeadline(card: HTMLElement, answers: Answers, on: string): void {
  const task = tasks.find((other) => String(other.id) === card.dataset.taskId);
  if (!task) return;

  const text = deadlineText(task, answers);
  const deadline = card.querySelector<HTMLElement>("[data-deadline]");
  const deadlineTextElement = card.querySelector("[data-deadline-text]");
  if (deadline && deadlineTextElement) {
    deadline.hidden = !text;
    deadlineTextElement.textContent = text ?? "";
  }

  const status = deadlineStatus(task, answers, on);
  for (const badge of card.querySelectorAll<HTMLElement>("[data-status]")) {
    badge.hidden = badge.dataset.status !== status;
  }

  const recommendation = recommendationText(task, answers);
  const recommendationBadge = card.querySelector<HTMLElement>("[data-recommendation]");
  const recommendationTextElement = card.querySelector("[data-recommendation-text]");
  if (recommendationBadge && recommendationTextElement) {
    recommendationBadge.hidden = !recommendation;
    recommendationTextElement.textContent = recommendation ?? "";
  }

  const footer = card.querySelector<HTMLElement>("[data-card-footer]");
  if (footer) footer.hidden = !status && !recommendation;
}

/** "Ihr Geburtstermin: …", or the birthday once the child is born */
function showReferenceDate(root: ParentNode, answers: Answers): void {
  const element = root.querySelector<HTMLElement>("[data-reference-date]");
  const date = answers.bezugsdatum?.[0];
  if (!element) return;
  element.hidden = !date;
  if (!date) return;

  const born = (answers.kind_geboren ?? []).includes("ja");
  const label = element.querySelector("[data-reference-date-label]");
  const text = element.querySelector("[data-reference-date-text]");
  if (label) label.textContent = born ? "Geburtsdatum Ihres Kindes" : "Ihr Geburtstermin";
  if (text) text.textContent = formatDate(date);
}

/**
 * Result page: shows the relevant tasks as cards with their deadlines, those in the past in
 * "Vergangene Schritte".
 */
export function initResultPage(root: ParentNode = document, { on = today() }: Options = {}): void {
  const result = root.querySelector<HTMLElement>("[data-konfigurator-result]");
  if (!result) return;

  const answers = loadAnswers();
  const checklist = createChecklist(answers);

  // Every task is rendered among the next steps, those only relevant before the birth also among
  // the past ones
  const show = (selector: string, shown: { id: number }[]) => {
    const ids = new Set(shown.map((task) => String(task.id)));
    for (const card of result.querySelectorAll<HTMLElement>(`${selector} [data-task-id]`)) {
      card.hidden = !ids.has(card.dataset.taskId ?? "");
      if (!card.hidden) showDeadline(card, answers, on);
    }
  };
  show("[data-tasks]", checklist.tasks);
  show("[data-past-tasks]", checklist.pastTasks);

  const count = result.querySelector<HTMLElement>("[data-task-count]");
  if (count) count.textContent = `${checklist.tasks.length} Schritte`;
  const past = result.querySelector<HTMLElement>("[data-past-tasks]");
  if (past) past.hidden = checklist.pastTasks.length === 0;
  const pastCount = result.querySelector<HTMLElement>("[data-past-task-count]");
  if (pastCount) pastCount.textContent = String(checklist.pastTasks.length);

  showReferenceDate(root, answers);
  result.hidden = false;
  dispatchChecklistCreated(result.ownerDocument ?? document, checklist);
}
