import { describe, expect, it } from "vitest";

import { tasks } from "./data";
import {
  addOffset,
  dateFromParts,
  deadlineList,
  deadlineStatus,
  deadlineText,
  formatDate,
  isDate,
  parseSpan,
  recommendationText,
  today,
} from "./deadline";

const task = (id: number) => tasks.find((other) => other.id === id)!;
const born = { kind_geboren: ["ja"], bezugsdatum: ["2026-12-12"] };
const expected = { kind_geboren: ["nein"], bezugsdatum: ["2026-12-12"] };

describe("isDate", () => {
  it("accepts only dates that exist", () => {
    expect(isDate("2027-03-01")).toBe(true);
    expect(isDate("2028-02-29")).toBe(true);
    for (const value of ["2027-02-30", "2027-13-01", "2027-00-10", "2027-01-32", "1.3.2027"]) {
      expect(isDate(value)).toBe(false);
    }
  });
});

describe("addOffset", () => {
  it("adds weeks, months and years, also backwards", () => {
    expect(addOffset("2026-12-12", { weeks: 1 })).toBe("2026-12-19");
    expect(addOffset("2026-12-12", { weeks: -7 })).toBe("2026-10-24");
    expect(addOffset("2026-12-12", { months: 2 })).toBe("2027-02-12");
    expect(addOffset("2026-12-12", { years: 3 })).toBe("2029-12-12");
  });

  it("ends on the last day of a shorter month", () => {
    expect(addOffset("2027-01-31", { months: 1 })).toBe("2027-02-28");
    expect(addOffset("2024-02-29", { years: 1 })).toBe("2025-02-28");
  });
});

describe("parseSpan", () => {
  it("reads dates relative to the ET or the birth", () => {
    expect(parseSpan("bis 1 Woche nach der Geburt")).toEqual({ until: { weeks: 1 } });
    expect(parseSpan("bis 2 Monate nach der Geburt")).toEqual({ until: { months: 2 } });
    expect(parseSpan("ab 28 Wochen vor ET")).toEqual({ from: { weeks: -28 } });
    expect(parseSpan("bis zur Geburt")).toEqual({ until: { weeks: 0 } });
    expect(parseSpan("ab der Geburt")).toEqual({ from: { weeks: 0 } });
    expect(parseSpan("7 bis 6 Wochen vor ET")).toEqual({
      from: { weeks: -7 },
      until: { weeks: -6 },
    });
    expect(parseSpan("6 Wochen vor ET bis 8 Wochen nach der Geburt")).toEqual({
      from: { weeks: -6 },
      until: { weeks: 8 },
    });
    expect(parseSpan("  bis 3  Jahre nach Geburt ")).toEqual({ until: { years: 3 } });
  });

  it("leaves any other text as it is", () => {
    expect(parseSpan("so früh wie möglich")).toBeUndefined();
    expect(parseSpan("spätestens 7 Wochen vor Beginn der Elternzeit")).toBeUndefined();
    expect(parseSpan("bei Bedarf, ab der Geburt")).toBeUndefined();
    expect(parseSpan("bis 2 Tage nach der Geburt")).toBeUndefined();
    expect(parseSpan("ab 8 Wochen nach dem Kita-Start")).toBeUndefined();
  });
});

describe("deadlineText", () => {
  it("computes the dates from the Bezugsdatum", () => {
    expect(deadlineText(task(23), born)).toBe("bis 19.12.2026");
    expect(deadlineText(task(27), born)).toBe("bis 12.06.2027");
    expect(deadlineText(task(9), expected)).toBe("ab 30.05.2026");
    expect(deadlineText(task(8), born)).toBe("bis 12.12.2026");
  });

  it('shows "vor ET" as written once the child is born, as the ET is unknown then', () => {
    expect(deadlineText(task(9), born)).toBe("ab 28 Wochen vor ET");
    expect(recommendationText(task(19), born)).toBe("Empfehlung: 7 bis 6 Wochen vor ET");
  });

  it("shows the deadline as written without a date to compute from", () => {
    expect(deadlineText(task(27), {})).toBe("bis 6 Monate nach der Geburt");
    expect(deadlineText(task(13), born)).toBe(
      "spätestens 7 Wochen vor Beginn (13 Wochen für Zeit nach 3. Geburtstag)",
    );
  });

  it("has nothing without a deadline", () => {
    expect(deadlineText(task(2), born)).toBeUndefined();
  });
});

