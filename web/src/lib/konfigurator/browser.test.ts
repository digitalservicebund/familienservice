// The Konfigurator in the browser, on the markup the server renders: the pages are rendered with
// Astro (in Node) and loaded into a jsdom window.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { JSDOM, VirtualConsole } from "jsdom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CHECKLIST_CREATED, type ChecklistCreatedDetail } from "./checklist";
import {
  importSharedAnswers,
  initFactPage,
  initHomepage,
  initResultPage,
  reloadWhenRestoredFromCache,
} from "./browser";
import { STORAGE_KEY, loadAnswers, saveAnswers } from "./storage";
import HomePage from "../../pages/index.astro";
import FactPage from "../../pages/konfigurator/[fact].astro";
import ResultPage from "../../pages/konfigurator/ergebnis.astro";

let dom: JSDOM | undefined;
let window: JSDOM["window"];
let document: Document;

async function show(
  page: Parameters<AstroContainer["renderToString"]>[0],
  params = {},
  url = "http://localhost/",
) {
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
    saveAnswers({ rolle: ["anderer-elternteil"] });

    initHomepage(document);

    expect(visible(".kern-btn")).toEqual(["Weiter, wo Sie aufgehört haben", "Neu starten"]);
    expect(document.querySelector("[data-konfigurator-resume-link]")?.getAttribute("href")).toBe(
      "/konfigurator/erwerbsart",
    );

    document.querySelector<HTMLElement>("[data-konfigurator-reset]")?.click();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});

describe("question page", () => {
  it("preselects the stored answer and shows the form", async () => {
    await show(FactPage, { fact: "rolle" });
    saveAnswers({ rolle: ["anderer-elternteil"] });

    initFactPage(document, { navigate: vi.fn() });

    const checked = document.querySelector<HTMLInputElement>("input:checked");
    expect(checked?.value).toBe("anderer-elternteil");
    expect(document.querySelector("form")?.hidden).toBe(false);
  });

  it("stores the answer next to the others and goes on, without sending anything", async () => {
    await show(FactPage, { fact: "erwerbsart" });
    saveAnswers({ rolle: ["anderer-elternteil"] });
    const navigate = vi.fn();
    initFactPage(document, { navigate });

    document.querySelector<HTMLInputElement>('input[value="selbststaendig"]')!.checked = true;
    const submit = new window.Event("submit", { cancelable: true });
    document.querySelector("form")!.dispatchEvent(submit);

    expect(submit.defaultPrevented).toBe(true);
    expect(loadAnswers()).toEqual({
      rolle: ["anderer-elternteil"],
      erwerbsart: ["selbststaendig"],
    });
    expect(navigate).toHaveBeenCalledWith("/konfigurator/krankengeld_gesetzlich");
  });
});

