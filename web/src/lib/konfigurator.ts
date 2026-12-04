/**
 * Konfigurator prototype (user flow only): an intro, the questions below one per page, then a
 * checklist. Answers travel as query parameters from page to page and are neither sent anywhere
 * nor stored. The checklist is dummy content and does not depend on the answers yet.
 */

export interface Antwort {
  value: string;
  label: string;
  /** Short form for the "Ihre Angaben" summary on the result page */
  kurz: string;
}

export interface Frage {
  /** URL segment and query parameter name */
  id: string;
  frage: string;
  antworten: Antwort[];
}

export const fragen: Frage[] = [
  {
    id: "erwerbstaetigkeit",
    frage: "Sind Sie aktuell erwerbstätig?",
    antworten: [
      {
        value: "angestellt",
        label: "Ja, ich bin angestellt tätig (auch Teilzeit, Minijob oder Ausbildung)",
        kurz: "Angestellt",
      },
      {
        value: "selbststaendig",
        label: "Ja, ich bin selbstständig oder freiberuflich tätig",
        kurz: "Selbstständig",
      },
      {
        value: "nicht-erwerbstaetig",
        label:
          "Nein, ich bin derzeit nicht erwerbstätig (z. B. arbeitssuchend, in Elternzeit, im Studium oder in Rente)",
        kurz: "Nicht erwerbstätig",
      },
    ],
  },
  {
    id: "familienstand",
    frage: "Sind Sie verheiratet?",
    antworten: [
      { value: "verheiratet", label: "Ja, ich bin verheiratet", kurz: "Verheiratet" },
      { value: "getrennt", label: "Ja, aber ich bin getrennt", kurz: "Getrennt" },
      { value: "nicht-verheiratet", label: "Nein, ich bin nicht verheiratet", kurz: "Nicht verheiratet" },
      { value: "verwitwet", label: "Nein, ich bin verwitwet", kurz: "Verwitwet" },
    ],
  },
];

export const KONFIGURATOR_PFAD = "/konfigurator";
export const ERGEBNIS_PFAD = `${KONFIGURATOR_PFAD}/ergebnis`;

export function fragePfad(frage: Frage): string {
  return `${KONFIGURATOR_PFAD}/${frage.id}`;
}

/** The known answers from the query string; unknown questions and values are dropped. */
export function antwortenAus(params: URLSearchParams): Map<Frage, Antwort> {
  const antworten = new Map<Frage, Antwort>();
  for (const frage of fragen) {
    const antwort = frage.antworten.find((a) => a.value === params.get(frage.id));
    if (antwort) antworten.set(frage, antwort);
  }
  return antworten;
}

/** Path with the given answers as query string, so they survive navigating back and forth. */
export function mitAntworten(pfad: string, antworten: Map<Frage, Antwort>): string {
  const query = new URLSearchParams([...antworten].map(([frage, antwort]) => [frage.id, antwort.value]));
  return query.size > 0 ? `${pfad}?${query}` : pfad;
}

export interface Schritt {
  titel: string;
  erledigt?: boolean;
}

export interface Abschnitt {
  titel: string;
  schritte: Schritt[];
}

/** Dummy checklist for the prototype. Linking it to the answers comes later. */
export const checkliste: Abschnitt[] = [
  {
    titel: "Vor der Geburt",
    schritte: [
      { titel: "Frauenärztliche Praxis suchen", erledigt: true },
      { titel: "Hebamme suchen" },
      { titel: "Geburtseinrichtung suchen und Anmeldung der Geburt" },
      { titel: "Geburtsvorbereitungskurse besuchen" },
      { titel: "Kinderärztliche Praxis suchen", erledigt: true },
      { titel: "Mutterschaftsgeld beantragen" },
      { titel: "Elterngeld planen" },
      { titel: "Vaterschaftsanerkennung" },
      { titel: "Sorgerechtserklärung", erledigt: true },
      { titel: "Kitaplatz oder Tagespflegeperson suchen" },
    ],
  },
  {
    titel: "Nach der Geburt",
    schritte: [
      { titel: "Anmeldung beim Standesamt" },
      { titel: "Anmeldung bei der Krankenkasse" },
      { titel: "Steuerliche Identifikationsnummer erhalten" },
      { titel: "Kindergeld beantragen" },
      { titel: "Elterngeld beantragen" },
      { titel: "Elternzeit beim Arbeitgeber anmelden" },
    ],
  },
];
