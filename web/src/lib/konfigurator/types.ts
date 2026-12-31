//
// Questions
//
export type Fact<Value extends string = string> = {
  key: string;
  question: string;
  /** single: one answer (radio), multiple: any number (checkboxes), date: a date (YYYY-MM-DD) */
  type: "single" | "multiple" | "date";
  /** Asked instead of question once kind_geboren is answered: before / after the birth */
  questionBeforeBirth?: string;
  questionAfterBirth?: string;
  /** Empty for type date */
  answerOptions: AnswerOption<Value>[];
  /**
   * The question is skipped once this is unmet. A skipped question counts as answered with nothing
   * chosen, its stored answer is dropped.
   */
  askIf?: Expression;
};

export type AnswerOption<Value extends string = string> = {
  value: Value;
  label: string;
  /** Can't be combined with other answers, e.g. "Nichts davon". Only for type multiple. */
  exclusive?: true;
  /** The answer is not offered once this is unmet, like a question (see Fact.askIf) */
  askIf?: Expression;
};

//
// Rules: when a checklist step applies
//
/** At least one of the matching values is chosen */
export type Condition = {
  fact: Fact;
  matchingValues: string[];
};

export type Expression =
  | Condition
  | { all: Expression[] }
  | { any: Expression[] }
  | { not: Expression };

export type Rule = {
  /** E.g. MUTTERSCHUTZ */
  key: string;
  description: string;
  /** "Relevant für …": shown on the steps if they may not apply */
  relevantFor?: string;
  condition: Expression;
  /**
   * Only with these answers the steps apply for sure. With any others that meet the condition they
   * may apply ("Trifft vielleicht zu"). Without it, the condition alone is enough.
   */
  certainIf?: Expression;
};

//
// Checklists
//
export type Phase = "schwangerschaft" | "geburt" | "erstes-jahr" | "durchgehend" | "kleinkind";

/** A deadline that only some of the families with this step have */
export type ConditionalDeadline = {
  /** The part in braces is computed, e.g. "Diagnose {bis 8 Wochen nach der Geburt}, Antrag nötig" */
  text: string;
  /** Without a deadline once this is unmet */
  onlyIf: Expression;
  /** Written before the text while the answers don't decide yet who has the deadline */
  forWhom: string;
  /** Something may still be possible afterwards: not marked as "Frist abgelaufen" */
  neverExpires?: true;
};

/**
 * Several ways to do a step, each with its own deadline: those that are possible with the answers
 * are listed, or may be.
 */
export type DeadlineOptions = {
  /** Before the list, says what the deadline depends on */
  intro: string;
  options: DeadlineOption[];
};

export type DeadlineOption = {
  /** Shown if there is more than one way, e.g. "Private Versicherung" */
  name: string;
  /** Computed like Task.deadline. Any other text means that there is no fixed deadline. */
  text: string;
  onlyIf: Expression;
};

export type Task = {
  id: number;
  title: string;
  phase: Phase;
  /** Without a rule the task always applies */
  rule?: Rule;
  /**
   * Only relevant before the birth: once the child is born, the task is in the past ("Vergangene
   * Schritte"), still shown but no longer among the next steps.
   */
  beforeBirth?: true;
  where?: string;
  /**
   * A date relative to the ET or the birth, e.g. "bis 1 Woche nach der Geburt", is computed (see
   * ./deadline.ts), any other text is shown as it is.
   */
  deadline?: string | ConditionalDeadline | DeadlineOptions;
  /** Computed like the deadline, but it never expires */
  recommendation?: string;
  /** Instead of the recommendation if there is no deadline with these answers */
  recommendationWithoutDeadline?: string;
  /**
   * The detail information: the Schlüssel of a Checklisten-Detailseite in the CMS. Steps that share
   * a topic share one. The step only has a detail page once it is published there.
   */
  content: string;
};

/** What the user marked a step as, on its card or detail page. Without a mark the step is open. */
export type TaskMark = "done" | "not-needed";

/** Task.id -> mark */
export type TaskMarks = Record<string, TaskMark>;

export type Offset = { weeks: number } | { months: number } | { years: number };