describe("deadline that depends on the answers: Verlängerter Mutterschutz", () => {
  const answers = (...besonderheiten: string[]) => ({ ...born, besonderheiten });

  it("is only for a child with a disability", () => {
    expect(deadlineText(task(22), answers("behinderung"))).toBe(
      "Diagnose bis 06.02.2027, Antrag nötig",
    );
    // Before the birth from the ET
    expect(deadlineText(task(22), { ...expected, besonderheiten: ["behinderung"] })).toBe(
      "Diagnose bis 06.02.2027, Antrag nötig",
    );
    // Without a date as written
    expect(deadlineText(task(22), { besonderheiten: ["behinderung"] })).toBe(
      "Diagnose bis 8 Wochen nach der Geburt, Antrag nötig",
    );
  });

  it("is not needed for Mehrlinge or a Frühgeburt, also with a disability", () => {
    for (const other of ["mehrlinge", "fruehgeburt"]) {
      expect(deadlineText(task(22), answers(other))).toBeUndefined();
      expect(deadlineText(task(22), answers(other, "behinderung"))).toBeUndefined();
      expect(deadlineStatus(task(22), answers(other), "2027-02-01")).toBeUndefined();
    }
  });

  it("says for whom it is while the question is not answered", () => {
    const text = "bei Behinderung des Kindes: Diagnose bis 8 Wochen nach der Geburt, Antrag nötig";
    expect(deadlineText(task(22), born)).toBe(text);
    expect(deadlineText(task(22), {})).toBe(text);
    expect(deadlineStatus(task(22), born, "2027-02-01")).toBeUndefined();
  });

  it("runs out soon, but is never shown as expired", () => {
    expect(deadlineStatus(task(22), answers("behinderung"), "2027-02-06")).toBe("soon");
    expect(deadlineStatus(task(22), answers("behinderung"), "2027-02-07")).toBeUndefined();
  });
});

describe("several deadlines: Kind krankenversichern", () => {
  const RECOMMENDATION = "Empfehlung: vor der Geburt klären, wie Ihr Kind versichert wird";
  const answers = (familie: string, e1: string, e2?: string) => ({
    ...born,
    familie: [familie],
    e1_versicherung: [e1],
    ...(e2 && { e2_versicherung: [e2] }),
  });
  const INTRO = "Die Frist hängt davon ab, wie Sie Ihr Kind versichern:";
  const FAMILY = "Familienversicherung: keine feste Frist, bald anmelden";
  const PRIVATE = "Private Versicherung: bis 12.02.2027";
  const VOLUNTARY =
    "Freiwillige gesetzliche Versicherung, falls die Familienversicherung wegen Ihres Einkommens nicht möglich ist: bis 12.03.2027";

  it.each([
    ["all GKV", answers("verheiratet", "gesetzlich", "gesetzlich")],
    ["single parent, GKV", answers("allein", "gesetzlich")],
  ])("has none if only the Familienversicherung is possible: %s", (_, given) => {
    expect(deadlineText(task(25), given)).toBeUndefined();
    expect(deadlineList(task(25), given)).toEqual([]);
    expect(recommendationText(task(25), given)).toBe(
      "Empfehlung: bald anmelden (Familienversicherung)",
    );
  });

  it.each([
    ["all PKV", answers("verheiratet", "privat", "privat")],
    ["single parent, PKV", answers("allein", "privat")],
  ])("is a single date if only a private insurance is possible: %s", (_, given) => {
    expect(deadlineText(task(25), given)).toBe("bis 12.02.2027");
    expect(deadlineList(task(25), given)).toEqual([]);
    expect(recommendationText(task(25), given)).toBe(RECOMMENDATION);
  });

  it.each([
    ["one each, not married", answers("paar", "gesetzlich", "privat"), [FAMILY, PRIVATE]],
    ["not known, single parent", answers("allein", "weiss_nicht"), [FAMILY, PRIVATE]],
    [
      "one each, married",
      answers("verheiratet", "privat", "gesetzlich"),
      [FAMILY, PRIVATE, VOLUNTARY],
    ],
    [
      "not known, married",
      answers("verheiratet", "weiss_nicht", "weiss_nicht"),
      [FAMILY, PRIVATE, VOLUNTARY],
    ],
    ["not answered", born, [FAMILY, PRIVATE, VOLUNTARY]],
  ])("lists what is possible: %s", (_, given, list) => {
    expect(deadlineText(task(25), given)).toBe(INTRO);
    expect(deadlineList(task(25), given)).toEqual(list);
    expect(recommendationText(task(25), given)).toBe(RECOMMENDATION);
  });

  it("has only expired if no way is left", () => {
    const pkv = answers("verheiratet", "privat", "privat");
    const mixed = answers("verheiratet", "privat", "gesetzlich");
    const gkv = answers("verheiratet", "gesetzlich", "gesetzlich");

    expect(deadlineStatus(task(25), pkv, "2027-02-12")).toBe("soon");
    expect(deadlineStatus(task(25), pkv, "2027-02-13")).toBe("expired");
    // The next deadline counts, then the Familienversicherung is still possible
    expect(deadlineStatus(task(25), mixed, "2027-02-12")).toBe("soon");
    expect(deadlineStatus(task(25), mixed, "2027-03-12")).toBe("soon");
    expect(deadlineStatus(task(25), mixed, "2027-03-13")).toBeUndefined();
    expect(deadlineStatus(task(25), gkv, "2027-02-12")).toBeUndefined();
  });
});

