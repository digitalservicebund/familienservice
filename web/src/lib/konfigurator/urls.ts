/**
 * Konfigurator user flow: an intro, one page per fact, then the result. Answers travel as query
 * parameters from page to page and are neither sent anywhere nor stored.
 */
import type { Answers } from "./engine";
import { facts } from "./data";
import type { Fact } from "./types";

export const KONFIGURATOR_PATH = "/konfigurator";
export const RESULT_PATH = `${KONFIGURATOR_PATH}/ergebnis`;

export function factPath(fact: Fact): string {
  return `${KONFIGURATOR_PATH}/${fact.key}`;
}

/** The known answers from the query string; unknown facts and values are dropped. */
export function getAnswersFromUrl(url: URL): Answers {
  const answers: Answers = {};
  for (const fact of facts) {
    const values = fact.answerOptions
      .map((answerOption) => answerOption.value)
      .filter((value) => url.searchParams.getAll(fact.key).includes(value));
    if (values.length > 0) answers[fact.key] = values;
  }
  return answers;
}

/** Path with the given answers as query string, so they survive navigating back and forth. */
export function withAnswers(path: string, answers: Answers): string {
  const query = new URLSearchParams(
    Object.entries(answers).flatMap(([key, values]) => values.map((value) => [key, value])),
  );
  return query.size > 0 ? `${path}?${query}` : path;
}
