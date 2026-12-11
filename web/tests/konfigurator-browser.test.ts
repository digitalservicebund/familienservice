// The Konfigurator in the browser, on the markup the server renders: the pages are rendered with
// Astro (in Node) and loaded into a jsdom window.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { JSDOM, VirtualConsole } from "jsdom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CHECKLIST_CREATED, type ChecklistCreatedDetail } from "../src/lib/konfigurator/checklist";
import {
  importSharedAnswers,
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

    initResultPage(document, { storage });

    expect(visible(".answers [data-answer]")).toEqual([]);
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

    initResultPage(document, { storage });

    expect(visible("[data-share-open]")).toEqual([]);
  });

  it("explains which answers the link shows, before it is shared", async () => {
    saveAnswers({ rolle: ["schwanger-entbunden"] }, storage);
    await show(ResultPage, {}, "http://localhost/konfigurator/ergebnis");
    initResultPage(document, { storage });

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
    saveAnswers({ rolle: ["schwanger-entbunden"] }, storage);
    await show(ResultPage, {}, "http://localhost/konfigurator/ergebnis");
    const writeText = vi.fn(async () => {});
    initResultPage(document, { storage, navigator: { clipboard: { writeText } } });

    click("[data-share-open]");
    click("[data-share-copy]");
    await vi.waitFor(() =>
      expect(visible("[data-share-status]")).toEqual(["Der Link ist kopiert."]),
    );

    expect(writeText).toHaveBeenCalledWith(link());
  });

  it("asks to copy the link by hand if the browser can't", async () => {
    saveAnswers({ rolle: ["schwanger-entbunden"] }, storage);
    await show(ResultPage, {}, "http://localhost/konfigurator/ergebnis");
    initResultPage(document, { storage, navigator: {} });

    click("[data-share-copy]");

    await vi.waitFor(() =>
      expect(visible("[data-share-status]")).toEqual(["Bitte kopieren Sie den Link selbst."]),
    );
  });

  it("uses the device's share function, if there is one", async () => {
    saveAnswers({ rolle: ["schwanger-entbunden"] }, storage);
    await show(ResultPage, {}, "http://localhost/konfigurator/ergebnis");
    const share = vi.fn(async () => {});
    initResultPage(document, { storage, navigator: { share } });

    click("[data-share-native]");

    expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: link() }));
  });

  it("hides the share function on devices without one", async () => {
    saveAnswers({ rolle: ["schwanger-entbunden"] }, storage);
    await show(ResultPage, {}, "http://localhost/konfigurator/ergebnis");

    initResultPage(document, { storage, navigator: {} });

    expect(document.querySelector<HTMLElement>("[data-share-native]")?.hidden).toBe(true);
  });

  it("shows the same checklist to the person who opens the link", async () => {
    // Person A creates the link
    saveAnswers(father, storage);
    await show(ResultPage, {}, "http://localhost/konfigurator/ergebnis");
    initResultPage(document, { storage });
    const sharedLink = link();
    const tasksOfA = visible("[data-task-id]");

    // Person B opens it, in another browser
    const storageOfB = memoryStorage();
    await show(ResultPage, {}, sharedLink);
    const shared = importSharedAnswers(window, storageOfB);
    initResultPage(document, { storage: storageOfB, shared });

    expect(shared).toBe(true);
    expect(visible("[data-task-id]")).toEqual(tasksOfA);
    expect(loadAnswers(storageOfB)).toEqual(father);
    expect(visible("[data-shared-notice] .kern-title")).toEqual([
      "Diese Checkliste wurde mit Ihnen geteilt",
    ]);
    // The answers don't stay in the address bar (nor in this history entry)
    expect(window.location.href).toBe("http://localhost/konfigurator/ergebnis");
  });

  it("ignores links without usable answers, and shows no notice", async () => {
    saveAnswers({ rolle: ["schwanger-entbunden"] }, storage);
    await show(ResultPage, {}, "http://localhost/konfigurator/ergebnis#rolle=gibtsnicht");

    const shared = importSharedAnswers(window, storage);
    initResultPage(document, { storage, shared });

    expect(shared).toBe(false);
    expect(loadAnswers(storage)).toEqual({ rolle: ["schwanger-entbunden"] });
    expect(visible("[data-shared-notice]")).toEqual([]);
    expect(window.location.hash).toBe("");
  });
});
