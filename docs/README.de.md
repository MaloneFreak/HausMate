# HausMate

[English](../README.md) · [Português](README.pt.md) · **Deutsch** · [Español](README.es.md)

Eine leichte Web-App für WGs: wer was putzt, wer den Müll rausbringt, wer das Klopapier bezahlt hat und ob die Party am Samstag für alle passt.

Im Browser öffnen oder auf den Startbildschirm legen. Mitbewohner kommen über einen Link dazu und tippen nur ihren Namen ein. Es gibt kein Passwort, keine E-Mail-Adresse und keinen App Store.

![Start, Müll, Einkauf und Partys auf dem Handy](screens.png)

## Was sie kann

- **Zuerst das, was ansteht.** Die App öffnet mit deiner eigenen Liste: was du bis wann putzt, welche Party auf deine Antwort wartet, welche Tonnen deine sind und wem du Geld schuldest. Das meiste ist dort mit einem Tipp erledigt. Was bei den anderen offen ist, steht darunter.
- **Putzplan.** Orte, Häufigkeit und Reihenfolge festlegen. Ist jemand fertig, geht die Reihe weiter. Ein Foto ist möglich, und die anderen können die Aufgabe bestätigen oder wieder öffnen.
- **Müll.** Ein Tipp auf „Hab ich rausgebracht“. Jede Tonne zeigt, wer dran ist und wer zuletzt dran war.
- **Gemeinsame Produkte und Kosten.** Markieren, was ausgeht. Wer einkauft, gibt den Preis ein, und er wird auf die gewählten Leute aufgeteilt. Die App schlägt vor, wer wem wie viel zahlt.
- **Partys.** Mit Datum, Uhrzeit und Zahl der Gäste ankündigen. Alle stimmen zu oder lehnen ab und können etwas dazu schreiben.
- **Hell und dunkel.** Die App richtet sich nach dem Gerät, oder jede Person wählt selbst.
- **Sechs Sprachen.** Deutsch, Englisch, Portugiesisch, Spanisch, Kannada und Bengalisch gleichzeitig in einer WG. Wählt Ana „Papel higiênico“ aus der Liste, liest Ben „Klopapier“.

### WG-Regeln

- **Einspringen kostet nichts.** Bringst du den Müll für Ben raus, bleibt Ben dran.
- **Wer neu einzieht, ist automatisch in der Reihe**, außer die Aufgabe gilt nur für bestimmte Leute.
- **Fotos** sind je WG aus, freiwillig (Standard) oder Pflicht. Nach 30 Tagen werden sie gelöscht.
- **Partys** brauchen ein Ja von allen (Standard) oder von mehr als der Hälfte. Ändert sich der Plan, werden alle neu gefragt.
- **Wer auszieht**, gibt seine Aufgaben an die nächste Person weiter. Offene Schulden bleiben sichtbar.

## Ausprobieren

Du brauchst [Node.js](https://nodejs.org) ab Version 22.19.

```sh
npm install
npm run dev
```

Wie du die App ins Netz stellst und wie der Code aufgebaut ist, steht im [englischen README](../README.md#put-it-online).
