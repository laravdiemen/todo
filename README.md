# Todo

Een webapp om terugkerende taken bij te houden: dingen die je elke week, elke
twee weken, elke maand, elke drie maanden of elk jaar moet doen. Gemaakt voor
iPhone en iPad, en gehost op GitHub Pages, zonder eigen server of database.

## Wat kan de app?

- Items aanmaken met een titel, categorie en schema.
- Twee soorten schema's:
  - **Na de laatste keer**: elke N dagen, weken, maanden of jaren, gerekend vanaf
    de dag dat je het het laatst deed.
  - **Vast schema**: wekelijks op een vaste dag, maandelijks op een datum (of de
    laatste dag), maandelijks op een weekdag (bijv. de laatste zaterdag), of
    jaarlijks op een datum.
- Afvinken voor vandaag of een eerdere datum, met een optionele notitie.
- Volledige geschiedenis per item, met "x dagen te laat" per keer. Eerdere
  afvinkingen en notities kun je bewerken of verwijderen.
- Een overzicht met **Te laat**, **Vandaag** en **Binnenkort**, te filteren op categorie.
- Categorieën aanmaken, hernoemen, een kleur geven en verwijderen.
- Lichte en donkere modus, met een knop om te wisselen. Zonder keuze volgt de
  app je apparaat.
- Een ritmebalk per item die volloopt van de vorige keer tot de volgende keer.

## Planning

| Fase | Wat | Status |
|---|---|---|
| 1 | Kern: datumlogica, schermen, opslag op het apparaat | ✅ klaar |
| 2 | Synchroniseren met de privé-repo `todo-data` | ✅ klaar |
| 3 | PWA: op beginscherm zetten, offline werken, badge op app-icoon | ✅ klaar |
| 4 | Dagelijkse melding om 7:00 via GitHub Actions | ✅ klaar |

## Online zetten met GitHub Pages

1. Maak de repo `todo` **publiek**: *Settings → General → Danger Zone → Change
   repository visibility*. Er staan geen geheimen in deze repo; je token staat
   alleen op je apparaten en je data in de privé-repo `todo-data`.
2. Ga naar *Settings → Pages*. Kies bij *Source* **Deploy from a branch**, dan
   branch **main** en map **/ (root)**, en klik op *Save*.
3. Na een minuut of twee staat de app op <https://laravdiemen.github.io/todo/>.

Elke `git push` naar `main` zet automatisch de nieuwe versie online.

## Op je iPhone en iPad zetten

1. Open <https://laravdiemen.github.io/todo/> in **Safari**.
2. Tik op de deelknop (vierkantje met pijl omhoog) en kies **Zet op beginscherm**.
3. Open de app vanaf je beginscherm, tik op het wolkje en plak je token.

Let op: de app op je beginscherm heeft een eigen opslag, los van Safari. Vul je
token dus in vanuit de app op je beginscherm, niet in Safari.

**Offline:** de service worker (`sw.js`) bewaart alle bestanden van de app. Zonder
internet opent de app gewoon en kun je alles doen; de sync volgt later.

**Updates:** met internet haalt de app altijd eerst de nieuwste bestanden op.
Na een push zie je de nieuwe versie dus de eerstvolgende keer dat je de app
opent (soms pas de keer daarna).

**Badge:** het getal op het app-icoon is het aantal items dat vandaag moet of te
laat is. Op iOS werkt dat pas als de app meldingen mag sturen.

## Melding om 7:00

Elke ochtend stuurt een GitHub Action in `todo-data` een melding als er iets
te doen of te laat is, bijvoorbeeld *"3 dingen voor vandaag: Te laat: Badkamer
poetsen. Vandaag: Planten water geven, Bedden verschonen."*

Instellen staat stap voor stap in de README van `todo-data`. Daarna zet je in
de app (wolkje → **Meldingen aanzetten**) de melding aan op elk apparaat waarop
je hem wilt krijgen. Met **Testmelding** kun je meteen kijken of het werkt.

