/**
 * Overview of all steps and rules for the team (/konfigurator/cheatsheet): turns the rules from
 * ./data.ts into text, so the page always shows what the Konfigurator really does.
 */
import { facts, shortLabels, tasks } from "./data";
import { UNKNOWN_VALUES } from "./engine";
import type { Condition, Expression, Fact, Task } from "./types";

export function factLabel(fact: Fact): string {
  return shortLabels[fact.key] ?? fact.question;
}

/**
 * The answers that make a step or a follow-up question visible. Negated these are the other
 * answers, without "Weiß ich nicht" and "Möchte ich nicht sagen": they decide nothing. Only right
 * for questions with a single answer, with several "not A" is not the same as "B".
 */
export function visibleLabels({ fact, matchingValues }: Condition, negated = false): string[] {
  return fact.answerOptions
    .filter(({ value }) =>
      negated
        ? !matchingValues.includes(value) && !UNKNOWN_VALUES.includes(value)
        : matchingValues.includes(value),
    )
    .map(({ label }) => label);
}

/**
 * The question and the answers after which a follow-up question is asked. "Weiß ich nicht" and
 * "Möchte ich nicht sagen" are among them: they rule nothing out.
 */
function trigger(
  expression: Expression,
  negated = false,
): { fact: Fact; answers: string[] } | undefined {
  if ("fact" in expression) {
    const { fact } = expression;
    const visible = visibleLabels(expression, negated);
    const answers = fact.answerOptions
      .filter(({ value, label }) => visible.includes(label) || UNKNOWN_VALUES.includes(value))
      .map(({ label }) => label);
    return { fact, answers };
  }
  // The tree has no picture for "all" and "any": no question needs them so far, see the test
  return "not" in expression ? trigger(expression.not, !negated) : undefined;
}

/** The follow-up questions of a question, those after the same answers together */
export function followUps(fact: Fact): { answers: string[]; facts: Fact[] }[] {
  const branches = new Map<string, { answers: string[]; facts: Fact[] }>();
  for (const other of facts) {
    const askedAfter = other.askIf && trigger(other.askIf);
    if (askedAfter?.fact !== fact) continue;
    const key = askedAfter.answers.join("|");
    const branch = branches.get(key) ?? { answers: askedAfter.answers, facts: [] };
    branch.facts.push(other);
    branches.set(key, branch);
  }
  return [...branches.values()];
}

/** The answers of a question that are only offered after certain answers to another one */
export function conditionalOptions(fact: Fact): { label: string; after: string }[] {
  return fact.answerOptions.flatMap(({ label, askIf }) => {
    const askedAfter = askIf && trigger(askIf);
    if (!askedAfter) return [];
    return [{ label, after: `${factLabel(askedAfter.fact)}: ${askedAfter.answers.join(", ")}` }];
  });
}

/** The questions an expression depends on, each once */
export function factsOf(expression: Expression): Fact[] {
  if ("fact" in expression) return [expression.fact];
  if ("not" in expression) return factsOf(expression.not);
  const parts = "all" in expression ? expression.all : expression.any;
  return [...new Set(parts.flatMap(factsOf))];
}

/** The steps whose rule depends on the question */
export function tasksOf(fact: Fact): Task[] {
  return tasks.filter((task) => task.rule && factsOf(task.rule.condition).includes(fact));
}

/** How the parts belong together. Negated, "und" and "oder" change places. */
export function connector(
  expression: { all: Expression[] } | { any: Expression[] },
  negated = false,
): "und" | "oder" {
  return "all" in expression !== negated ? "und" : "oder";
}

/** The filter: only the steps that depend on a question. */
export function initOverview(root: Document = document): void {
  const select = root.querySelector<HTMLSelectElement>("[data-overview-filter]");
  const count = root.querySelector<HTMLElement>("[data-overview-count]");
  const steps = [...root.querySelectorAll<HTMLElement>("[data-overview-step]")];
  if (!select || !count) return;

  const update = () => {
    for (const step of steps) {
      const keys = (step.dataset.overviewStep ?? "").split(" ").filter(Boolean);
      step.hidden = select.value !== "" && !keys.includes(select.value);
    }
    for (const section of root.querySelectorAll<HTMLElement>("[data-overview-section]")) {
      section.hidden = !section.querySelector("[data-overview-step]:not([hidden])");
    }
    count.textContent = `${steps.filter((step) => !step.hidden).length} von ${steps.length} Schritten`;
  };
  select.addEventListener("change", update);
  // The browser may have kept the choice when the page was reloaded
  update();
}
