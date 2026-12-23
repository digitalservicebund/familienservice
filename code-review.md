# Code-Review: `origin/main...HEAD`

Stand: 23.12.2026

## Fazit

**Die Logik aus der Excel ist korrekt abgebildet.** Schritte, Fragen und Regeln stimmen überein. Offen sind Fehler im Code rund um die Logik, die nicht umgesetzte Detailansicht zu Schritt 25 und einige Punkte, die in der Excel selbst geklärt werden sollten.

Grundlage: `Familienservice_Schritte_x_Fragen (3).xlsx` (Blätter „Schritte“ und „Fragen“). Es wurde nur Code gelesen und verglichen. `node` war beim Review nicht verfügbar, Tests und App liefen nicht.

## 1. Abgleich mit der Excel

| Bereich                                                                      | Ergebnis         | Geprüft                   |
| ---------------------------------------------------------------------------- | ---------------- | ------------------------- |
| 48 Schritte: Titel, Regel, „Nur vor Geburt“, Phase, Frist, Empfehlung, „Wo?“ | keine Abweichung | per Skript, Feld für Feld |
| Fragen: Texte, Optionen, Einfach/Mehrfach, „Nur fragen wenn“                 | stimmt           | manuell                   |
| 18 Regeln                                                                    | stimmt           | manuell                   |

### In der Excel vorgesehen, aber nicht umgesetzt

- **Detailansicht zu Schritt 25 (Kind krankenversichern) fehlt.** Die Regeln `FAMILIENVERSICHERUNG_EINKOMMENSABHAENGIG`, `PRIVAT_VERSICHERT` und `GKV_MOEGLICH` sind in `data.ts` definiert, werden aber nirgends angezeigt. Die Frage nach der Versicherung des anderen Elternteils hat dadurch keine sichtbare Wirkung.
- **Spalten „Hinweis“ (J) und „Setzt voraus“ (K)** werden nicht verwendet. Auch „Leistung / Thema“ (E) und „Quelle“ (L) sind nicht übernommen. Falls das Absicht ist, ist nichts zu tun.

## 2. Code-Fehler

### Vor dem Merge beheben

1. **Ungültiges Datum führt zum Absturz** (`web/src/lib/konfigurator/deadline.ts`, `isDate`)
   - Monat 13 oder Tag 32 werfen einen `RangeError`. „Weiter“ tut dann nichts.
   - Ein geteilter Link wie `#bezugsdatum=2027-13-01` zeigt eine leere Ergebnisseite.
   - Fix: bei `Number.isNaN(date.getTime())` `false` zurückgeben und Tests ergänzen.
2. **Antwort auf „Ist das Kind schon geboren?“ wird vom Datum überschrieben** (`browser.ts`, `initFactPage`)
   - „Noch nicht“ mit einem Termin von heute oder früher wird zu „ja“, etwa bei überschrittenem Termin.
   - Laut Code-Kommentar ist die Ableitung Absicht. Die Excel führt es aber als eigene Frage und sieht kein Überschreiben vor.
   - Vorschlag: Antwort behalten und bei Widerspruch eine Meldung zeigen.

### Kleinere Punkte

3. **PDF ohne vergangene Schritte** (`ShareChecklist.astro`): Ist das Akkordeon zugeklappt, fehlen die Karten im Ausdruck.
4. **Zeitfenster beim Mutterschaftsgeld nach der Geburt** (Schritt 19): „7 bis 6 Wochen vor ET“ wird dann vom Geburtsdatum aus berechnet und ist falsch.
5. **Fortschrittsanzeige springt** (`[fact].astro`): Übersprungene Fragen zählen mit.
6. **Veraltete Blattnamen in Kommentaren** (`data.ts`, `types.ts`, `deadline.ts`): Dort stehen „Attribute“ und „Konfigurator“, die Blätter heißen „Fragen“ und „Schritte“.

## 3. In der Excel zu klären

Hier folgt der Code der Excel. Änderungen sollten zuerst dort passieren.

- **„Weiß ich nicht“ beim Beruf** erfüllt keine Erwerbsregel. Bei der schwangeren Person fallen dadurch die Schritte 3, 4, 18, 19, 20, 22, 24 und 38 weg, obwohl ein Anspruch bestehen kann. (Im ersten Review als Code-Fehler eingestuft.)
- **Schritt 21 (Mutterschutz nach Fehlgeburt)** hat keine Regel und kein „Nur vor Geburt“. Er erscheint deshalb auch bei geborenem Kind unter „Nächste Schritte“. Empfehlung: zeitnah ändern, da das Eltern verletzen kann.
- **Schritt 19 (Mutterschaftsgeld beantragen)** ist nicht als „Nur vor Geburt“ markiert. Zu klären ist, was nach der Geburt angezeigt werden soll (siehe Punkt 4).
- **Schritt 45 (Pflegegrad, Frühförderung)**: „Besonderheiten“ wird nur nach der Geburt gefragt. Der Schritt erscheint vorher nie, trotz „sobald absehbar“.
- **Spalte „Genutzt von Schritt“** im Blatt „Fragen“ nennt eine Nr. 49, es gibt aber nur 48 Schritte.
