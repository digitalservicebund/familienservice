/**
 * The Konfigurator in the browser. The server renders the questions and all possible results
 * without knowing any answers; these functions read and store the answers on the device (see
 * ./storage.ts), run the engine and show what applies. Nothing is sent to the server.
 *
 * Each page hides its interactive part (`hidden`) until its function has run, so without
 * JavaScript nothing can be entered (and sent along with a form) by accident.
 */
import { createChecklist, dispatchChecklistCreated } from "./checklist";
import { clearAnswers, loadAnswers, saveAnswers } from "./storage";
import { RESULT_PATH, resumePath } from "./urls";

type Options = { storage?: Storage; navigate?: (path: string) => void };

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
function initReset(root: ParentNode, storage: Storage | undefined): void {
  for (const element of root.querySelectorAll("[data-konfigurator-reset]")) {
    element.addEventListener("click", () => clearAnswers(storage));
  }
}

/** Homepage: "Weiter, wo Sie aufgehört haben" instead of "Zum Konfigurator" if answers exist. */
export function initHomepage(root: ParentNode = document, { storage }: Options = {}): void {
  const answers = loadAnswers(storage);
  if (Object.keys(answers).length === 0) return;

  const start = root.querySelector<HTMLElement>("[data-konfigurator-start]");
  const resume = root.querySelector<HTMLElement>("[data-konfigurator-resume]");
  const resumeLink = resume?.querySelector<HTMLAnchorElement>("[data-konfigurator-resume-link]");
  if (!start || !resume || !resumeLink) return;

  resumeLink.href = resumePath(answers);
  start.hidden = true;
  resume.hidden = false;
  initReset(resume, storage);
}

/** Question page: preselects the stored answer, stores the chosen one and goes on. */
export function initFactPage(
  root: ParentNode = document,
  { storage, navigate = defaultNavigate }: Options = {},
): void {
  const form = root.querySelector<HTMLFormElement>("form[data-konfigurator-fact]");
  const key = form?.dataset.konfiguratorFact;
  if (!form || !key) return;

  const stored = loadAnswers(storage)[key] ?? [];
  for (const input of form.querySelectorAll<HTMLInputElement>(`input[name="${key}"]`)) {
    input.checked = stored.includes(input.value);
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const values = [...form.querySelectorAll<HTMLInputElement>(`input[name="${key}"]:checked`)].map(
      (input) => input.value,
    );
    saveAnswers({ ...loadAnswers(storage), [key]: values }, storage);
    navigate(form.getAttribute("action") ?? RESULT_PATH);
  });
  form.hidden = false;
}

/** Result page: shows the given answers, the status per Familienleistung and the relevant tasks. */
export function initResultPage(root: ParentNode = document, { storage }: Options = {}): void {
  const result = root.querySelector<HTMLElement>("[data-konfigurator-result]");
  if (!result) return;

  const answers = loadAnswers(storage);
  const checklist = createChecklist(answers);

  let anyAnswer = false;
  for (const badge of result.querySelectorAll<HTMLElement>("[data-answer]")) {
    const [key, value] = (badge.dataset.answer ?? "").split("=");
    badge.hidden = !answers[key]?.includes(value);
    anyAnswer ||= !badge.hidden;
  }
  const noAnswers = result.querySelector<HTMLElement>("[data-no-answers]");
  if (noAnswers) noAnswers.hidden = anyAnswer;

  for (const item of result.querySelectorAll<HTMLElement>("[data-familienleistung]")) {
    const status = checklist.statuses[item.dataset.familienleistung ?? ""];
    for (const badge of item.querySelectorAll<HTMLElement>("[data-status]")) {
      badge.hidden = badge.dataset.status !== status;
    }
  }

  const taskIds = new Set(checklist.tasks.map((task) => String(task.id)));
  for (const item of result.querySelectorAll<HTMLElement>("[data-task-id]")) {
    item.hidden = !taskIds.has(item.dataset.taskId ?? "");
  }
  const count = result.querySelector<HTMLElement>("[data-task-count]");
  if (count) count.textContent = `${checklist.tasks.length} Schritte`;

  initReset(result, storage);
  result.hidden = false;
  dispatchChecklistCreated(result.ownerDocument ?? document, checklist);
}
