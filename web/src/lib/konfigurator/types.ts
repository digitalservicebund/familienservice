import type { FamilienleistungKurz } from "../strapi";

//
// Familienleistungen
//
export type Familienleistung = FamilienleistungKurz & {
  requirements: Requirement[];
};

/**
 * All requirements of a Familienleistung must be met.
 * Within one requirement, one of its conditions is enough.
 */
export type Requirement = Condition[];

export type Condition = {
  fact: Fact;
  matchingValues: string[];
};

export type Fact<Value extends string = string> = {
  key: string;
  question: string;
  answerOptions: AnswerOption<Value>[];
};

export type AnswerOption<Value extends string = string> = {
  value: Value;
  label: string;
};

//
// Checklists
//
export type Task = {
  id: number;
  title: string;
  section: "before-birth" | "after-birth";
  familienleistung?: Familienleistung;
};
