import { describe, expect, it } from "vitest";

import {
  type Antworten,
  evaluateFamilienleistung,
  getRelevanteAufgaben,
} from "../src/lib/konfigurator/engine";
import { aufgaben, familienleistungen } from "../src/lib/konfigurator/data";

function status(antworten: Antworten) {
  return Object.fromEntries(
    familienleistungen.map(({ slug }) => [slug, evaluateFamilienleistung(slug, antworten).status]),
  );
}

const schwangereAngestellte: Antworten = {
  rolle: ["schwanger-entbunden"],
  erwerbsart: ["angestellt"],
  krankengeld_gesetzlich: ["ja"],
  wohnsitz_de: ["ja"],
  kind_im_haushalt: ["ja"],
  arbeitszeit: ["gar-nicht"],
  einkommen: ["bis-175000"],
};
const schwangereSelbststaendige: Antworten = {
  ...schwangereAngestellte,
  erwerbsart: ["selbststaendig"],
  arbeitszeit: ["bis-32-stunden"],
};
const schwangereBeamtin: Antworten = {
  ...schwangereAngestellte,
  erwerbsart: ["verbeamtet"],
  krankengeld_gesetzlich: ["nein"],
};
const vaterVollzeit: Antworten = {
  rolle: ["anderer-elternteil"],
  erwerbsart: ["angestellt"],
  wohnsitz_de: ["ja"],
  kind_im_haushalt: ["ja"],
  arbeitszeit: ["mehr-als-32-stunden"],
};

describe("evaluateFamilienleistung", () => {
  it("Schwangere Angestellte: everything erfuellt", () => {
    expect(status(schwangereAngestellte)).toEqual({
      elterngeld: "erfuellt",
      elternzeit: "erfuellt",
      mutterschutz: "erfuellt",
      mutterschaftsgeld: "erfuellt",
    });
  });

  it("Schwangere Selbstständige: Mutterschaftsgeld via the Krankengeld alternative", () => {
    expect(status(schwangereSelbststaendige)).toEqual({
      elterngeld: "erfuellt",
      elternzeit: "nicht-erfuellt",
      mutterschutz: "nicht-erfuellt",
      mutterschaftsgeld: "erfuellt",
    });
    expect(evaluateFamilienleistung("elternzeit", schwangereSelbststaendige)).toEqual({
      status: "nicht-erfuellt",
      fundstelle: "§ 15 Abs. 1, § 20 Abs. 1 BEEG",
    });
  });

  it("Vater, Vollzeit: nothing erfuellt, despite skipped questions", () => {
    expect(status(vaterVollzeit)).toEqual({
      elterngeld: "nicht-erfuellt",
      elternzeit: "nicht-erfuellt",
      mutterschutz: "nicht-erfuellt",
      mutterschaftsgeld: "nicht-erfuellt",
    });
    expect(evaluateFamilienleistung("elterngeld", vaterVollzeit)).toEqual({
      status: "nicht-erfuellt",
      fundstelle: "§ 1 Abs. 1 Nr. 4, Abs. 6 BEEG",
    });
  });

  // Known limitation of Stufe 1: should be "Beratung empfohlen" (Stufe 2)
  it("Schwangere Beamtin: only Elterngeld", () => {
    expect(status(schwangereBeamtin)).toEqual({
      elterngeld: "erfuellt",
      elternzeit: "nicht-erfuellt",
      mutterschutz: "nicht-erfuellt",
      mutterschaftsgeld: "nicht-erfuellt",
    });
  });

  it("counts one fitting answer of a Mehrfachauswahl", () => {
    const auchAngestellt = {
      ...schwangereSelbststaendige,
      erwerbsart: ["selbststaendig", "angestellt"],
    };

    expect(evaluateFamilienleistung("elternzeit", auchAngestellt).status).toBe("erfuellt");
  });

  it("stays offen while answers are missing", () => {
    expect(status({})).toEqual({
      elterngeld: "offen",
      elternzeit: "offen",
      mutterschutz: "offen",
      mutterschaftsgeld: "offen",
    });
    expect(evaluateFamilienleistung("elterngeld", { wohnsitz_de: ["ja"] }).status).toBe("offen");
  });
});

describe("getRelevanteAufgaben", () => {
  it("drops the Aufgaben of nicht-erfuellt Familienleistungen", () => {
    const titel = getRelevanteAufgaben(vaterVollzeit).map((aufgabe) => aufgabe.titel);

    expect(titel).not.toContain("Elterngeld beantragen");
    expect(titel).not.toContain("Elternzeit beim Arbeitgeber anmelden");
    expect(titel).not.toContain("Mutterschaftsgeld beantragen");
    expect(titel).toContain("Anmeldung beim Standesamt");
    expect(titel).toHaveLength(12);
  });

  it("keeps all Aufgaben while everything is offen", () => {
    expect(getRelevanteAufgaben({})).toEqual(aufgaben);
  });
});
