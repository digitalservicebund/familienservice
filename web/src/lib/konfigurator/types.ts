//
// Questions (sheet "Attribute" of Familienservice_Schritte_x_Fragen.xlsx)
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
   * "Nur fragen wenn": the question is skipped once this is unmet. A skipped question counts as
   * answered with nothing chosen, its stored answer is dropped.
   */
  askIf?: Expression;
};

export type AnswerOption<Value extends string = string> = {
  value: Value;
  label: string;
};

//
// Rules: when a checklist step applies
//
/** At least one of the matching values is chosen */
export type Condition = {
  fact: Fact;
  matchingValues: string[];
};

/** Rule text from the sheet: ODER = any, UND = all, NICHT = not */
export type Expression =
  | Condition
  | { all: Expression[] }
  | { any: Expression[] }
  | { not: Expression };

export type Rule = {
  /** Rule ID from the sheet, e.g. MUTTERSCHUTZ */
  key: string;
  description: string;
  condition: Expression;
};

//
// Checklists (sheet "Konfigurator")
//
export type Phase = "schwangerschaft" | "geburt" | "erstes-jahr" | "durchgehend" | "kleinkind";

export type Task = {
  /** "Nr" from the sheet */
  id: number;
  title: string;
  phase: Phase;
  /** "Abhängigkeiten/ Regeln": without a rule the task always applies */
  rule?: Rule;
  /**
   * Only relevant before the birth: once the child is born, the task is in the past ("Vergangene
   * Schritte"), still shown but no longer among the next steps.
   */
  beforeBirth?: true;
  /** "Wo?" */
  where?: string;
  /**
   * "Frist", as written in the sheet: a date relative to the ET or the birth, e.g. "bis 1 Woche
   * nach der Geburt", is computed (see ./deadline.ts), any other text is shown as it is.
   */
  deadline?: string;
  /** "Empfehlung", as written in the sheet: computed like the deadline, but it never expires */
  recommendation?: string;
};

export type Offset = { weeks: number } | { months: number } | { years: number };
