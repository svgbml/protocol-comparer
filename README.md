# Protocolvergelijker

Laat zien wat er tussen twee of meer versies van een labprotocol is veranderd, met extra aandacht voor hoeveelheden, tijden en temperaturen.

*English: shows what changed between two or more versions of a lab protocol, with extra attention to amounts, times and temperatures. Use the English button at the top.*

<!-- screenshots:start -->
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/overview-dark.png"><img src="docs/screenshots/overview.png" alt="Twee versies van een verzonnen protocol naast elkaar, met de veranderde hoeveelheden in de middelste kolom" width="1200"></picture>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/versions-dark.png"><img src="docs/screenshots/versions.png" alt="Drie versies van een verzonnen protocol, met per stap hoe de hoeveelheden zijn verlopen" width="1200"></picture>
<!-- screenshots:end -->

## Gebruiken

1. Download `Protocol-Comparer.html` bij [Releases](../../releases/latest).
2. Dubbelklik op het bestand. Het opent in je browser.
3. Kies de oude en de nieuwe versie, of sleep alle versies samen in het venster.

Installeren is niet nodig. Op het startscherm staat een verzonnen voorbeeld. Het programma leest `.docx` en `.txt`. Uit een pdf kun je de tekst kopiëren en plakken.

## Wat het kan

- Het zet oude en nieuwe stappen naast elkaar, ook als er stappen zijn toegevoegd, vervallen of verplaatst.
- Het rekent met eenheden: 400 µl en 0,4 ml zijn gelijk, 1 uur en 90 min niet. Je ziet de factor of het verschil in graden.
- Het waarschuwt bij een factor 10 of meer, bij een toegevoegd of verdwenen “niet”, en bij een andere stof naast dezelfde hoeveelheid.
- Het ziet wanneer “herhaal stap 7” nog naar het oude stapnummer verwijst.
- In tabellen haalt het de eenheid uit de kolomtitel, zoals “Volume (µl)”.
- Met drie of meer versies laat *Alle versies* per stap zien hoe elke hoeveelheid is verlopen, en wanneer een oude waarde terugkomt. Elke twee versies kun je naast elkaar zetten.
- De lijst met verschillen kun je opslaan als CSV of afdrukken.

## Internet en updates

Je bestanden blijven op je eigen computer. Zodra je een bestand opent, blokkeert de browser elke verbinding. Het kijkt hoogstens één keer per dag bij GitHub of er een nieuwe versie is; uitzetten kan bij *Uitleg*. Met *Bijwerken* vervangt het zichzelf in Chrome en Edge. In andere browsers download je zo het nieuwe bestand.

## Waar je op moet letten

- Het is een hulpmiddel. Lees een nieuw protocol altijd zelf door voordat je ermee werkt.
- Kopteksten, voetteksten, formules en de inhoud van afbeeldingen worden niet vergeleken. Je ziet wel of er andere afbeeldingen in staan.
- Bijgehouden wijzigingen in Word worden gelezen alsof ze zijn geaccepteerd.
- Een stap die in tweeën is gesplitst, verschijnt als één gewijzigde en één nieuwe stap.
- Getest met verzonnen protocollen, met Word-bestanden die door python-docx en LibreOffice zijn gemaakt, en in Chromium. Niet getest met een bestaand protocol dat in Word zelf is geschreven, en niet in Firefox of Safari.

## Voor ontwikkelaars

De tool is in JavaScript geschreven, omdat hij dan zonder installatie in de browser werkt en de bestanden op de computer blijven. Er zijn geen dependencies. `docx.js` leest Word-bestanden, `calc.js` vergelijkt, `app.js` is het scherm, `text.js` bevat de teksten en `example.js` het verzonnen voorbeeld. De bestanden die met `kit` beginnen zijn in elke tool uit [tool-starter](https://github.com/svgbml/tool-starter) hetzelfde.

```
node --test       # tests
node build.js     # maakt dist/Protocol-Comparer.html
node look.js      # opent het programma in een browser en maakt schermafbeeldingen (heeft Playwright nodig)
```

Nieuwe versie uitbrengen: verhoog `version` in `tool.js` en start bij *Actions* de workflow *Release*. Die maakt de release en zet het programma op de branch `program`, waar de updater kijkt. De updater werkt alleen als de repository openbaar is.
