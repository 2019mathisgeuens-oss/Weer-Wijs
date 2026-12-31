# Weerwijs op je iPhone zetten

1. Open de link van de app in **Safari** (niet in een andere browser of in een chatvenster).
2. Tik op **Deel** (het vierkantje met het pijltje omhoog). Zie je het niet? Tik eerst op de **drie puntjes** onderaan.
3. Scrol naar beneden en kies **Zet op beginscherm**. Staat er een schakelaar **Open als webapp**, laat die dan aan.
4. Tik op **Voeg toe**. Weerwijs staat nu tussen je andere apps.
5. Open de app en tik op **Gebruik mijn locatie**, of zoek je gemeente.

## Zo gebruik je de app

- **Vandaag**: het weer van alle bronnen samen. Elke gekleurde lijn is een bron. Tik op een naam om enkel dat weerbericht te zien, of op een uur om alle bronnen naast elkaar te zien.
- **Week**: tik op een dag voor de voorspelling per bron.
- **Bronnen**: welke bron de voorbije maand het best klopte, in het totaal en apart voor temperatuur, regen en wind.
- **+** bovenaan: plaatsen toevoegen, een eigen naam geven (Thuis, School) of verwijderen.

## Widget

Tik in de app onderaan **Vandaag** op **Widget op je beginscherm zetten** en volg de stappen. De widget draait in de gratis app Scriptable.

## Voor wie de code bekijkt

Gewone HTML, CSS en JavaScript, zonder bouwstap. `weer.js` is het rekenwerk (`node --test`), `data.js` haalt de gegevens op, `beeld.js` tekent, `app.js` is de bediening. `scripts/maak-widget.mjs` voegt `weer.js` en `widget/scriptable.js` samen tot de widget.
`.github/workflows/online.yml` zet de app online op GitHub Pages en ververst elk uur de metingen van het KMI (`scripts/haal-metingen.mjs`).

Voorspellingen: Open-Meteo (CC BY 4.0, gratis voor niet-commercieel gebruik). Metingen: © KMI, opendata.meteo.be (CC BY 4.0). Lettertype: Gabarito (OFL).
