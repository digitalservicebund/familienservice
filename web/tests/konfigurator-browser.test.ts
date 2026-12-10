// The Konfigurator in the browser, on the markup the server renders: the pages are rendered with
// Astro (in Node) and loaded into a jsdom window.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { JSDOM, VirtualConsole } from "jsdom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CHECKLIST_CREATED, type ChecklistCreatedDetail } from "../src/lib/konfigurator/checklist";
import {
  initFactPage,
  initHomepage,
  initResultPage,
  reloadWhenRestoredFromCache,
} from "../src/lib/konfigurator/browser";
import { STORAGE_KEY, loadAnswers, saveAnswers } from "../src/lib/konfigurator/storage";
import HomePage from "../src/pages/index.astro";
import FactPage from "../src/pages/konfigurator/[fact].astro";
import ResultPage from "../src/pages/konfigurator/ergebnis.astro";
import { memoryStorage } from "./memory-storage";

let dom: JSDOM | undefined;
let window: JSDOM["window"];
let document: Document;

async function show(page: Parameters<AstroContainer["renderToString"]>[0], params = {}) {
  const container = await AstroContainer.create();
  const html = await container.renderToString(page, { params });
  // Scripts are not run (the test calls the init functions itself); jsdom's "navigation not
  // implemented" messages on link clicks are not forwarded to the console
  dom = new JSDOM(html, { url: "http://localhost/", virtualConsole: new VirtualConsole() });
  window = dom.window;
  document = window.document;
  // The page code creates its event with the global CustomEvent, as in the browser
  vi.stubGlobal("CustomEvent", window.CustomEvent);
}

function visible(selector: string): string[] {
  return [...document.querySelectorAll<HTMLElement>(selector)]
    .filter((element) => !element.closest("[hidden]"))
    .map((element) => element.textContent?.trim() ?? "");
}

let storage: Storage;
beforeEach(() => {
  storage = memoryStorage();
});
afterEach(() => {
  vi.unstubAllGlobals();
  dom?.window.close();
  dom = undefined;
});

describe("homepage", () => {
  it("starts the Konfigurator without stored answers", async () => {
    await show(HomePage);

    initHomepage(document, { storage });

    expect(visible(".kern-btn")).toEqual(["Zum Konfigurator"]);
  });

  it("continues where the user left off, or starts over", async () => {
    saveAnswers({ rolle: ["anderer-elternteil"] }, storage);
    await show(HomePage);

    initHomepage(document, { storage });

    expect(visible(".kern-btn")).toEqual(["Weiter, wo Sie aufgehört haben", "Neu starten"]);
    expect(document.querySelector("[data-konfigurator-resume-link]")?.getAttribute("href")).toBe(
      "/konfigurator/erwerbsart",
    );

    document.querySelector<HTMLElement>("[data-konfigurator-reset]")?.click();
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
  });
});

describe("question page", () => {
  it("preselects the stored answer and shows the form", async () => {
    saveAnswers({ rolle: ["anderer-elternteil"] }, storage);
    await show(FactPage, { fact: "rolle" });

    initFactPage(document, { storage, navigate: vi.fn() });

    const checked = document.querySelector<HTMLInputElement>("input:checked");
    expect(checked?.value).toBe("anderer-elternteil");
    expect(document.querySelector("form")?.hidden).toBe(false);
  });

  it("stores the answer next to the others and goes on, without sending anything", async () => {
    saveAnswers({ rolle: ["anderer-elternteil"] }, storage);
    await show(FactPage, { fact: "erwerbsart" });
    const navigate = vi.fn();
    initFactPage(document, { storage, navigate });

    document.querySelector<HTMLInputElement>('input[value="selbststaendig"]')!.checked = true;
    const submit = new window.Event("submit", { cancelable: true });
    document.querySelector("form")!.dispatchEvent(submit);

    expect(submit.defaultPrevented).toBe(true);
    expect(loadAnswers(storage)).toEqual({
      rolle: ["anderer-elternteil"],
      erwerbsart: ["selbststaendig"],
    });
    expect(navigate).toHaveBeenCalledWith("/konfigurator/krankengeld_gesetzlich");
  });
});

describe("result page", () => {
  it("creates a different checklist for different answers", async () => {
    const tasksFor = async (answers: Record<string, string[]>) => {
      storage = memoryStorage();
      saveAnswers(answers, storage);
      await show(ResultPage);
      initResultPage(document, { storage });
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
    saveAnswers(
      {
        rolle: ["anderer-elternteil"],
        erwerbsart: ["angestellt"],
        wohnsitz_de: ["ja"],
        kind_im_haushalt: ["ja"],
        arbeitszeit: ["mehr-als-32-stunden"],
      },
      storage,
    );
    await show(ResultPage);

    initResultPage(document, { storage });

    expect(visible("[data-answer]")).toEqual([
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

    initResultPage(document, { storage });

    expect(visible("[data-answer]")).toEqual([]);
    expect(visible("[data-no-answers]")).toEqual(["keine"]);
    expect(visible("[data-status]")).toEqual(Array(4).fill("Noch offen"));
    expect(visible("[data-task-count]")).toEqual(["16 Schritte"]);
  });

  it("triggers the event „Checkliste erzeugt“ without any answers in it", async () => {
    saveAnswers({ rolle: ["schwanger-entbunden"] }, storage);
    await show(ResultPage);
    const listener = vi.fn();
    document.addEventListener(CHECKLIST_CREATED, listener);

    initResultPage(document, { storage });
    document.removeEventListener(CHECKLIST_CREATED, listener);

    expect(listener).toHaveBeenCalledOnce();
    const detail: ChecklistCreatedDetail = listener.mock.calls[0][0].detail;
    expect(detail).toEqual({ taskCount: 16 });
  });

  it("forgets the answers on „Zurücksetzen“", async () => {
    saveAnswers({ rolle: ["schwanger-entbunden"] }, storage);
    await show(ResultPage);
    initResultPage(document, { storage });

    document.querySelector<HTMLElement>("[data-konfigurator-reset]")?.click();

    expect(loadAnswers(storage)).toEqual({});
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
