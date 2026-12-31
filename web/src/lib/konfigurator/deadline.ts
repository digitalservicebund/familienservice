/**
 * Deadlines and recommendations of the checklist steps. Written relative to the ET or the birth,
 * they are computed from the Bezugsdatum (bezugsdatum: the expected date of birth, or the birthday
 * once the child is born):
 *
 *   ab 28 Wochen vor ET            -> ab 30.05.2026
 *   bis 1 Woche nach der Geburt    -> bis 19.12.2026
 *   7 bis 6 Wochen vor ET          -> 24.10.2026 bis 31.10.2026
 *   bis zur Geburt                 -> bis 12.12.2026
 *
 * Before the birth, ET and Geburt both mean the Bezugsdatum. Once the child is born, it is the
 * birthday and the ET is unknown: texts relative to the ET are then shown as written. So are any
 * other text (e.g. "spätestens 7 Wochen vor Beginn der Elternzeit") and every text while there is
 * no date. Dates are YYYY-MM-DD, as stored.
 *
 * A deadline can depend on the answers, and there can be several, see ConditionalDeadline and
 * DeadlineOptions in ./types.ts.
 */
import { type Answers, evaluate } from "./engine";
import type { DeadlineOption, DeadlineOptions, Offset, Task } from "./types";

/** "Frist läuft bald ab": this many days before a deadline */
export const SOON_DAYS = 28;

/** A child can be born after the due date: up to this long it doesn't contradict "Noch nicht" */
const OVERDUE_WEEKS = 3;

export type DeadlineStatus = "expired" | "soon";

/** A stored date (YYYY-MM-DD) as it is written in German, e.g. 01.03.2027. */
export function formatDate(value: string): string {
  const [year, month, day] = value.split("-");
  return `${day}.${month}.${year}`;
}

/** A date as YYYY-MM-DD that exists, e.g. not 2027-02-30 */
export function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = toUtc(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** Day, month and year as typed (e.g. "1", "3", "2027") as YYYY-MM-DD, if that date exists. */
export function dateFromParts(day: string, month: string, year: string): string | undefined {
  const [d, m, y] = [day, month, year].map((part) => part.trim());
  if (!/^\d{1,2}$/.test(d) || !/^\d{1,2}$/.test(m) || !/^\d{4}$/.test(y)) return undefined;
  const value = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  return isDate(value) ? value : undefined;
}

/** Today in the browser's time zone, as YYYY-MM-DD */
export function today(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function toUtc(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}

/** The date plus the offset; months and years end on the last day if the day doesn't exist. */
export function addOffset(value: string, offset: Offset): string {
  const date = toUtc(value);
  if ("weeks" in offset) {
    date.setUTCDate(date.getUTCDate() + offset.weeks * 7);
  } else {
    const months = "months" in offset ? offset.months : offset.years * 12;
    const day = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + months);
    const lastDay = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
    ).getUTCDate();
    date.setUTCDate(Math.min(day, lastDay));
  }
  return date.toISOString().slice(0, 10);
}

/** The due date is so long ago that the child must be born (see OVERDUE_WEEKS) */
export function isDueDateLongPast(dueDate: string, on: string): boolean {
  return dueDate < addOffset(on, { weeks: -OVERDUE_WEEKS });
}

function bezugsdatum(answers: Answers): string | undefined {
  return answers.bezugsdatum?.[0];
}

export type Span = { from?: Offset; until?: Offset };

const UNITS: Record<string, "weeks" | "months" | "years"> = {
  woche: "weeks",
  wochen: "weeks",
  monat: "months",
  monate: "months",
  monaten: "months",
  jahr: "years",
  jahre: "years",
  jahren: "years",
};
const REFERENCE = "(?:ET|(?:der |zur )?Geburt)";
const POINT = new RegExp(`^(?:(\\d+) (\\p{L}+) (vor|nach) )?${REFERENCE}$`, "u");
const SHARED_UNIT = new RegExp(`^(\\d+) bis (\\d+) (\\p{L}+ (?:vor|nach) ${REFERENCE})$`, "u");

/** E.g. "7 Wochen vor ET", "der Geburt" */
function point(text: string): Offset | undefined {
  const match = POINT.exec(text);
  if (!match) return undefined;
  const [, amount, unitText, direction] = match;
  if (!amount) return { weeks: 0 };
  const unit = UNITS[unitText.toLowerCase()];
  if (!unit) return undefined;
  const value = Number(amount) * (direction === "vor" ? -1 : 1);
  return { [unit]: value } as Offset;
}

/** The span of a deadline or recommendation written relative to the ET or the birth, see above */
export function parseSpan(text: string): Span | undefined {
  const normalized = text.trim().replace(/\s+/g, " ");
  const shared = SHARED_UNIT.exec(normalized);
  if (shared) {
    const [, from, until, rest] = shared;
    return both(point(`${from} ${rest}`), point(`${until} ${rest}`));
  }
  if (normalized.startsWith("ab ")) return wrap({ from: point(normalized.slice(3)) });
  if (normalized.startsWith("bis ")) return wrap({ until: point(normalized.slice(4)) });
  const [from, until, ...more] = normalized.split(" bis ");
  return more.length || until === undefined ? undefined : both(point(from), point(until));
}

function both(from?: Offset, until?: Offset): Span | undefined {
  return from && until ? { from, until } : undefined;
}

