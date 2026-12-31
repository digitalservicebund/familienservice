/**
 * The Konfigurator in the browser. The server renders the questions and all possible results
 * without knowing any answers; these functions read and store the answers on the device (see
 * ./storage.ts), run the engine and show what applies. Nothing is sent to the server.
 *
 * Each page hides its interactive part (`hidden`) until its function has run, so without
 * JavaScript nothing can be entered (and sent along with a form) by accident.
 */
import { type Checklist, createChecklist, dispatchChecklistCreated } from "./checklist";
import {
  dateFromParts,
  deadlineList,
  deadlineStatus,
  deadlineText,
  formatDate,
  isDueDateLongPast,
  recommendationText,
  today,
} from "./deadline";
import { type Answers, isAsked, mayNotApply, unknownFacts } from "./engine";
import { answersFromFragment, shareUrl } from "./share";
import { clearAnswers, loadAnswers, loadMarks, saveAnswers, saveMark } from "./storage";
import type { Fact, Task, TaskMark } from "./types";
import { facts, shortLabels, tasks } from "./data";
import { KONFIGURATOR_PATH, factProgress, nextPath, previousPath, resumePath } from "./urls";

/** What sharing needs from `navigator`: copying to the clipboard. */
type ShareNavigator = {
  clipboard?: Pick<Clipboard, "writeText">;
};

type Options = {
  navigate?: (path: string) => void;
  /** The day to compare the deadlines with, YYYY-MM-DD (default: today) */
  on?: string;
  /** The result page was opened with a shared link (see importSharedAnswers) */
  shared?: boolean;
  navigator?: ShareNavigator;
  /** "PDF herunterladen" (default: the browser's print dialog, which can save as PDF) */
  print?: () => void;
};

function defaultNavigate(path: string): void {
  window.location.assign(path);
}

/**
 * The back/forward cache restores a page as it was left, e.g. the result with the answers after
 * "Angaben löschen". Reload such pages, so they show the answers as stored now.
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

/** The buttons with data-dialog-close close their dialog. */
function initDialogClose(dialog: HTMLDialogElement): void {
  for (const close of dialog.querySelectorAll("[data-dialog-close]")) {
    close.addEventListener("click", () => dialog.close());
  }
}

/**
 * "Angaben löschen" below every Konfigurator page, only shown if answers or marked steps are stored: asks in a
 * dialog, deletes them and leads back to the start of the Konfigurator.
 */
