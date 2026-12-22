# energie-data

Haalt automatisch de tarieffiches van Energie.be (particulier, Vlaanderen) op, telkens de 10e van de maand, en elke maandag de Belgische beursprijzen. Het energiedashboard leest ze in met de knop **Nu bijwerken**. Hier staan geen persoonlijke gegevens.

## Eenmalig instellen

1. Maak een gratis account op github.com en meld je aan.
2. Klik rechtsboven op **+** en dan **New repository**. Naam: `energie-data`. Kies **Public** en klik **Create repository**.
3. Klik op **uploading an existing file**. Pak de zip uit en sleep alles uit de map `energie-data` in het venster: de mappen `.github` en `script`, en `README.md`. Klik **Commit changes**.
4. Controleer dat de map `.github` erbij staat. Ontbreekt ze, klik dan **Add file > Create new file**, typ als naam `.github/workflows/ophalen.yml` en plak de inhoud van dat bestand.
5. Ga naar **Actions**, kies **Energiegegevens ophalen** en klik **Run workflow**. Na ongeveer een minuut hoort er een groen vinkje te staan en verschijnt de map `data`.

## In het dashboard

1. Koppel de connector **github** in je Claude-account, bij de connectoren.
2. Open het tabblad **Gegevens**, vul `jouwgebruikersnaam/energie-data` in en klik **Nu bijwerken**. Geef toestemming als Claude erom vraagt.

## Goed om te weten

- Mislukt het ophalen op de 10e, start de taak dan zelf opnieuw via **Actions > Run workflow**. Die haalt meteen alles op.
- Een fiche die onvolledig of ongeloofwaardig is, wordt niet bewaard. De vorige blijft dan staan. Bij een nieuw probleem kleurt de taak rood en stuurt GitHub je een mail. Details staan in **Actions** en onderaan `data/tarieven.json`.
- Beursprijzen komen van ENTSO-E via github.com/kennethgev/belpex-prijzen, temperaturen van het KMI via dezelfde verzameling.
- `script/lezer.js` en `script/model.js` zijn dezelfde bestanden als in het dashboard.
