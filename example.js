'use strict';
// Invented protocols for the example button. Not a validated method: do not use them in a laboratory.
globalThis.Example = {
  nl: {
    old: { name: 'DNA-isolatie v1 (verzonnen)', text: `# DNA-isolatie uit wangslijmvlies
Verzonnen voorbeeld, niet gebruiken in het lab.
# Lysis
1. Knip de wattenstaaf af in een buis van 1,5 ml.
2. Voeg 400 µl lysisbuffer en 20 µl proteïnase K toe.
3. Vortex 10 s.
4. Incubeer 1 uur bij 56 °C en meng elke 10 min.
5. Verwijder de wattenstaaf.
# Zuivering
6. Voeg 200 µl ethanol toe en meng door zwenken.
7. Breng het mengsel over op de kolom en centrifugeer 1 min bij 8.000 x g.
8. Was twee keer met 500 µl wasbuffer.
9. Herhaal stap 7 als er vloeistof op de kolom blijft staan.
10. Elueer met 50 µl elutiebuffer en laat 1 min staan bij kamertemperatuur.
11. Bewaar het eluaat bij -20 °C.
# PCR-mix
Onderdeel	Volume (µl)	Eindconcentratie
Mastermix	12,5	1x
Primer F	1	0,4 µM
Primer R	1	0,4 µM
Water	8,5	
DNA	2	` },
    new: { name: 'DNA-isolatie v2 (verzonnen)', text: `# DNA-isolatie uit wangslijmvlies
Verzonnen voorbeeld, niet gebruiken in het lab.
# Lysis
1. Knip de wattenstaaf af in een buis van 1,5 ml.
2. Voeg 0,4 ml lysisbuffer en 25 µl proteïnase K toe.
3. Vortex 10 s.
4. Incubeer 90 min bij 56 °C en meng elke 10 min.
5. Centrifugeer kort om druppels uit het deksel te halen.
6. Verwijder de wattenstaaf.
# Zuivering
7. Voeg 200 µl ethanol toe en meng door zwenken, niet vortexen.
8. Breng het mengsel over op de kolom en centrifugeer 1 min bij 8.000 x g.
9. Was twee keer met 500 µl wasbuffer.
10. Herhaal stap 7 als er vloeistof op de kolom blijft staan.
11. Elueer met 5 µl elutiebuffer en laat 5 min staan bij kamertemperatuur.
12. Bewaar het eluaat bij -80 °C.
# PCR-mix
Onderdeel	Volume (µl)	Eindconcentratie
Mastermix	12,5	1x
Primer F	0,5	0,2 µM
Primer R	0,5	0,2 µM
Water	9,5	
DNA	2	` },
  },
  en: {
    old: { name: 'DNA extraction v1 (invented)', text: `# DNA extraction from cheek swabs
Invented example, do not use in the lab.
# Lysis
1. Cut the swab into a 1.5 ml tube.
2. Add 400 µl lysis buffer and 20 µl proteinase K.
3. Vortex for 10 s.
4. Incubate for 1 hour at 56 °C and mix every 10 min.
5. Remove the swab.
# Clean-up
6. Add 200 µl ethanol and mix by inverting.
7. Transfer the mixture to the column and centrifuge for 1 min at 8,000 x g.
8. Wash twice with 500 µl wash buffer.
9. Repeat step 7 if liquid remains on the column.
10. Elute with 50 µl elution buffer and leave for 1 min at room temperature.
11. Store the eluate at -20 °C.
# PCR mix
Component	Volume (µl)	Final concentration
Master mix	12.5	1x
Primer F	1	0.4 µM
Primer R	1	0.4 µM
Water	8.5	
DNA	2	` },
    new: { name: 'DNA extraction v2 (invented)', text: `# DNA extraction from cheek swabs
Invented example, do not use in the lab.
# Lysis
1. Cut the swab into a 1.5 ml tube.
2. Add 0.4 ml lysis buffer and 25 µl proteinase K.
3. Vortex for 10 s.
4. Incubate for 90 min at 56 °C and mix every 10 min.
5. Spin briefly to collect drops from the lid.
6. Remove the swab.
# Clean-up
7. Add 200 µl ethanol and mix by inverting, do not vortex.
8. Transfer the mixture to the column and centrifuge for 1 min at 8,000 x g.
9. Wash twice with 500 µl wash buffer.
10. Repeat step 7 if liquid remains on the column.
11. Elute with 5 µl elution buffer and leave for 5 min at room temperature.
12. Store the eluate at -80 °C.
# PCR mix
Component	Volume (µl)	Final concentration
Master mix	12.5	1x
Primer F	0.5	0.2 µM
Primer R	0.5	0.2 µM
Water	9.5	
DNA	2	` },
  },
};
// A third version, for comparing more than two: one mistake of version 2 is corrected and one amount changes again.
for (const [lang, name, swaps] of [
  ['nl', 'DNA-isolatie v3 (verzonnen)', [['25 µl proteïnase', '30 µl proteïnase'], ['Herhaal stap 7', 'Herhaal stap 8'], ['Elueer met 5 µl', 'Elueer met 50 µl']]],
  ['en', 'DNA extraction v3 (invented)', [['25 µl proteinase', '30 µl proteinase'], ['Repeat step 7', 'Repeat step 8'], ['Elute with 5 µl', 'Elute with 50 µl']]],
]) Example[lang].third = { name, text: swaps.reduce((s, [a, b]) => s.replace(a, b), Example[lang].new.text) };