describe("recommendationText", () => {
  it("computes the recommended dates, or shows the recommendation as written", () => {
    expect(recommendationText(task(19), expected)).toBe("Empfehlung: 24.10.2026 bis 31.10.2026");
    expect(recommendationText(task(2), expected)).toBe(
      "Empfehlung: so früh wie möglich, regional knapp",
    );
    expect(recommendationText(task(19), {})).toBe("Empfehlung: 7 bis 6 Wochen vor ET");
    expect(recommendationText(task(23), expected)).toBeUndefined();
  });

  it("shows a recommendation besides a deadline", () => {
    // Babyerstausstattung: possible from 13 weeks before the ET, best until 8 weeks before
    expect(deadlineText(task(10), expected)).toBe("ab 12.09.2026");
    expect(recommendationText(task(10), expected)).toBe("Empfehlung: bis 17.10.2026");
  });
});

describe("deadlineStatus", () => {
  it("expires the day after the deadline", () => {
    expect(deadlineStatus(task(23), born, "2026-12-19")).toBe("soon");
    expect(deadlineStatus(task(23), born, "2026-12-20")).toBe("expired");
  });

  it("doesn't expire while the child is overdue, up to 3 weeks", () => {
    // ET 12.12.2026. Bundesstiftung: bis zur Geburt, Standesamt: bis 1 Woche nach der Geburt
    for (const id of [8, 23]) {
      expect(deadlineStatus(task(id), expected, "2026-12-20")).toBeUndefined();
      expect(deadlineStatus(task(id), expected, "2027-01-02")).toBeUndefined();
      expect(deadlineStatus(task(id), expected, "2027-01-03")).toBe("expired");
    }
    // As before until the computed date
    expect(deadlineStatus(task(8), expected, "2026-12-12")).toBe("soon");
  });

  it("runs out soon within 4 weeks", () => {
    // Kind krankenversichern: bis 12.02.2027
    expect(deadlineStatus(task(25), born, "2027-01-14")).toBeUndefined();
    expect(deadlineStatus(task(25), born, "2027-01-15")).toBe("soon");
  });

  it("only for a deadline with an end date", () => {
    // A recommendation never expires
    expect(deadlineStatus(task(19), born, "2027-12-01")).toBeUndefined();
    // Only a start
    expect(deadlineStatus(task(9), born, "2027-12-01")).toBeUndefined();
    // Not relative to the birth
    expect(deadlineStatus(task(13), born, "2027-12-01")).toBeUndefined();
    // No Bezugsdatum
    expect(deadlineStatus(task(23), {}, "2027-12-01")).toBeUndefined();
  });
});

describe("dates", () => {
  it("formats and gets today in the browser's time zone", () => {
    expect(formatDate("2027-03-01")).toBe("01.03.2027");
    expect(today(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
  });

  it("reads day, month and year as typed", () => {
    expect(dateFromParts("1", "3", "2027")).toBe("2027-03-01");
    expect(dateFromParts(" 01 ", "03", "2027")).toBe("2027-03-01");
    expect(dateFromParts("30", "2", "2027")).toBeUndefined();
    expect(dateFromParts("1", "3", "27")).toBeUndefined();
    expect(dateFromParts("", "3", "2027")).toBeUndefined();
    expect(dateFromParts("1.", "3", "2027")).toBeUndefined();
  });
});