function wrap(span: Span): Span | undefined {
  return span.from || span.until ? span : undefined;
}

/** The span if it can be computed: once the child is born, the ET is unknown (see above) */
function computableSpan(text: string, answers: Answers): Span | undefined {
  const born = answers.kind_geboren?.[0] === "ja";
  return born && /\bET\b/.test(text) ? undefined : parseSpan(text);
}

/** The span as dates, e.g. "bis 12.03.2027", "ab 01.02.2027", "01.02.2027 bis 01.03.2027" */
function dates(text: string, answers: Answers): string | undefined {
  const date = bezugsdatum(answers);
  const span = computableSpan(text, answers);
  if (!date || !span) return undefined;
  const start = span.from && formatDate(addOffset(date, span.from));
  const end = span.until && formatDate(addOffset(date, span.until));
  if (start && end) return `${start} bis ${end}`;
  return start ? `ab ${start}` : `bis ${end}`;
}

/** The part of a conditional deadline that is computed */
const COMPUTED_PART = /\{(.+?)\}/;

function possibleOptions(options: DeadlineOption[], answers: Answers): DeadlineOption[] {
  return options.filter(({ onlyIf }) => evaluate(onlyIf, answers) !== "unmet");
}

/** With several ways to do a step: each with its deadline, e.g. "Private Versicherung: bis …" */
export function deadlineList({ deadline }: Task, answers: Answers): string[] {
  if (typeof deadline !== "object" || !("options" in deadline)) return [];
  const possible = possibleOptions(deadline.options, answers);
  if (possible.length < 2) return [];
  return possible.map(({ name, text }) => `${name}: ${dates(text, answers) ?? text}`);
}

/** The text above the list, or the deadline of the only way. Nothing if that one has none. */
function optionsText({ intro, options }: DeadlineOptions, answers: Answers): string | undefined {
  const possible = possibleOptions(options, answers);
  if (possible.length > 1) return intro;
  const [only] = possible;
  return only && parseSpan(only.text) && (dates(only.text, answers) ?? only.text);
}

/**
 * The card's date field: the deadline as dates, or as written. Without answers it is what the server
 * renders. See also deadlineList.
 */
export function deadlineText({ deadline }: Task, answers: Answers): string | undefined {
  if (deadline === undefined || typeof deadline === "string") {
    return deadline && (dates(deadline, answers) ?? deadline);
  }
  if ("options" in deadline) return optionsText(deadline, answers);
  const { text, onlyIf, forWhom } = deadline;
  const status = evaluate(onlyIf, answers);
  if (status === "unmet") return undefined;
  if (status === "open") return `${forWhom}: ${text.replace(COMPUTED_PART, "$1")}`;
  return text.replace(COMPUTED_PART, (_, part: string) => dates(part, answers) ?? part);
}

/**
 * The texts that say when the deadline ends, if there is one with these answers, and whether it is
 * too late after the last one.
 */
function deadlineEnds({ deadline }: Task, answers: Answers): { texts: string[]; final: boolean } {
  if (deadline === undefined) return { texts: [], final: false };
  if (typeof deadline === "string") return { texts: [deadline], final: true };
  if ("options" in deadline) {
    const possible = possibleOptions(deadline.options, answers).map(({ text }) => text);
    const texts = possible.filter((text) => parseSpan(text));
    // A way without a fixed deadline stays possible
    return { texts, final: texts.length === possible.length };
  }
  const part = COMPUTED_PART.exec(deadline.text)?.[1];
  const applies = part && evaluate(deadline.onlyIf, answers) === "met";
  return { texts: applies ? [part] : [], final: !deadline.neverExpires };
}

/** The recommendation, e.g. "Empfehlung: bis 31.10.2026" or "Empfehlung: so früh wie möglich" */
export function recommendationText(task: Task, answers: Answers): string | undefined {
  const { recommendationWithoutDeadline: other } = task;
  const text = other && !deadlineText(task, answers) ? other : task.recommendation;
  return text && `Empfehlung: ${dates(text, answers) ?? text}`;
}

/**
 * Only a deadline with an end date expires; "soon" within SOON_DAYS before it. Of several, the next
 * one counts, and only after the last one it has expired. While the child is overdue, a deadline
 * relative to the birth doesn't expire: it depends on the real birthday, which is still to come.
 */
export function deadlineStatus(
  task: Task,
  answers: Answers,
  on: string = today(),
): DeadlineStatus | undefined {
  const date = bezugsdatum(answers);
  if (!date) return undefined;
  const { texts, final } = deadlineEnds(task, answers);
  const ends = texts
    .flatMap((text) => computableSpan(text, answers)?.until ?? [])
    .map((until) => addOffset(date, until))
    .sort();
  if (ends.length === 0) return undefined;
  const next = ends.find((end) => end >= on);
  if (!next) {
    const overdue = answers.kind_geboren?.[0] === "nein" && !isDueDateLongPast(date, on);
    const waitsForBirth = overdue && texts.some((text) => /\bGeburt\b/.test(text));
    return final && !waitsForBirth ? "expired" : undefined;
  }
  const daysLeft = (toUtc(next).getTime() - toUtc(on).getTime()) / 86_400_000;
  return daysLeft <= SOON_DAYS ? "soon" : undefined;
}
