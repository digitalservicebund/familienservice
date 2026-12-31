// The Konfigurator in the browser, on the markup the server renders: the pages are rendered with
// Astro (in Node) and loaded into a jsdom window.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { JSDOM, VirtualConsole } from "jsdom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CHECKLIST_CREATED, type ChecklistCreatedDetail } from "./checklist";
import {
  importSharedAnswers,
  initDeleteAnswers,
  initFactPage,
  initHomepage,
  initResultPage,
  initTaskPage,
  reloadWhenRestoredFromCache,
} from "./browser";
import { tasks } from "./data";
import { MARKS_KEY, STORAGE_KEY, loadAnswers, loadMarks, saveAnswers, saveMark } from "./storage";
import { mockStrapi } from "../strapi-mock";
import HomePage from "../../pages/index.astro";
import FactPage from "../../pages/konfigurator/[fact].astro";
import ResultPage from "../../pages/konfigurator/ergebnis.astro";
import StartPage from "../../pages/konfigurator/index.astro";
import TaskPage from "../../pages/konfigurator/schritt/[id].astro";

let dom: JSDOM | undefined;
let window: JSDOM["window"];
let document: Document;

async function show(
  page: Parameters<AstroContainer["renderToString"]>[0],
  params = {},
  url = "http://localhost/",
) {
  // Every step has a detail page
  mockStrapi(tasks.map(({ content }) => ({ schluessel: content })));
  const container = await AstroContainer.create();
  const html = await container.renderToString(page, { params });
  // Scripts are not run (the test calls the init functions itself); jsdom's "navigation not
  // implemented" messages on link clicks are not forwarded to the console
  dom = new JSDOM(html, { url, virtualConsole: new VirtualConsole() });
  window = dom.window;
  document = window.document;
  // jsdom has no modal dialogs
  window.HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  window.HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
  // The page code creates its event with the global CustomEvent and stores the answers in the
  // global localStorage, as in the browser
  vi.stubGlobal("CustomEvent", window.CustomEvent);
  vi.stubGlobal("localStorage", window.localStorage);
}

function visible(selector: string): string[] {
  return [...document.querySelectorAll<HTMLElement>(selector)]
    .filter((element) => !element.closest("[hidden]"))
    .map((element) => element.textContent?.trim() ?? "");
}

afterEach(() => {
  vi.unstubAllGlobals();
  dom?.window.close();
  dom = undefined;
});