export function initDeleteAnswers(
  root: ParentNode = document,
  { navigate = defaultNavigate }: Pick<Options, "navigate"> = {},
): void {
  const element = root.querySelector<HTMLElement>("[data-delete-answers]");
  const dialog = element?.querySelector<HTMLDialogElement>("[data-delete-dialog]");
  if (!element || !dialog) return;

  element.hidden = Object.keys({ ...loadAnswers(), ...loadMarks() }).length === 0;
  element.querySelector("[data-delete-open]")?.addEventListener("click", () => dialog.showModal());
  initDialogClose(dialog);
  dialog.querySelector("[data-delete-confirm]")?.addEventListener("click", () => {
    clearAnswers();
    navigate(KONFIGURATOR_PATH);
  });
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
const EMPTY_DATE = "Das Datum darf nicht leer sein.";
const VALID_DATE = "Bitte geben Sie ein gültiges Datum ein, zum Beispiel 12 3 2027.";
const BORN_IN_FUTURE =
  "Das Geburtsdatum darf nicht in der Zukunft liegen. Wenn Ihr Kind noch nicht geboren ist, gehen Sie zurück und ändern Sie Ihre Antwort.";
const DUE_DATE_LONG_PAST =
  "Der errechnete Geburtstermin liegt mehr als 3 Wochen zurück. Wenn Ihr Kind schon geboren ist, gehen Sie zurück und ändern Sie Ihre Antwort.";

/** The error message if the date contradicts the answer to "Ist das Kind schon geboren?" */
function dateContradiction(date: string, born: string | undefined, on: string): string | undefined {
  if (born === "ja" && date > on) return BORN_IN_FUTURE;
  if (born === "nein" && isDueDateLongPast(date, on)) return DUE_DATE_LONG_PAST;
  return undefined;
}

/** The date fields (day, month, year) of a KERN date input */
function dateParts(form: HTMLFormElement): HTMLInputElement[] {
  return ["day", "month", "year"].flatMap(
    (part) => form.querySelector<HTMLInputElement>(`input[data-date-part="${part}"]`) ?? [],
  );
}

/** Shows the error message of a KERN date input and marks its fields, or removes both. */
function showDateError(form: HTMLFormElement, message?: string): void {
  const error = form.querySelector<HTMLElement>("[data-date-error]");
  const text = error?.querySelector("[data-date-error-text]");
  if (!error || !text) return;
  error.hidden = !message;
  text.textContent = message ?? "";
  error.closest("fieldset")?.classList.toggle("kern-fieldset--error", Boolean(message));
  for (const input of dateParts(form)) {
    input.classList.toggle("kern-form-input__input--error", Boolean(message));
    if (message) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
  }
}

/** "Frage 3 von 9", without the questions that are skipped */
function showProgress(root: ParentNode, fact: Fact, answers: Answers): void {
  const element = root.querySelector<HTMLElement>("[data-konfigurator-progress]");
  const bar = element?.querySelector("progress");
  const label = element?.querySelector("label");
  if (!element || !bar || !label) return;
  const { value, max } = factProgress(fact, answers);
  bar.max = max;
  bar.value = value;
  label.textContent = `Frage ${value} von ${max}`;
  element.hidden = false;
}

/** Choosing e.g. "Nichts davon" removes the other choices, and choosing another one removes it. */
function initExclusiveOptions(fact: Fact, inputs: HTMLInputElement[]): void {
  const isExclusive = ({ value }: HTMLInputElement) =>
    fact.answerOptions.some((option) => option.value === value && option.exclusive);
  for (const input of inputs) {
    input.addEventListener("change", () => {
      if (!input.checked) return;
      for (const other of inputs) {
        if (other !== input && (isExclusive(input) || isExclusive(other))) other.checked = false;
      }
    });
  }
}

/**
 * Question page: preselects the stored answer, stores the chosen one and goes on to the next
 * question that is asked with the answers (see Fact.askIf). The back link leads to the previous one.
 * A date that contradicts whether the child is born is not stored but shows an error. If that
 * answer changes, the stored date is deleted.
 */
export function initFactPage(
  root: ParentNode = document,
  { navigate = defaultNavigate, on = today() }: Options = {},
): void {
  const form = root.querySelector<HTMLFormElement>("form[data-konfigurator-fact]");
  const fact = facts.find((other) => other.key === form?.dataset.konfiguratorFact);
  if (!form || !fact) return;

  // E.g. no "Frühgeburt" before the birth
  for (const option of fact.answerOptions) {
    if (isAsked(option, loadAnswers())) continue;
    form.querySelector(`input[value="${option.value}"]`)?.closest(".kern-form-check")?.remove();
  }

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

  if (fact.type === "multiple") initExclusiveOptions(fact, inputs);

  const back = root.querySelector<HTMLAnchorElement>("[data-konfigurator-back]");
  if (back) back.href = previousPath(fact, loadAnswers());
  showProgress(root, fact, loadAnswers());

  // E.g. "Wann wurde Ihr Kind geboren?" once the child is born
  const born = loadAnswers().kind_geboren?.[0];
  const question = born === "ja" ? fact.questionAfterBirth : born ? fact.questionBeforeBirth : "";
  const heading = form.querySelector("[data-question]");
  if (question && heading) heading.textContent = question;

  // Checkboxes can't require "at least one" by themselves, nor can three fields require a date
  const [first] = inputs;
  const invalid = (message: string) => {
    if (fact.type === "date") {
      showDateError(form, message);
      first?.focus();
    } else {
      first?.setCustomValidity(message);
      form.reportValidity();
    }
  };
  if (fact.type !== "single" && first) {
    const clear = () => (fact.type === "date" ? showDateError(form) : first.setCustomValidity(""));
    for (const input of inputs) {
      for (const type of ["change", "input"]) input.addEventListener(type, clear);
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    let values: string[];
    if (fact.type === "date") {
      const [day = "", month = "", year = ""] = inputs.map((input) => input.value);
      if (![day, month, year].some((part) => part.trim())) return invalid(EMPTY_DATE);
      const date = dateFromParts(day, month, year);
      if (!date) return invalid(VALID_DATE);
      const contradiction = dateContradiction(date, born, on);
      if (contradiction) return invalid(contradiction);
      values = [date];
    } else {
      values = inputs.filter((input) => input.checked).map((input) => input.value);
      if (fact.type === "multiple" && values.length === 0) return invalid(SELECT_ONE);
    }
    const answers = { ...loadAnswers(), [fact.key]: values };
    // The due date is not the birthday (and the other way round): ask for the date again
    if (fact.key === "kind_geboren" && values[0] !== stored[0]) delete answers.bezugsdatum;
    saveAnswers(answers);
    navigate(nextPath(fact, loadAnswers()));
  });
  form.hidden = false;
}

/**
 * A card, or the facts on a detail page: the deadline in the date field, a badge if it runs out
 * soon or has (see ./deadline.ts; not on marked steps), the recommendation, and for whom the step
 * is if it may not apply.
 */
function updateCard(card: HTMLElement, answers: Answers, on: string, mark?: TaskMark): void {
  const task = tasks.find((other) => String(other.id) === card.dataset.taskId);
  if (!task) return;

  const text = deadlineText(task, answers);
  const deadline = card.querySelector<HTMLElement>("[data-deadline]");
  const deadlineTextElement = card.querySelector("[data-deadline-text]");
  if (deadline && deadlineTextElement) {
    deadline.hidden = !text;
    deadlineTextElement.textContent = text ?? "";
  }
  const list = card.querySelector<HTMLElement>("[data-deadline-list]");
  if (list) {
    const items = deadlineList(task, answers).map((item) => {
      const element = list.ownerDocument.createElement("li");
      element.textContent = item;
      return element;
    });
    list.replaceChildren(...items);
    list.hidden = items.length === 0;
  }

  const status = mark ? undefined : deadlineStatus(task, answers, on);
  for (const badge of card.querySelectorAll<HTMLElement>("[data-status]")) {
    badge.hidden = badge.dataset.status !== status;
  }

  const recommendation = recommendationText(task, answers);
  const recommendationElement = card.querySelector<HTMLElement>("[data-recommendation]");
  const recommendationTextElement = card.querySelector("[data-recommendation-text]");
  if (recommendationElement && recommendationTextElement) {
    recommendationElement.hidden = !recommendation;
    recommendationTextElement.textContent = recommendation ?? "";
  }

  const uncertainElement = card.querySelector<HTMLElement>("[data-uncertain]");
  if (uncertainElement) uncertainElement.hidden = !mayNotApply(task, answers);

  const footer = card.querySelector<HTMLElement>("[data-card-footer]");
  if (footer) footer.hidden = !status;

  const markElement = card.querySelector<HTMLElement>("[data-task-mark]");
  if (markElement) updateMark(markElement, mark);
}

/**
 * "Als erledigt markieren" and "Das brauche ich nicht", or once marked: the mark as badge and "Als
 * offen markieren".
 */
function updateMark(element: HTMLElement, mark: TaskMark | undefined): void {
  for (const button of element.querySelectorAll<HTMLElement>("[data-mark]")) {
    button.hidden = Boolean(mark);
  }
  for (const badge of element.querySelectorAll<HTMLElement>("[data-mark-badge]")) {
    badge.hidden = badge.dataset.markBadge !== mark;
  }
  const reopen = element.querySelector<HTMLElement>("[data-mark-reopen]");
  if (reopen) reopen.hidden = !mark;
  element.hidden = false;
}

/** The buttons store the mark, or remove it, before onChange shows what is different. */
function initMark(
  element: HTMLElement,
  taskId: number,
  onChange: (mark: TaskMark | undefined) => void,
): void {
  for (const button of element.querySelectorAll<HTMLElement>("[data-mark], [data-mark-reopen]")) {
    button.addEventListener("click", () => {
      saveMark(taskId, button.dataset.mark as TaskMark | undefined);
      onChange(loadMarks()[taskId]);
    });
  }
}

/** Detail page of a step: its dates, like on its card, and the buttons to mark it. */
export function initTaskPage(
  root: ParentNode = document,
  { on = today() }: Pick<Options, "on"> = {},
): void {
  const facts = root.querySelector<HTMLElement>("[data-task-id]");
  if (!facts) return;
  updateCard(facts, loadAnswers(), on);
  const mark = root.querySelector<HTMLElement>("[data-task-mark]");
  if (!mark) return;
  const taskId = Number(facts.dataset.taskId);
  updateMark(mark, loadMarks()[taskId]);
  initMark(mark, taskId, (marked) => {
    updateMark(mark, marked);
    // The clicked button disappeared: the focus goes to what took its place
    mark.querySelector<HTMLElement>(marked ? "[data-mark-reopen]" : "[data-mark]")?.focus();
  });
}

/**
 * Explains why some of the shown steps may not apply: names the questions with the unknown answers.
 * Hidden if there are none. Steps that may not apply for another reason only say so on their card.
 */
function showUnknownNotice(root: ParentNode, shown: Task[], answers: Answers): void {
  const notice = root.querySelector<HTMLElement>("[data-unknown-notice]");
  const questions = notice?.querySelector("[data-unknown-questions]");
  if (!notice || !questions) return;
  const unknown = new Set(shown.flatMap((task) => unknownFacts(task, answers)));
  notice.hidden = unknown.size === 0;
  questions.textContent = facts
    .filter((fact) => unknown.has(fact))
    .map((fact) => shortLabels[fact.key])
    .join(", ");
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
 * Shared link (see ./share.ts): takes over the answers from the URL fragment into the storage and
 * removes them from the address bar. It is a new checklist, so the marked steps of the previous one
 * are deleted. A link without usable answers changes nothing. Returns whether the link held answers.
 */
export function importSharedAnswers({
  location,
  history,
}: Pick<Window, "location" | "history"> = window): boolean {
  if (!location.hash) return false;
  const answers = answersFromFragment(location.hash);
  history.replaceState(history.state, "", location.pathname + location.search);
  if (Object.keys(answers).length === 0) return false;
  clearAnswers();
  saveAnswers(answers);
  return true;
}

/**
 * "Teilen und Exportieren": "Link kopieren" opens a dialog that explains which answers the link
 * holds, with the link to copy; "PDF herunterladen" prints.
 */
function initShare(
  root: ParentNode,
  answers: Answers,
  navigator: ShareNavigator | undefined,
  print: () => void,
): void {
  const menu = root.querySelector<HTMLDetailsElement>("[data-share-menu]");
  const share = root.querySelector<HTMLElement>("[data-share]");
  const dialog = root.querySelector<HTMLDialogElement>("[data-share-dialog]");
  const link = dialog?.querySelector<HTMLInputElement>("[data-share-link]");
  const status = dialog?.querySelector<HTMLElement>("[data-share-status]");
  if (!menu || !share || !dialog || !link || !status) return;

  // Without answers there is nothing personal to share
  share.hidden = Object.keys(answers).length === 0;
  link.value = shareUrl(answers, dialog.ownerDocument.baseURI);

  // One line per answered question: its answers, or the date
  for (const item of dialog.querySelectorAll<HTMLElement>("[data-share-answer]")) {
    const fact = facts.find((other) => other.key === item.dataset.shareAnswer);
    const values = (fact && answers[fact.key]) ?? [];
    item.hidden = values.length === 0;
    const text = item.querySelector("[data-share-answer-text]");
    if (!fact || !text) continue;
    text.textContent =
      fact.type === "date"
        ? values.map((value) => formatDate(value)).join(", ")
        : values
            .map((value) => fact.answerOptions.find((option) => option.value === value)?.label)
            .join(", ");
    const label = item.querySelector("[data-share-answer-label]");
    if (fact.type === "date" && label && answers.kind_geboren?.includes("ja")) {
      label.textContent = "Geburtsdatum";
    }
  }

  menu.querySelector("[data-share-open]")?.addEventListener("click", () => {
    menu.open = false;
    status.textContent = "";
    const field = dialog.querySelector<HTMLElement>("[data-share-link-field]");
    if (field) field.hidden = true;
    dialog.showModal();
  });
  menu.querySelector("[data-share-print]")?.addEventListener("click", () => {
    menu.open = false;
    print();
  });

  initDialogClose(dialog);

  dialog.querySelector("[data-share-copy]")?.addEventListener("click", async () => {
    try {
      if (!navigator?.clipboard) throw new Error("No clipboard");
      await navigator.clipboard.writeText(link.value);
      status.textContent = "Der Link ist kopiert.";
    } catch {
      const field = dialog.querySelector<HTMLElement>("[data-share-link-field]");
      if (field) field.hidden = false;
      link.select();
      status.textContent = "Bitte kopieren Sie den Link selbst.";
    }
  });
}

function countText(count: number): string {
  return count === 1 ? "1 Schritt" : `${count} Schritte`;
}

const MARK_MESSAGES: Record<TaskMark | "open", string> = {
  done: "ist jetzt unter „Bereits erledigt“.",
  "not-needed": "ist jetzt unter „Brauche ich nicht“.",
  open: "ist wieder offen.",
};

/** Shows every step in the list it belongs to: ahead, past or marked. */
function showChecklist(result: HTMLElement, answers: Answers, on: string): Checklist {
  const marks = loadMarks();
  const checklist = createChecklist(answers, marks);

  // Every task is rendered in every list, only the past ones are those relevant before the birth
  const show = (selector: string, shown: Task[]) => {
    const list = result.querySelector<HTMLElement>(selector);
    if (!list) return;
    const ids = new Set(shown.map((task) => String(task.id)));
    for (const card of list.querySelectorAll<HTMLElement>("[data-task-id]")) {
      const id = card.dataset.taskId ?? "";
      card.hidden = !ids.has(id);
      if (!card.hidden) updateCard(card, answers, on, marks[id]);
    }
    // The next steps keep their heading, even if all are done
    if (selector !== "[data-tasks]") list.hidden = shown.length === 0;
  };
  show("[data-tasks]", checklist.tasks);
  show("[data-past-tasks]", checklist.pastTasks);
  show("[data-done-tasks]", checklist.doneTasks);
  show("[data-not-needed-tasks]", checklist.notNeededTasks);

  const count = result.querySelector<HTMLElement>("[data-task-count]");
  if (count) count.textContent = countText(checklist.tasks.length);
  const pastCount = result.querySelector<HTMLElement>("[data-past-task-count]");
  if (pastCount) pastCount.textContent = String(checklist.pastTasks.length);
  showUnknownNotice(result, [...checklist.tasks, ...checklist.pastTasks], answers);
  return checklist;
}

/**
 * The buttons on the cards. A marked card moves to another list, so the focus goes on to the title
 * of the next card (not to its button: a second key press must not mark that step, too), and the
 * status says where the step is now.
 */
function initCardMarks(result: HTMLElement, answers: Answers, on: string): void {
  for (const card of result.querySelectorAll<HTMLElement>("[data-task-id]")) {
    const element = card.querySelector<HTMLElement>("[data-task-mark]");
    const task = tasks.find((other) => String(other.id) === card.dataset.taskId);
    if (!element || !task) continue;
    initMark(element, task.id, (mark) => {
      const cards = [...(card.parentElement?.children ?? [])] as HTMLElement[];
      const index = cards.indexOf(card);
      const next =
        cards.slice(index + 1).find((other) => !other.hidden) ??
        cards.slice(0, index).findLast((other) => !other.hidden);
      showChecklist(result, answers, on);
      const status = result.querySelector("[data-mark-status]");
      if (status) status.textContent = `„${task.title}“ ${MARK_MESSAGES[mark ?? "open"]}`;
      (next ?? result).querySelector<HTMLElement>(next ? "h3" : "[data-task-count]")?.focus();
    });
  }
}

/**
 * Result page: shows the relevant tasks as cards with their deadlines, those in the past in
 * "Vergangene Schritte" and the marked ones in lists of their own.
 */
export function initResultPage(
  root: ParentNode = document,
  {
    on = today(),
    shared = false,
    navigator = globalThis.navigator,
    print = () => window.print(),
  }: Options = {},
): void {
  const result = root.querySelector<HTMLElement>("[data-konfigurator-result]");
  if (!result) return;

  const answers = loadAnswers();
  const checklist = showChecklist(result, answers, on);
  initCardMarks(result, answers, on);

  const sharedNotice = result.querySelector<HTMLElement>("[data-shared-notice]");
  if (sharedNotice) sharedNotice.hidden = !shared;

  showReferenceDate(root, answers);
  initShare(root, answers, navigator, print);
  result.hidden = false;
  dispatchChecklistCreated(result.ownerDocument ?? document, checklist);
}
