# 44. English names, no word for today, the refusal heard, and no Shift, after the review of change spec 0019

- Status: Accepted (implementation in the fixes to [change spec 0019](../specs/0019-find-date-and-the-year-in-the-grid.md)), amended by [0049](0049-no-screen-reader-only-features.md)
- Date: 2026-12-24
- Amends: [0042](0042-find-date-and-the-year-in-the-grid.md) (Find date takes English month
  names and no word for today; the grid names months and weekdays in English; Ctrl+G
  leaves Shift alone)

## Context

The independent review of change spec 0019 (2026-12-23) found A to G as written, the
flows, unit tests and trace check passing, and a find costing what the year switch did at
1000 people. It raised these:

- **Enter while an input method composes** finds the text typed before the composition:
  Japanese, Chinese and Korean users confirm characters with Enter. `AppModal` already
  skips such an Enter; the field did not.
- **Names in the browser's language do not round-trip.** French "today" carries a
  typographic apostrophe a keyboard does not type; the month tooltip ("diciembre de 2027",
  "2027年12月", a Greek genitive) is refused by the field it describes; a Thai browser's
  labels and preview count Buddhist years while the field reads Gregorian ones. In a
  Spanish browser the English placeholder's "today" is refused.
- **The preview and a refusal's reason are only seen.** A screen reader hears that the
  field is invalid, not why.
- **Ctrl+Shift+G and Ctrl+Shift+K are taken** with Ctrl+G and Ctrl+K: the browser's "find
  previous", and Firefox's web console.
- **Rules no test holds.** Breaking any of these failed no test: a change of period that
  is not a find ending a pulse running and dropping one waiting (0043), since the flows
  now change the period with finds, which start pulses of their own; which year a find
  went to, since periods four years apart have the same shape, so a bare month read in the
  wrong year passed; the shortcuts' Alt guard; selecting the text on keyboard focus; the
  month's and the year's pulses being removed once run and restarted by a second find; and
  a find in the period shown setting the period again. The race c478e71 fixed, a scroll
  down before added people are drawn, remains in the UI-23 edge flow.

## Decision

- **The app's interface is English, and so are its dates.** The grid's month labels, their
  tooltips, the day header's weekday names and Find date's preview use the app's own
  English names (`lib/dates.ts`), not `Intl` in the browser's language, and count years in
  the Gregorian calendar. Find date takes English month names, long and three-letter
  short, alone, before a year or after one, ignoring case and a trailing period. The field
  accepts what the grid shows. Day names stay out of Find date.
- **Find date takes no word for today.** "Find today" beside it is the way to today. The
  placeholder names the forms that remain.
- **Enter or Escape while an input method composes is the composition's**, as in
  `AppModal`: the field does nothing with it.
- **A refusal is heard.** Its reason is the field's description and is announced when Enter
  is refused. The preview is not announced while typing, which would speak on every key.
- **Ctrl+G and Ctrl+K ignore a press with Shift held**, leaving the browser's Shift
  shortcuts alone. Caps Lock still works: it changes the key, not the modifier.
- **Every rule the review broke unnoticed gets a test**, each seen to fail with the code
  broken as the review broke it: a pulse ended by an edge step rather than a find; each
  find checked for its year, a bare month after the view has moved to another year; and the
  rest as listed above. The UI-23 edge flow waits for the added people before scrolling.

## Alternatives considered

Weighed against the owner's choices of 2026-12-24:

- **English "today" accepted beside the browser's word.** One more form, for a button that
  already exists.
- **The tooltip's own text accepted**, by reading the browser's month-and-year pattern
  (its connecting words and characters). It would round-trip, at the cost of a parser per
  language, for an interface that is English everywhere else.
- **The field alone in English, the grid in the browser's language.** A Spanish browser
  would show "diciembre" and refuse it.
- **The preview announced as it changes.** More feedback, spoken on every key.
- **Shift taken with both shortcuts,** as specified.

## Consequences

- A browser in any language shows the grid's months and weekdays in English, as it already
  shows every other text of the app.
- The language and calendar of the browser no longer reach the grid's labels, the preview
  or the parser, so their tests need no locale.
- Decision records before this one say months are named in the browser's language; they
  are history and keep it.
