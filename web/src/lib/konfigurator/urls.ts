/**
 * Konfigurator user flow: an intro, one page per Fakt, then the result. Answers travel as query
 * parameters from page to page and are neither sent anywhere nor stored.
 */
import type { Antworten } from "./engine";
import { fakten } from "./data";
import type { Fakt } from "./types";

export const KONFIGURATOR_PFAD = "/konfigurator";
export const ERGEBNIS_PFAD = `${KONFIGURATOR_PFAD}/ergebnis`;

export function faktPfad(fakt: Fakt): string {
  return `${KONFIGURATOR_PFAD}/${fakt.schluessel}`;
}

/** The known answers from the query string; unknown Fakten and werte are dropped. */
export function getAntwortenFromUrl(url: URL): Antworten {
  const antworten: Antworten = {};
  for (const fakt of fakten) {
    const werte = fakt.antwortoptionen
      .map((antwortoption) => antwortoption.wert)
      .filter((wert) => url.searchParams.getAll(fakt.schluessel).includes(wert));
    if (werte.length > 0) antworten[fakt.schluessel] = werte;
  }
  return antworten;
}

/** Path with the given answers as query string, so they survive navigating back and forth. */
export function mitAntworten(pfad: string, antworten: Antworten): string {
  const query = new URLSearchParams(
    Object.entries(antworten).flatMap(([schluessel, werte]) =>
      werte.map((wert) => [schluessel, wert]),
    ),
  );
  return query.size > 0 ? `${pfad}?${query}` : pfad;
}
