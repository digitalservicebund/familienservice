/**
 * Sharing a checklist by link: the answers go into the URL fragment (after "#"), e.g.
 * /konfigurator/ergebnis#rolle=anderer-elternteil&erwerbsart=angestellt.
 *
 * Browsers never send the fragment to the server (neither in the request nor in the Referer), so
 * the answers stay in the browsers of the people who have the link. Nothing is stored on our side:
 * the link does not expire and cannot be deleted.
 */
import { facts } from "./data";
import type { Answers } from "./engine";
import { sanitizeAnswers } from "./storage";
import { RESULT_PATH } from "./urls";

/** The answers as fragment (without "#"), e.g. "rolle=anderer-elternteil". */
export function answersToFragment(answers: Answers): string {
  return new URLSearchParams(
    Object.entries(sanitizeAnswers(answers)).flatMap(([key, values]) =>
      values.map((value) => [key, value]),
    ),
  ).toString();
}

/** The known answers from a fragment (with or without "#"); anything else is dropped. */
export function answersFromFragment(fragment: string): Answers {
  const params = new URLSearchParams(fragment.replace(/^#/, ""));
  // Only the known facts are looked up: names from the link never become property names
  // (e.g. "__proto__")
  return sanitizeAnswers(
    Object.fromEntries(facts.map((fact) => [fact.key, params.getAll(fact.key)])),
  );
}

/** Absolute link to the result page with the answers, e.g. for copying. */
export function shareUrl(answers: Answers, base: string | URL): string {
  return new URL(`${RESULT_PATH}#${answersToFragment(answers)}`, base).href;
}