describe("result page", () => {
  it("creates a different checklist for different answers", async () => {
    const tasksFor = async (answers: Record<string, string[]>) => {
      await show(ResultPage);
      saveAnswers(answers);
      initResultPage(document);
      return visible("[data-task-id]");
    };

    const mother = await tasksFor({ rolle: ["schwanger-entbunden"], erwerbsart: ["angestellt"] });
    const father = await tasksFor({
      rolle: ["anderer-elternteil"],
      erwerbsart: ["angestellt"],
      wohnsitz_de: ["ja"],
      kind_im_haushalt: ["ja"],
      arbeitszeit: ["mehr-als-32-stunden"],
    });

    expect(mother).toContain("Mutterschaftsgeld beantragen");
    expect(father).not.toContain("Mutterschaftsgeld beantragen");
    expect(father).not.toContain("Elterngeld beantragen");
    expect(father).toContain("Hebamme suchen");
  });

  it("shows the given answers, one status per Familienleistung and the number of tasks", async () => {
    await show(ResultPage);
    saveAnswers({
      rolle: ["anderer-elternteil"],
      erwerbsart: ["angestellt"],
      wohnsitz_de: ["ja"],
      kind_im_haushalt: ["ja"],
      arbeitszeit: ["mehr-als-32-stunden"],
    });

    initResultPage(document);

    expect(visible(".answers [data-answer]")).toEqual([
      "Anderer Elternteil",
      "Angestellt",
      "Ja",
      "Ja",
      "Mehr als 32 Stunden",
    ]);
    expect(visible("[data-no-answers]")).toEqual([]);
    expect(visible("[data-familienleistung] [data-status]")).toEqual([
      "Voraussetzungen nicht erfüllt",
      "Voraussetzungen nicht erfüllt",
      "Voraussetzungen nicht erfüllt",
      "Voraussetzungen nicht erfüllt",
    ]);
    expect(visible("[data-task-count]")).toEqual(["12 Schritte"]);
    expect(visible("[data-task-id]")).toHaveLength(12);
  });

  it("works without answers (skipped)", async () => {
    await show(ResultPage);

    initResultPage(document);

    expect(visible(".answers [data-answer]")).toEqual([]);
    expect(visible("[data-no-answers]")).toEqual(["keine"]);
    expect(visible("[data-status]")).toEqual(Array(4).fill("Noch offen"));
    expect(visible("[data-task-count]")).toEqual(["16 Schritte"]);
  });

  it("triggers the event „Checkliste erzeugt“ without any answers in it", async () => {
    await show(ResultPage);
    saveAnswers({ rolle: ["schwanger-entbunden"] });
    const listener = vi.fn();
    document.addEventListener(CHECKLIST_CREATED, listener);

    initResultPage(document);
    document.removeEventListener(CHECKLIST_CREATED, listener);

    expect(listener).toHaveBeenCalledOnce();
    const detail: ChecklistCreatedDetail = listener.mock.calls[0][0].detail;
    expect(detail).toEqual({ taskCount: 16 });
  });

  it("forgets the answers on „Zurücksetzen“", async () => {
    await show(ResultPage);
    saveAnswers({ rolle: ["schwanger-entbunden"] });
    initResultPage(document);

    document.querySelector<HTMLElement>("[data-konfigurator-reset]")?.click();

    expect(loadAnswers()).toEqual({});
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

describe("sharing the checklist", () => {
  const father = {
    rolle: ["anderer-elternteil"],
    erwerbsart: ["angestellt"],
    wohnsitz_de: ["ja"],
    kind_im_haushalt: ["ja"],
    arbeitszeit: ["mehr-als-32-stunden"],
  };

  function link(): string {
    return document.querySelector<HTMLInputElement>("[data-share-link]")?.value ?? "";
  }

  function click(selector: string): void {
    document.querySelector<HTMLElement>(selector)?.click();
  }

  it("offers no sharing without answers", async () => {
    await show(ResultPage, {}, "http://localhost/konfigurator/ergebnis");

    initResultPage(document);

    expect(visible("[data-share-open]")).toEqual([]);
  });

  it("explains which answers the link shows, before it is shared", async () => {
    await show(ResultPage, {}, "http://localhost/konfigurator/ergebnis");
    saveAnswers({ rolle: ["schwanger-entbunden"] });
    initResultPage(document);

    click("[data-share-open]");

    expect(document.querySelector<HTMLDialogElement>("[data-share-dialog]")?.open).toBe(true);
    expect(visible("[data-share-dialog] [data-answer]")).toEqual([
      "Wer sind Sie für das Kind? Schwanger bzw. entbunden",
    ]);
    expect(document.querySelector("[data-share-dialog]")?.textContent).toContain(
      "Der Link hat kein Ablaufdatum.",
    );
    expect(link()).toBe("http://localhost/konfigurator/ergebnis#rolle=schwanger-entbunden");
  });

  it("copies the link", async () => {
    await show(ResultPage, {}, "http://localhost/konfigurator/ergebnis");
    saveAnswers({ rolle: ["schwanger-entbunden"] });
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
    await show(ResultPage, {}, "http://localhost/konfigurator/ergebnis");
    saveAnswers({ rolle: ["schwanger-entbunden"] });
    initResultPage(document, { navigator: {} });

    click("[data-share-copy]");

    await vi.waitFor(() =>
      expect(visible("[data-share-status]")).toEqual(["Bitte kopieren Sie den Link selbst."]),
    );
  });

  it("uses the device's share function, if there is one", async () => {
    await show(ResultPage, {}, "http://localhost/konfigurator/ergebnis");
    saveAnswers({ rolle: ["schwanger-entbunden"] });
    const share = vi.fn(async () => {});
    initResultPage(document, { navigator: { share } });

    click("[data-share-native]");

    expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: link() }));
  });

  it("hides the share function on devices without one", async () => {
    await show(ResultPage, {}, "http://localhost/konfigurator/ergebnis");
    saveAnswers({ rolle: ["schwanger-entbunden"] });

    initResultPage(document, { navigator: {} });

    expect(document.querySelector<HTMLElement>("[data-share-native]")?.hidden).toBe(true);
  });

  it("shows the same checklist to the person who opens the link", async () => {
    // Person A creates the link
    await show(ResultPage, {}, "http://localhost/konfigurator/ergebnis");
    saveAnswers(father);
    initResultPage(document);
    const sharedLink = link();
    const tasksOfA = visible("[data-task-id]");

    // Person B opens it, in another browser (a new jsdom window has its own localStorage)
    await show(ResultPage, {}, sharedLink);
    expect(loadAnswers()).toEqual({});
    const shared = importSharedAnswers(window);
    initResultPage(document, { shared });

    expect(shared).toBe(true);
    expect(visible("[data-task-id]")).toEqual(tasksOfA);
    expect(loadAnswers()).toEqual(father);
    expect(visible("[data-shared-notice] .kern-title")).toEqual([
      "Diese Checkliste wurde mit Ihnen geteilt",
    ]);
    // The answers don't stay in the address bar (nor in this history entry)
    expect(window.location.href).toBe("http://localhost/konfigurator/ergebnis");
  });

  it("ignores links without usable answers, and shows no notice", async () => {
    await show(ResultPage, {}, "http://localhost/konfigurator/ergebnis#rolle=gibtsnicht");
    saveAnswers({ rolle: ["schwanger-entbunden"] });

    const shared = importSharedAnswers(window);
    initResultPage(document, { shared });

    expect(shared).toBe(false);
    expect(loadAnswers()).toEqual({ rolle: ["schwanger-entbunden"] });
    expect(visible("[data-shared-notice]")).toEqual([]);
    expect(window.location.hash).toBe("");
  });
});
