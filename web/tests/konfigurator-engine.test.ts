import { describe, expect, it } from "vitest";

import {
  type Answers,
  evaluateFamilienleistung,
  getRelevantTasks,
} from "../src/lib/konfigurator/engine";
import { familienleistungen, tasks } from "../src/lib/konfigurator/data";

function status(answers: Answers) {
  return Object.fromEntries(
    familienleistungen.map(({ slug }) => [slug, evaluateFamilienleistung(slug, answers).status]),
  );
}

const pregnantEmployee: Answers = {
  rolle: ["schwanger-entbunden"],
  erwerbsart: ["angestellt"],
  krankengeld_gesetzlich: ["ja"],
  wohnsitz_de: ["ja"],
  kind_im_haushalt: ["ja"],
  arbeitszeit: ["gar-nicht"],
  einkommen: ["bis-175000"],
};
const pregnantSelfEmployed: Answers = {
  ...pregnantEmployee,
  erwerbsart: ["selbststaendig"],
  arbeitszeit: ["bis-32-stunden"],
};
const pregnantCivilServant: Answers = {
  ...pregnantEmployee,
  erwerbsart: ["verbeamtet"],
  krankengeld_gesetzlich: ["nein"],
};
const fatherFullTime: Answers = {
  rolle: ["anderer-elternteil"],
  erwerbsart: ["angestellt"],
  wohnsitz_de: ["ja"],
  kind_im_haushalt: ["ja"],
  arbeitszeit: ["mehr-als-32-stunden"],
};

describe("evaluateFamilienleistung", () => {
  it("pregnant employee: everything met", () => {
    expect(status(pregnantEmployee)).toEqual({
      elterngeld: "met",
      elternzeit: "met",
      mutterschutz: "met",
      mutterschaftsgeld: "met",
    });
  });

  it("pregnant self-employed: Mutterschaftsgeld via the Krankengeld alternative", () => {
    expect(status(pregnantSelfEmployed)).toEqual({
      elterngeld: "met",
      elternzeit: "unmet",
      mutterschutz: "unmet",
      mutterschaftsgeld: "met",
    });
    expect(evaluateFamilienleistung("elternzeit", pregnantSelfEmployed)).toEqual({
      status: "unmet",
      citation: "§ 15 Abs. 1, § 20 Abs. 1 BEEG",
    });
  });

  it("father, full-time: nothing met, despite skipped questions", () => {
    expect(status(fatherFullTime)).toEqual({
      elterngeld: "unmet",
      elternzeit: "unmet",
      mutterschutz: "unmet",
      mutterschaftsgeld: "unmet",
    });
    expect(evaluateFamilienleistung("elterngeld", fatherFullTime)).toEqual({
      status: "unmet",
      citation: "§ 1 Abs. 1 Nr. 4, Abs. 6 BEEG",
    });
  });

  // Known limitation of Stufe 1: should be "Beratung empfohlen" (Stufe 2)
  it("pregnant civil servant (Beamtin): only Elterngeld", () => {
    expect(status(pregnantCivilServant)).toEqual({
      elterngeld: "met",
      elternzeit: "unmet",
      mutterschutz: "unmet",
      mutterschaftsgeld: "unmet",
    });
  });

  it("counts one matching answer of a multiple choice", () => {
    const alsoEmployed = {
      ...pregnantSelfEmployed,
      erwerbsart: ["selbststaendig", "angestellt"],
    };

    expect(evaluateFamilienleistung("elternzeit", alsoEmployed).status).toBe("met");
  });

  it("stays open while answers are missing", () => {
    expect(status({})).toEqual({
      elterngeld: "open",
      elternzeit: "open",
      mutterschutz: "open",
      mutterschaftsgeld: "open",
    });
    expect(evaluateFamilienleistung("elterngeld", { wohnsitz_de: ["ja"] }).status).toBe("open");
  });
});

describe("getRelevantTasks", () => {
  it("drops the tasks of Familienleistungen with unmet requirements", () => {
    const titles = getRelevantTasks(fatherFullTime).map((task) => task.title);

    expect(titles).not.toContain("Elterngeld beantragen");
    expect(titles).not.toContain("Elternzeit beim Arbeitgeber anmelden");
    expect(titles).not.toContain("Mutterschaftsgeld beantragen");
    expect(titles).toContain("Anmeldung beim Standesamt");
    expect(titles).toHaveLength(12);
  });

  it("keeps all tasks while everything is open", () => {
    expect(getRelevantTasks({})).toEqual(tasks);
  });
});