Hoe het samenwerkt:
1. `js/notifications.js` vraagt toestemming, maakt een push-abonnement en zet
   dat in `todo-data/push/subscriptions.json`.
2. De Action in `todo-data` rekent met `js/schedule.js` uit deze repo uit wat er
   vandaag moet, en stuurt een melding naar elk abonnement.
3. `sw.js` ontvangt de melding, laat hem zien en zet het getal op het app-icoon.
   Tik je erop, dan opent de app.

## Synchroniseren tussen iPhone en iPad

Je data staat in `data.json` in de privé-repo `todo-data`. Elk apparaat heeft
een eigen kopie en houdt die bij via de GitHub API. Er is geen server nodig.

**Instellen (één keer per apparaat):** tik op het wolkje rechtsboven en plak
een *fine-grained personal access token*. In de app staat stap voor stap hoe je
die maakt: alleen toegang tot `todo-data`, met **Contents: Read and write**.
`data.json` wordt bij de eerste synchronisatie vanzelf aangemaakt.

**Wanneer:** bij het openen van de app, als je terugkomt in de app, twee
seconden na elke wijziging en als je weer internet hebt. Zonder internet werkt
alles gewoon door; de wijzigingen gaan mee bij de volgende synchronisatie.

**Samenvoegen** (`js/merge.js`): records worden herkend aan hun `id`. Is iets op
beide apparaten gewijzigd, dan wint de nieuwste wijziging. Verwijderingen staan
met tijdstip in `deleted`, zodat ze ook op het andere apparaat doorkomen.
Schrijven gebeurt met de versie (`sha`) die we gelezen hebben. Heeft het andere
apparaat intussen geschreven, dan weigert GitHub, en haalt de app eerst de
nieuwe versie op. Elke synchronisatie met wijzigingen is een commit in
`todo-data`, dus je hebt ook meteen een volledige versiegeschiedenis.

Het wolkje laat de status zien: groen is bijgewerkt, rood is een fout (tik
erop voor uitleg), grijs is nog niet ingesteld.

## Lokaal uitproberen

De app gebruikt JavaScript-modules, en die werken niet als je `index.html`
gewoon dubbelklikt. Start daarom een kleine webserver in deze map:

```bash
python3 -m http.server 8000
```

Open daarna <http://localhost:8000> in je browser. Tip: in Safari of Chrome kun
je via de ontwikkelaarstools een iPhone-formaat kiezen.

## Tests draaien

De rekenlogica (wanneer moet iets weer gebeuren?) heeft automatische tests.
Je hebt Node.js 18 of nieuwer nodig; installeren van pakketten is niet nodig.

```bash
node --test
```

## Hoe zit de code in elkaar?

Gewone HTML, CSS en JavaScript, zonder framework en zonder build-stap. Wat in
de bestanden staat, is precies wat de browser draait.

```
index.html               De enige HTML-pagina; laadt css/style.css en js/app.js
manifest.webmanifest     Naam, kleuren en iconen voor "Zet op beginscherm"
sw.js                    Service worker: app werkt offline, toont meldingen
css/style.css            Alle opmaak. Kleuren staan als variabelen bovenaan.
fonts/                   Lettertype voor titels (Bricolage Grotesque, OFL-licentie)
icons/                   App-iconen (icon.svg is het origineel)
js/
  app.js                 Startpunt: kiest het scherm op basis van het adres (#/...)
  store.js               Alle data: lezen, wijzigen, opslaan
  schedule.js            Rekenlogica: volgende datum, te laat, schema als tekst
  dates.js               Hulpfuncties voor datums en Nederlandse datumteksten
  github.js              Koppeling met GitHub: token, bestanden lezen/schrijven, Action starten
  sync.js                Synchroniseren met data.json op GitHub
  notifications.js       Melding om 7:00 aan- en uitzetten, testmelding
  badge.js               Getal op het app-icoon
  merge.js               Twee versies van de data samenvoegen
  html.js                Klein hulpmiddel om veilig HTML te schrijven
  theme.js               Licht/donker wisselen en onthouden
  icons.js               De iconen (SVG)
  ui.js                  Bouwstenen die op meerdere schermen terugkomen
  views/
    overview.js          Hoofdscherm: te laat / vandaag / binnenkort
    item-detail.js       Item met geschiedenis
    item-form.js         Item aanmaken of bewerken
    completion-sheet.js  Paneel om af te vinken of een afvinking te bewerken
    categories.js        Categorieën beheren
    settings.js          Instellingen: GitHub, synchroniseren, melding
tests/
  schedule.test.js       Tests voor dates.js en schedule.js
  merge.test.js          Tests voor het samenvoegen
```