describe("homepage", () => {
  it("starts the Konfigurator without stored answers", async () => {
    await show(HomePage);

    initHomepage(document);

    expect(visible(".kern-btn")).toEqual(["Zum Konfigurator"]);
  });

  it("continues where the user left off, or starts over", async () => {
    await show(HomePage);
    saveAnswers({ kind_geboren: ["ja"] });

    initHomepage(document);

    expect(visible(".kern-btn")).toEqual(["Weiter, wo Sie aufgehört haben", "Neu starten"]);
    expect(document.querySelector("[data-konfigurator-resume-link]")?.getAttribute("href")).toBe(
      "/konfigurator/bezugsdatum",
    );

    document.querySelector<HTMLElement>("[data-konfigurator-reset]")?.click();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});

describe("question page", () => {
  function submit(): Event {
    const event = new window.Event("submit", { cancelable: true });
    document.querySelector("form")!.dispatchEvent(event);
    return event;
  }

  it("preselects the stored answer and shows the form", async () => {
    await show(FactPage, { fact: "familie" });
    saveAnswers({ familie: ["paar"] });

    initFactPage(document, { navigate: vi.fn() });

    const checked = document.querySelector<HTMLInputElement>("input:checked");
    expect(checked?.value).toBe("paar");
    expect(document.querySelector("form")?.hidden).toBe(false);
  });

  it("stores the answers next to the others and skips questions, without sending anything", async () => {
    await show(FactPage, { fact: "e1_erwerb" });
    saveAnswers({ familie: ["allein"] });
    const navigate = vi.fn();
    initFactPage(document, { navigate });

    document.querySelector<HTMLInputElement>('input[value="selbststaendig"]')!.checked = true;
    document.querySelector<HTMLInputElement>('input[value="minijob"]')!.checked = true;
    const event = submit();

    expect(event.defaultPrevented).toBe(true);
    expect(loadAnswers()).toEqual({
      familie: ["allein"],
      e1_erwerb: ["minijob", "selbststaendig"],
    });
    // Single parents are not asked about the other parent's work
    expect(navigate).toHaveBeenCalledWith("/konfigurator/e1_versicherung");
  });

  it.each([
    ["nein", false],
    ["ja", true],
  ])("offers Frühgeburt only once the child is born: %s", async (born, offered) => {
    await show(FactPage, { fact: "besonderheiten" });
    saveAnswers({ kind_geboren: [born] });

    initFactPage(document, { navigate: vi.fn() });

    const labels = [...document.querySelectorAll("form label")].map((l) => l.textContent?.trim());
    expect(labels).toContain("Zwillinge oder Mehrlinge");
    expect(labels).toContain("Behinderung des Kindes");
    expect(labels.includes("Frühgeburt")).toBe(offered);
  });

  it.each([
    ["besonderheiten", "keine", ["mehrlinge", "behinderung"]],
    ["e1_erwerb", "weiss_nicht", ["angestellt", "minijob"]],
    ["e2_erwerb", "weiss_nicht", ["angestellt", "minijob"]],
  ])("can't combine some answers with others: %s", async (fact, exclusive, others) => {
    await show(FactPage, { fact });
    initFactPage(document, { navigate: vi.fn() });
    const click = (value: string) =>
      document.querySelector<HTMLInputElement>(`input[value="${value}"]`)!.click();
    const checked = () =>
      [...document.querySelectorAll<HTMLInputElement>("input:checked")].map(({ value }) => value);

    for (const other of others) click(other);
    expect(checked()).toEqual(others);
    click(exclusive);
    expect(checked()).toEqual([exclusive]);
    click(others[0]);
    expect(checked()).toEqual([others[0]]);
  });

  it("asks for at least one answer to a multiple choice question", async () => {
    await show(FactPage, { fact: "besonderheiten" });
    const navigate = vi.fn();
    initFactPage(document, { navigate });

    submit();

    expect(navigate).not.toHaveBeenCalled();
    expect(loadAnswers()).toEqual({});
    expect(document.querySelector<HTMLInputElement>("input")?.validationMessage).toBe(
      "Bitte wählen Sie mindestens eine Antwort aus.",
    );
  });

  function dateParts(): HTMLInputElement[] {
    return ["day", "month", "year"].map((part) =>
      document.querySelector<HTMLInputElement>(`input[data-date-part="${part}"]`)!,
    );
  }

  it("stores a date from day, month and year", async () => {
    await show(FactPage, { fact: "bezugsdatum" });
    saveAnswers({ kind_geboren: ["nein"], bezugsdatum: ["2027-03-01"] });
    const navigate = vi.fn();
    initFactPage(document, { navigate, on: "2026-12-22" });
    const [day, month, year] = dateParts();
    expect([day.value, month.value, year.value]).toEqual(["1", "3", "2027"]);

    day.value = "15";
    month.value = "04";
    submit();

    expect(loadAnswers()).toEqual({ kind_geboren: ["nein"], bezugsdatum: ["2027-04-15"] });
    expect(navigate).toHaveBeenCalledWith("/konfigurator/familie");
  });

  // Today is 2026-12-22
  it.each([
    ["ja", "2026-12-22"],
    ["nein", "2026-12-23"],
    // Overdue, up to 3 weeks
    ["nein", "2026-12-22"],
    ["nein", "2026-12-01"],
  ])("keeps the answer '%s' with the date %s", async (born, date) => {
    await show(FactPage, { fact: "bezugsdatum" });
    saveAnswers({ kind_geboren: [born] });
    const navigate = vi.fn();
    initFactPage(document, { navigate, on: "2026-12-22" });
    const [day, month, year] = dateParts();

    [year.value, month.value, day.value] = date.split("-");
    submit();

    expect(loadAnswers()).toEqual({ kind_geboren: [born], bezugsdatum: [date] });
    expect(navigate).toHaveBeenCalledWith("/konfigurator/familie");
  });

  it.each([
    ["ja", "2026-12-23", "Das Geburtsdatum darf nicht in der Zukunft liegen."],
    ["nein", "2026-11-30", "Der errechnete Geburtstermin liegt mehr als 3 Wochen zurück."],
  ])("shows an error if '%s' contradicts the date %s", async (born, date, message) => {
    await show(FactPage, { fact: "bezugsdatum" });
    saveAnswers({ kind_geboren: [born] });
    const navigate = vi.fn();
    initFactPage(document, { navigate, on: "2026-12-22" });
    const [day, month, year] = dateParts();

    [year.value, month.value, day.value] = date.split("-");
    submit();

    expect(navigate).not.toHaveBeenCalled();
    expect(loadAnswers()).toEqual({ kind_geboren: [born] });
    expect(visible("[data-date-error]")).toEqual([expect.stringContaining(message)]);
  });

  it.each([
    ["nein", "ja"],
    ["ja", "nein"],
  ])("deletes the date if '%s' changes to '%s', and asks for it again", async (before, after) => {
    await show(FactPage, { fact: "kind_geboren" });
    saveAnswers({ kind_geboren: [before], bezugsdatum: ["2026-12-12"], familie: ["paar"] });
    const navigate = vi.fn();
    initFactPage(document, { navigate });

    document.querySelector<HTMLInputElement>(`input[value="${after}"]`)!.checked = true;
    submit();

    expect(loadAnswers()).toEqual({ kind_geboren: [after], familie: ["paar"] });
    expect(navigate).toHaveBeenCalledWith("/konfigurator/bezugsdatum");
  });

  it("keeps the date if the answer whether the child is born stays the same", async () => {
    const answers = { kind_geboren: ["nein"], bezugsdatum: ["2026-12-12"] };
    await show(FactPage, { fact: "kind_geboren" });
    saveAnswers(answers);
    initFactPage(document, { navigate: vi.fn() });

    submit();

    expect(loadAnswers()).toEqual(answers);
  });

  it("asks for the date of birth or the expected date, as the child is born or not", async () => {
    const questionFor = async (kindGeboren?: string) => {
      await show(FactPage, { fact: "bezugsdatum" });
      if (kindGeboren) saveAnswers({ kind_geboren: [kindGeboren] });
      initFactPage(document, { navigate: vi.fn() });
      return document.querySelector("[data-question]")?.textContent?.trim();
    };

    expect(await questionFor("ja")).toBe("Wann wurde Ihr Kind geboren?");
    expect(await questionFor("nein")).toBe("Wann ist der errechnete Geburtstermin?");
    expect(await questionFor()).toBe("Geburtsdatum bzw. errechneter Entbindungstermin");
  });

  it.each([
    ["", "", "", "Das Datum darf nicht leer sein."],
    ["12", "", "2027", "Bitte geben Sie ein gültiges Datum ein, zum Beispiel 12 3 2027."],
    ["30", "2", "2027", "Bitte geben Sie ein gültiges Datum ein, zum Beispiel 12 3 2027."],
    ["1", "13", "2027", "Bitte geben Sie ein gültiges Datum ein, zum Beispiel 12 3 2027."],
    ["32", "1", "2027", "Bitte geben Sie ein gültiges Datum ein, zum Beispiel 12 3 2027."],
  ])("shows an error for the date '%s' '%s' '%s'", async (d, m, y, message) => {
    await show(FactPage, { fact: "bezugsdatum" });
    const navigate = vi.fn();
    initFactPage(document, { navigate });
    const [day, month, year] = dateParts();
    expect(visible("[data-date-error]")).toEqual([]);

    [day.value, month.value, year.value] = [d, m, y];
    // As by clicking "Weiter": the browser's own validation must not get in the way
    document.querySelector("form")!.requestSubmit();

    expect(navigate).not.toHaveBeenCalled();
    expect(loadAnswers()).toEqual({});
    expect(visible("[data-date-error]")).toEqual([message]);
    expect(document.querySelectorAll(".kern-form-input__input--error")).toHaveLength(3);
    expect(document.querySelector(".kern-fieldset--error")).not.toBeNull();
    expect(document.activeElement).toBe(day);

    // Typing removes the error
    day.dispatchEvent(new window.Event("input"));
    expect(visible("[data-date-error]")).toEqual([]);
    expect(document.querySelector(".kern-form-input__input--error, .kern-fieldset--error")).toBe(
      null,
    );
  });

  it.each([
    // Nothing decided yet: every question may be asked
    ["kind_geboren", {}, "Frage 1 von 10", 1, 10],
    // Not born: every question may be asked too
    ["bezugsdatum", { kind_geboren: ["nein"] }, "Frage 2 von 10", 2, 10],
    // Single parent: no questions about the other parent
    ["e1_versicherung", { kind_geboren: ["ja"], familie: ["allein"] }, "Frage 5 von 8", 5, 8],
    // The last question
    [
      "besonderheiten",
      { kind_geboren: ["ja"], familie: ["allein"], einkommen: ["reicht"] },
      "Frage 7 von 7",
      7,
      7,
    ],
  ])("counts only the questions that are asked: %s", async (fact, answers, label, value, max) => {
    await show(FactPage, { fact });
    saveAnswers(answers as Record<string, string[]>);

    initFactPage(document, { navigate: vi.fn() });

    expect(visible("[data-konfigurator-progress] label")).toEqual([label]);
    const bar = document.querySelector("progress")!;
    expect([bar.value, bar.max]).toEqual([value, max]);
  });

  it("leads back to the previous question that was asked", async () => {
    await show(FactPage, { fact: "e1_versicherung" });
    saveAnswers({ familie: ["allein"] });

    initFactPage(document, { navigate: vi.fn() });

    expect(document.querySelector("[data-konfigurator-back]")?.getAttribute("href")).toBe(
      "/konfigurator/e1_erwerb",
    );
  });
});

describe("detail page of a step", () => {
  it("shows the deadline as date", async () => {
    await show(TaskPage, { id: "27" });
    saveAnswers({ kind_geboren: ["ja"], bezugsdatum: ["2026-12-12"] });

    initTaskPage(document);

    expect(visible("[data-deadline-text]")).toEqual(["bis 12.06.2027"]);
  });

  it("lists several deadlines, or shows the only one", async () => {
    const deadlines = async (e1: string, e2: string) => {
      await show(TaskPage, { id: "25" });
      saveAnswers({
        kind_geboren: ["ja"],
        bezugsdatum: ["2026-12-12"],
        familie: ["paar"],
        e1_versicherung: [e1],
        e2_versicherung: [e2],
      });
      initTaskPage(document);
      return [visible("[data-deadline-text]"), visible("[data-deadline-list] li")];
    };

    expect(await deadlines("gesetzlich", "privat")).toEqual([
      ["Die Frist hängt davon ab, wie Sie Ihr Kind versichern:"],
      [
        "Familienversicherung: keine feste Frist, bald anmelden",
        "Private Versicherung: bis 12.02.2027",
      ],
    ]);
    expect(await deadlines("privat", "privat")).toEqual([["bis 12.02.2027"], []]);
    expect(await deadlines("gesetzlich", "gesetzlich")).toEqual([[], []]);
  });

  it("shows the deadline as written without answers", async () => {
    await show(TaskPage, { id: "27" });

    initTaskPage(document);

    expect(visible("[data-deadline-text]")).toEqual(["bis 6 Monate nach der Geburt"]);
  });
});

describe("marking a step on its detail page", () => {
  const click = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();

  it.each([
    ["done", "Erledigt"],
    ["not-needed", "Brauche ich nicht"],
  ])("marks it as %s and opens it again", async (mark, badge) => {
    await show(TaskPage, { id: "7" });
    initTaskPage(document);
    const open = ["Als erledigt markieren", "Das brauche ich nicht"];
    expect(visible("[data-task-mark] button")).toEqual(open);
    expect(visible("[data-mark-badge]")).toEqual([]);

    click(`[data-mark="${mark}"]`);
    expect(loadMarks()).toEqual({ 7: mark });
    expect(visible("[data-mark-badge]")).toEqual([badge]);
    expect(visible("[data-task-mark] button")).toEqual(["Als offen markieren"]);
    expect(document.activeElement?.textContent?.trim()).toBe("Als offen markieren");

    click("[data-mark-reopen]");
    expect(loadMarks()).toEqual({});
    expect(visible("[data-task-mark] button")).toEqual(open);
    expect(document.activeElement?.textContent?.trim()).toBe("Als erledigt markieren");
  });

  it("shows the stored mark", async () => {
    await show(TaskPage, { id: "7" });
    saveMark(7, "done");

    initTaskPage(document);

    expect(visible("[data-mark-badge]")).toEqual(["Erledigt"]);
  });
});

describe("result page", () => {
  it("moves the marked steps, also past ones, into lists of their own", async () => {
    await show(ResultPage);
    saveAnswers({ kind_geboren: ["ja"] });
    saveMark(2, "done"); // Hebamme suchen, past
    saveMark(27, "done"); // Kindergeld beantragen
    saveMark(43, "not-needed"); // Frühe Hilfen nutzen

    initResultPage(document);

    const done = ["Hebamme suchen", "Kindergeld beantragen"];
    expect(titles("[data-done-tasks]")).toEqual(done);
    expect(titles("[data-not-needed-tasks]")).toEqual(["Frühe Hilfen nutzen"]);
    const open = visible("[data-tasks] h3");
    for (const title of [...done, "Frühe Hilfen nutzen"]) {
      expect([...open, ...visible("[data-past-tasks] h3")]).not.toContain(title);
    }
    expect(visible("[data-task-count]")).toEqual([`${open.length} Schritte`]);
  });

  it("marks a step on its card and opens it again", async () => {
    await show(ResultPage);
    // The deadline has expired, which doesn't matter once the step is done
    saveAnswers({ kind_geboren: ["ja"], bezugsdatum: ["2026-12-01"] });
    initResultPage(document, { on: "2026-12-22" });
    const title = "Geburt beim Standesamt anzeigen und Namen mitteilen";
    const open = titles("[data-tasks]");
    const click = (selector: string, button: string) =>
      card(selector, title)!.querySelector<HTMLElement>(button)!.click();
    expect(card("[data-tasks]", title)!.textContent).toContain("Das brauche ich nicht");

    click("[data-tasks]", '[data-mark="done"]');

    expect(loadMarks()).toEqual({ 23: "done" });
    expect(titles("[data-tasks]")).toEqual(open.filter((other) => other !== title));
    expect(titles("[data-done-tasks]")).toEqual([title]);
    expect(visible("[data-done-tasks] [data-mark-badge]")).toEqual(["Erledigt"]);
    expect(visible("[data-done-tasks] [data-status]")).toEqual([]);
    expect(visible("[data-done-tasks] button")).toEqual([`Als offen markieren: ${title}`]);
    expect(visible("[data-mark-status]")).toEqual([
      `„${title}“ ist jetzt unter „Bereits erledigt“.`,
    ]);
    // The focus goes on to the next step
    expect(document.activeElement?.textContent?.trim()).toBe(open[open.indexOf(title) + 1]);

    click("[data-done-tasks]", "[data-mark-reopen]");

    expect(loadMarks()).toEqual({});
    expect(titles("[data-tasks]")).toEqual(open);
    expect(visible("[data-done-tasks]")).toEqual([]);
    expect(visible("[data-mark-status]")).toEqual([`„${title}“ ist wieder offen.`]);
    expect(document.activeElement?.hasAttribute("data-task-count")).toBe(true);
  });

  it("shows no lists of marked steps without any", async () => {
    await show(ResultPage);

    initResultPage(document);

    expect(visible("[data-done-tasks], [data-not-needed-tasks]")).toEqual([]);
  });

  const single = {
    kind_geboren: ["ja"],
    bezugsdatum: ["2026-12-12"],
    familie: ["allein"],
    e1_erwerb: ["selbststaendig"],
    e1_versicherung: ["privat"],
    einkommen: ["knapp"],
    buergergeld: ["nein"],
    besonderheiten: ["keine"],
  };

  /** The titles of the visible cards */
  function titles(selector: string): string[] {
    return visible(`${selector} [data-task-id] h3`);
  }

  function card(selector: string, title: string): HTMLElement | undefined {
    return [...document.querySelectorAll<HTMLElement>(`${selector} [data-task-id]`)].find(
      (element) => element.querySelector(".kern-title")?.textContent?.trim() === title,
    );
  }

  it("creates a different checklist for different answers", async () => {
    const tasksFor = async (answers: Record<string, string[]>) => {
      await show(ResultPage);
      saveAnswers(answers);
      initResultPage(document);
      return titles("[data-tasks]");
    };

    const employed = await tasksFor({ familie: ["verheiratet"], e1_erwerb: ["angestellt"] });
    const singleParent = await tasksFor({ familie: ["allein"], e1_erwerb: ["selbststaendig"] });

    expect(employed).toContain("Mutterschutzfrist beginnt");
    expect(employed).not.toContain("Unterhaltsvorschuss beantragen");
    expect(singleParent).not.toContain("Mutterschutzfrist beginnt");
    expect(singleParent).toContain("Unterhaltsvorschuss beantragen");
    expect(singleParent).toContain("Hebamme suchen");
  });

  it("shows the steps as cards with deadline, place and the number of steps", async () => {
    await show(ResultPage);
    saveAnswers(single);

    initResultPage(document, { on: "2026-12-22" });

    const current = titles("[data-tasks]");
    expect(visible("[data-task-count]")).toEqual([`${current.length} Schritte`]);
    expect(current).toHaveLength(27);

    const standesamt = card("[data-tasks]", "Geburt beim Standesamt anzeigen und Namen mitteilen");
    expect(standesamt?.textContent).toContain("bis 19.12.2026");
    expect(standesamt?.textContent).toContain("Standesamt des Geburtsorts");
    expect(visible("[data-tasks] [data-task-id] [data-status]")).toContain("Frist abgelaufen");

    const kindergeld = card("[data-tasks]", "Kindergeld beantragen")!;
    expect(kindergeld.querySelector("[data-deadline-text]")?.textContent).toBe("bis 12.06.2027");
    expect(kindergeld.querySelector<HTMLElement>("[data-card-footer]")?.hidden).toBe(true);
  });

  it("shows recommendations apart from deadlines", async () => {
    await show(ResultPage);
    saveAnswers({ kind_geboren: ["nein"], bezugsdatum: ["2026-12-12"], familie: ["paar"] });

    initResultPage(document, { on: "2026-12-22" });

    const mutterschaftsgeld = card("[data-tasks]", "Mutterschaftsgeld beantragen")!;
    expect(mutterschaftsgeld.querySelector<HTMLElement>("[data-deadline]")?.hidden).toBe(true);
    expect(visible("[data-tasks] [data-task-id] [data-recommendation-text]")).toContain(
      "Empfehlung: 24.10.2026 bis 31.10.2026",
    );
    // A passed recommendation is no expired deadline
    expect(
      [...mutterschaftsgeld.querySelectorAll<HTMLElement>("[data-status]")].every(
        (badge) => badge.hidden,
      ),
    ).toBe(true);

    const standesamt = card("[data-tasks]", "Geburt beim Standesamt anzeigen und Namen mitteilen")!;
    expect(standesamt.querySelector("[data-deadline-text]")?.textContent).toBe("bis 19.12.2026");
    expect(standesamt.querySelector<HTMLElement>("[data-recommendation]")?.hidden).toBe(true);
  });

  it("marks deadlines that run out soon", async () => {
    await show(ResultPage);
    saveAnswers({ ...single, familie: ["verheiratet"] });

    // Kind krankenversichern: bis 12.02.2027
    initResultPage(document, { on: "2027-01-20" });

    const krankenkasse = card("[data-tasks]", "Kind krankenversichern")!;
    expect(visible("[data-tasks] [data-task-id] [data-status]")).toContain("Frist läuft bald ab");
    expect(
      [...krankenkasse.querySelectorAll<HTMLElement>("[data-status]")]
        .filter((badge) => !badge.hidden)
        .map((badge) => badge.textContent?.trim()),
    ).toEqual(["Frist läuft bald ab"]);
  });

  it("says for whom a step is relevant if it may not apply", async () => {
    await show(ResultPage);
    saveAnswers({ ...single, einkommen: ["keine_angabe"] });

    initResultPage(document, { on: "2026-12-22" });

    const info = (title: string) =>
      card("[data-tasks]", title)!.querySelector<HTMLElement>("[data-uncertain]");
    const wohngeld = info("Wohngeld beantragen")!;
    expect(wohngeld.hidden).toBe(false);
    expect(wohngeld.textContent?.replace(/\s+/g, " ").trim()).toBe(
      "Trifft vielleicht zu: nur relevant für Familien mit wenig Einkommen, die noch kein Grundsicherungsgeld beziehen.",
    );
    // Applies for sure
    expect(info("Unterhaltsvorschuss beantragen")?.hidden).toBe(true);
    // Applies to everyone
    expect(info("Kindergeld beantragen")).toBeNull();
  });

  it("says so too if the answers are not enough to be sure, without the notice above", async () => {
    await show(ResultPage);
    saveAnswers({ ...single, e1_versicherung: ["gesetzlich"] });

    initResultPage(document, { on: "2026-12-22" });

    const info = card("[data-tasks]", "Mutterschaftsgeld beantragen")!.querySelector<HTMLElement>(
      "[data-uncertain]",
    )!;
    expect(info.hidden).toBe(false);
    expect(info.textContent).toContain("als Selbstständige mit Anspruch auf Krankengeld");
    expect(visible("[data-unknown-notice] [data-unknown-questions]")).toEqual([]);
  });

  it("explains above the steps which answers are not known, only if there are any", async () => {
    const notice = async (answers: Record<string, string[]>) => {
      await show(ResultPage);
      saveAnswers(answers);
      initResultPage(document, { on: "2026-12-22" });
      return visible("[data-unknown-notice] [data-unknown-questions]");
    };

    expect(await notice(single)).toEqual([]);
    expect(await notice({ ...single, einkommen: ["keine_angabe"] })).toEqual(["Einkommen"]);
    expect(
      await notice({ ...single, familie: ["keine_angabe"], e1_erwerb: ["weiss_nicht"] }),
    ).toEqual(["Familie, Beruf Mutter"]);
    // No step depends on it, so none is marked
    expect(await notice({ familie: ["paar"], e2_versicherung: ["weiss_nicht"] })).toEqual([]);
    // Not answered is not unknown
    expect(await notice({})).toEqual([]);
  });

  it("shows the expected date of birth", async () => {
    await show(ResultPage);
    saveAnswers({ kind_geboren: ["nein"], bezugsdatum: ["2027-03-01"] });

    initResultPage(document);

    expect(visible("[data-reference-date]")[0]?.replace(/\s+/g, " ")).toBe(
      "Ihr Geburtstermin: 01.03.2027",
    );
  });

  it("moves the steps before the birth into „Vergangene Schritte“ once the child is born", async () => {
    await show(ResultPage);
    saveAnswers({ kind_geboren: ["ja"], familie: ["paar"], e1_erwerb: ["angestellt"] });

    initResultPage(document);

    const current = titles("[data-tasks]");
    const past = titles("[data-past-tasks]");
    expect(current).not.toContain("Hebamme suchen");
    expect(current).toContain("Vaterschaft anerkennen lassen");
    expect(past).toContain("Hebamme suchen");
    expect(past).toContain("Mutterschutzfrist beginnt");
    // Still filtered by the rules: the Steuerklasse only for married parents
    expect(past).not.toContain("Steuerklasse prüfen und ggf. wechseln");
    expect(visible("[data-past-tasks] summary .kern-title")).toEqual(["Vergangene Schritte"]);
    expect(document.querySelector("[data-past-tasks] details")?.hasAttribute("open")).toBe(false);
    expect(visible("[data-past-task-count]")).toEqual([String(past.length)]);
    expect(visible("[data-task-count]")).toEqual([`${current.length} Schritte`]);
    expect(current.length + past.length).toBe(42);
  });

  it("has no past steps before the birth", async () => {
    await show(ResultPage);
    saveAnswers({ kind_geboren: ["nein"] });

    initResultPage(document);

    expect(visible("[data-past-tasks]")).toEqual([]);
    expect(titles("[data-tasks]")).toContain("Hebamme suchen");
  });

  it("works without answers (skipped)", async () => {
    await show(ResultPage);

    initResultPage(document);

    expect(visible("[data-task-count]")).toEqual(["47 Schritte"]);
    expect(visible("[data-reference-date]")).toEqual([]);
    expect(visible("[data-tasks] [data-task-id] [data-status]")).toEqual([]);
    // The deadline as written instead of dates
    expect(card("[data-tasks]", "Kindergeld beantragen")?.textContent).toContain(
      "bis 6 Monate nach der Geburt",
    );
  });

  it("triggers the event „Checkliste erzeugt“ without any answers in it", async () => {
    await show(ResultPage);
    saveAnswers({ familie: ["verheiratet"] });
    const listener = vi.fn();
    document.addEventListener(CHECKLIST_CREATED, listener);

    initResultPage(document);
    document.removeEventListener(CHECKLIST_CREATED, listener);

    expect(listener).toHaveBeenCalledOnce();
    const detail: ChecklistCreatedDetail = listener.mock.calls[0][0].detail;
    expect(detail).toEqual({ taskCount: 41 });
  });
});

describe("sharing and exporting the checklist", () => {
  const RESULT = "http://localhost/konfigurator/ergebnis";
  const couple = {
    kind_geboren: ["nein"],
    bezugsdatum: ["2027-03-01"],
    familie: ["verheiratet"],
    e1_erwerb: ["angestellt"],
    e2_erwerb: ["selbststaendig"],
    e1_versicherung: ["gesetzlich"],
    e2_versicherung: ["privat"],
  };

  function link(): string {
    return document.querySelector<HTMLInputElement>("[data-share-link]")?.value ?? "";
  }

  function click(selector: string): void {
    document.querySelector<HTMLElement>(selector)?.click();
  }

  it("offers no link without answers, but the PDF", async () => {
    await show(ResultPage, {}, RESULT);

    initResultPage(document);

    expect(visible("[data-share-open]")).toEqual([]);
    expect(visible("[data-share-print]")).toEqual(["PDF herunterladen"]);
  });

  it("explains which answers the link holds, before it is copied", async () => {
    await show(ResultPage, {}, RESULT);
    saveAnswers({ kind_geboren: ["nein"], bezugsdatum: ["2027-03-01"], familie: ["allein"] });
    initResultPage(document);

    click("[data-share-open]");

    expect(document.querySelector<HTMLDialogElement>("[data-share-dialog]")?.open).toBe(true);
    expect(document.querySelector<HTMLDetailsElement>("[data-share-menu]")?.open).toBe(false);
    expect(visible("[data-share-dialog] [data-share-answer]")).toEqual([
      "Kind schon geboren: Noch nicht",
      "Geburtstermin: 01.03.2027",
      "Familie: Ich bin alleinerziehend",
    ]);
    expect(document.querySelector("[data-share-dialog]")?.textContent).toContain(
      "Der Link läuft nicht ab",
    );
    expect(visible("[data-share-link-field]")).toEqual([]);
    expect(link()).toBe(
      "http://localhost/konfigurator/ergebnis#kind_geboren=nein&bezugsdatum=2027-03-01&familie=allein",
    );
  });

  it("closes the dialog without copying", async () => {
    await show(ResultPage, {}, RESULT);
    saveAnswers({ familie: ["allein"] });
    const writeText = vi.fn(async () => {});
    initResultPage(document, { navigator: { clipboard: { writeText } } });

    for (const close of ["header [data-dialog-close]", "footer [data-dialog-close]"]) {
      click("[data-share-open]");
      click(`[data-share-dialog] ${close}`);
      expect(document.querySelector<HTMLDialogElement>("[data-share-dialog]")?.open).toBe(false);
    }
    expect(writeText).not.toHaveBeenCalled();
  });

  it("copies the link", async () => {
    await show(ResultPage, {}, RESULT);
    saveAnswers({ familie: ["allein"] });
    const writeText = vi.fn(async () => {});
    initResultPage(document, { navigator: { clipboard: { writeText } } });

    click("[data-share-open]");
    click("[data-share-copy]");
    await vi.waitFor(() =>
      expect(visible("[data-share-status]")).toEqual(["Der Link ist kopiert."]),
    );

    expect(writeText).toHaveBeenCalledWith(link());
  });

  it("asks to copy the link by hand if the browser can't", async () => {
    await show(ResultPage, {}, RESULT);
    saveAnswers({ familie: ["allein"] });
    initResultPage(document, { navigator: {} });

    click("[data-share-open]");
    click("[data-share-copy]");

    await vi.waitFor(() =>
      expect(visible("[data-share-status]")).toEqual(["Bitte kopieren Sie den Link selbst."]),
    );
    expect(visible("[data-share-link-field] label")).toEqual(["Link zu Ihrer Checkliste"]);
  });

  it("lists several answers to a question in one line, and the date of birth once born", async () => {
    await show(ResultPage, {}, RESULT);
    saveAnswers({
      kind_geboren: ["ja"],
      bezugsdatum: ["2026-12-01"],
      familie: ["paar"],
      e2_erwerb: ["angestellt", "nicht_erwerbstaetig"],
    });
    initResultPage(document);

    expect(visible("[data-share-dialog] [data-share-answer]")).toEqual([
      "Kind schon geboren: Ja",
      "Geburtsdatum: 01.12.2026",
      "Familie: Wir sind ein Paar, aber nicht verheiratet",
      "Beruf anderer Elternteil: Angestellt (Voll- oder Teilzeit), Gerade nicht erwerbstätig",
    ]);
  });

  it("prints for the PDF", async () => {
    await show(ResultPage, {}, RESULT);
    const print = vi.fn();
    initResultPage(document, { print });

    click("[data-share-print]");

    expect(print).toHaveBeenCalledOnce();
  });

  it("shows the same checklist to the person who opens the link", async () => {
    // Person A creates the link
    await show(ResultPage, {}, RESULT);
    saveAnswers(couple);
    initResultPage(document, { on: "2027-01-01" });
    const sharedLink = link();
    const tasksOfA = visible("[data-tasks] [data-task-id] h3");

    // Person B opens it, in another browser (a new jsdom window has its own localStorage)
    await show(ResultPage, {}, sharedLink);
    expect(loadAnswers()).toEqual({});
    const shared = importSharedAnswers(window);
    initResultPage(document, { shared, on: "2027-01-01" });

    expect(shared).toBe(true);
    expect(visible("[data-tasks] [data-task-id] h3")).toEqual(tasksOfA);
    expect(loadAnswers()).toEqual(couple);
    expect(visible("[data-shared-notice] .kern-title")).toEqual([
      "Diese Checkliste wurde mit Ihnen geteilt",
    ]);
    // The answers don't stay in the address bar (nor in this history entry)
    expect(window.location.href).toBe(RESULT);
  });

  it("replaces the stored answers and deletes the marked steps", async () => {
    await show(ResultPage, {}, `${RESULT}#familie=paar`);
    saveAnswers({ familie: ["allein"], einkommen: ["knapp"] });
    saveMark(7, "done");

    expect(importSharedAnswers(window)).toBe(true);

    expect(loadAnswers()).toEqual({ familie: ["paar"] });
    expect(loadMarks()).toEqual({});
  });

  it("ignores links without usable answers, and shows no notice", async () => {
    await show(ResultPage, {}, `${RESULT}#familie=gibtsnicht`);
    saveAnswers({ familie: ["allein"] });
    saveMark(7, "done");

    const shared = importSharedAnswers(window);
    initResultPage(document, { shared });

    expect(shared).toBe(false);
    expect(loadAnswers()).toEqual({ familie: ["allein"] });
    expect(loadMarks()).toEqual({ 7: "done" });
    expect(visible("[data-shared-notice]")).toEqual([]);
    expect(window.location.hash).toBe("");
  });
});

describe("delete answers", () => {
  const click = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();

  it("is offered on every Konfigurator page, only if there are answers", async () => {
    const pages = [
      [StartPage, {}],
      [FactPage, { fact: "familie" }],
      [ResultPage, {}],
    ] as const;
    for (const [page, params] of pages) {
      await show(page, params);
      initDeleteAnswers(document, { navigate: vi.fn() });
      expect(visible("[data-delete-open]")).toEqual([]);

      saveAnswers({ familie: ["allein"] });
      initDeleteAnswers(document, { navigate: vi.fn() });
      expect(visible("[data-delete-open]")).toEqual(["Angaben löschen"]);
    }
  });

  it("asks before it deletes the answers and leads back to the start", async () => {
    await show(ResultPage);
    saveAnswers({ familie: ["allein"] });
    saveMark(7, "done");
    const navigate = vi.fn();
    initDeleteAnswers(document, { navigate });
    const dialog = document.querySelector<HTMLDialogElement>("[data-delete-dialog]")!;

    click("[data-delete-open]");
    expect(dialog.open).toBe(true);
    click("[data-delete-dialog] footer [data-dialog-close]");
    expect(dialog.open).toBe(false);
    expect(loadAnswers()).toEqual({ familie: ["allein"] });
    expect(navigate).not.toHaveBeenCalled();

    click("[data-delete-open]");
    click("[data-delete-confirm]");
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(MARKS_KEY)).toBeNull();
    expect(navigate).toHaveBeenCalledWith("/konfigurator");
  });
});

describe("back/forward cache", () => {
  function pageshow(persisted: boolean): Event {
    return Object.assign(new Event("pageshow"), { persisted });
  }

  it("reloads a page restored from the cache, so it shows the answers as stored now", () => {
    const target = new EventTarget();
    const reload = vi.fn();
    reloadWhenRestoredFromCache(target, reload);

    target.dispatchEvent(pageshow(false));
    expect(reload).not.toHaveBeenCalled();

    target.dispatchEvent(pageshow(true));
    expect(reload).toHaveBeenCalledOnce();
  });
});