### Hoe een scherm werkt

Elk scherm in `js/views/` is een functie die:

1. de data ophaalt via `store.js`,
2. de HTML maakt met `` html`...` `` (alles wat je met `${...}` invoegt wordt
   automatisch veilig gemaakt), en
3. daarna de knoppen koppelt met `addEventListener`.

Wijzigt er data (via een functie uit `store.js`), dan tekent `app.js` het
huidige scherm automatisch opnieuw.

### De data

Alles staat in één JSON-object, op het apparaat bewaard in `localStorage` en
op GitHub in `todo-data/data.json`:

```json
{
  "version": 1,
  "categories": [
    { "id": "…", "name": "Huishouden", "color": "#4a90d9", "updatedAt": "…" }
  ],
  "items": [
    {
      "id": "…",
      "title": "Badkamer poetsen",
      "categoryId": "…",
      "schedule": { "type": "monthlyWeekday", "every": 1, "nth": -1, "weekday": 6 },
      "startDate": "2026-12-16",
      "createdAt": "…",
      "updatedAt": "…"
    }
  ],
  "completions": [
    { "id": "…", "itemId": "…", "date": "2027-01-02", "note": "Ook de kitranden", "createdAt": "…", "updatedAt": "…" }
  ],
  "deleted": { "<id van iets dat je verwijderd hebt>": "2027-01-03T09:12:00.000Z" }
}
```

Alle mogelijke schema's staan uitgelegd bovenaan `js/schedule.js`.

### Afvinken en "te laat"

Bij het afvinken vul je de dag in waarop je het **echt** deed. Voor welke
geplande datum dat telde en hoeveel dagen te laat het was, wordt niet opgeslagen
maar elke keer opnieuw uitgerekend (`analyzeItem` in `schedule.js`). Daardoor
klopt alles ook als je later een datum in de geschiedenis aanpast.

- **Na de laatste keer**: de volgende keer = echte datum + interval.
- **Vast schema**: het schema schuift niet op als je te laat bent. Gemiste keren
  stapelen niet op: één afvinking maakt alles bij. Vink je iets een paar dagen
  te vroeg af, dan telt het voor de eerstvolgende geplande datum.

## Veelvoorkomende aanpassingen

- **Kleuren**: de variabelen bovenaan `css/style.css` (een set voor licht, een voor donker).
- **Lettertype van de titels**: `--font-display` en `@font-face` in `css/style.css`, bestand in `fonts/`.
- **Nieuw bestand toegevoegd?** Zet het ook in `APP_FILES` in `sw.js`, zodat het offline beschikbaar is.
- **Standaardkleuren voor nieuwe categorieën**: `PALETTE` in `js/views/categories.js`.
- **Teksten als "over 2 weken"**: `formatDuration` en `formatRelative` in `js/dates.js`.
- **Een nieuw soort schema**: `occurrenceOnOrAfter`, `occurrenceOnOrBefore` en
  `describeSchedule` in `js/schedule.js`, plus de velden in `js/views/item-form.js`.
  Voeg ook een test toe in `tests/schedule.test.js`.
