# On Poynt — gjennomgang 28.11.2026

Hele medlemsområdet ble gått gjennom i nettleseren (desktop 1440 px og mobil
390 px), og alle verktøyene ble kjørt ende til ende som et medlem (bedriften
«Bygga AS» i dev-databasen). Dette dokumentet er status: hva som ble funnet,
hva som er rettet, og hva som gjenstår — prioritert.

Slik gjentar du gjennomgangen: `apps/web/scripts/on-poynt-shots.ts`
(skjermbilder av sider) og `on-poynt-flow.ts` (klikk-flyter). Begge logger inn
selv via magic link fra dev-loggen.

## Hovedbildet

Alt virker: de seks AI-verktøyene, fellesskapet, læring, bedriftsprofilen,
tilbakemeldinger og dashbordet fullførte uten blokkerende feil. Det som dro
ned, var **sprik i uttrykket** (tre ulike sidetopper, harde svarte rammer
blant myke kort, to verktøy for samme type oppgave som så ut som de kom fra
hver sin app) og **en håndfull reelle feil** som bare viste seg ved faktisk
bruk — flere av dem alvorlige nok til at et medlem ville mistet tillit.

## Rettet

### Helhet og design
- **Én sidetopp.** Alle sider bruker `<PageHeader>` (verktøy med forklaring:
  `<ToolIntro>`). Før fantes tre varianter, og verktøy-introene brukte
  markedssidenes 55 px-tittel inne i appen.
- **Myke rammer overalt.** 30 filer brukte `border` uten farge, som ble hard og
  mørk. Løst ett sted (`on-poynt-scope` i `globals.css`).
- **Menyen:** aktivt punkt har nå en flate (sidebar-fargene var definert, men
  aldri koblet til Tailwind). Åpen/lukket huskes mellom sidelastinger.
- **Rolige plassholdere.** Lasteskjelettene var rosa (aksentfargen) og så ut
  som feil — nå grå.
- **Bokmål.** «Podcast til innhald», hele oppgraderingsskjermen for AI-nivået
  («tilgjengeleg», «verktøya», «marknadskanalar») og «Generering feila».
- **Samme oppsett på «Si nei med stil» og «Svar på henvendelser»** (skjema i
  kort). Innloggingssiden har fått luft på mobil og sier «On Poynt».
- Sidetitler i topplinja for Fellesskap, Tilbakemelding, Modell-lab, guider og
  kurs (sto «On Poynt»). «Abonnement» heter det samme i meny og på siden.
  Fargerollene i strategien står på norsk.

### Mindre overveldende
- **Dashbordet går i «rytme-modus»** når oppsettet er gjort: den guidede reisen
  forsvinner, og siden blir kortere.
- **«Dine oppgaver» viser fem**, resten bak «Vis flere» — en markedsplan la 15
  lange oppgaver rett på forsiden.
- **Feature-bryterne dekker nå alt.** De fantes fra før (Innstillinger →
  On Poynt-funksjoner), men en avskrudd funksjon lå igjen i søket, i reisen, i
  hero-knappene og i kortene på dashbordet. Nå er den borte alle steder.
  «Svar på henvendelser» manglet i verktøykassa på dashbordet.

### Feil i verktøyene
| Feil | Konsekvens |
|---|---|
| Kalenderabonnementet i Årshjul brukte «første bedrift», ikke den valgte | Bygga AS fikk Poynt AS sin kalender. Lenka pekte dessuten på `localhost` der `NEXT_PUBLIC_APP_URL` ikke er satt |
| AI-tekster brukte feil årstall («i 2024», «oppgradering i 2025?») | Modellen fikk aldri vite datoen. Nå legges dagens dato på alle system-prompter (`withToday`) |
| «Si nei med stil» viste AI-ens analyse som «Kort»-svaret, med to faner som het det samme | «Kopier tekst» kopierte analysen, eller ingenting. Ny parser med tester |
| Søket (Ctrl+K) visket ut det første du skrev etter en sidelasting | Føltes ødelagt |
| Mobilmenyen var gjennomsiktig | Uleselig på telefon |
| «Lagrede innlegg»-dialogen var 1700 px bred | Kopier/slett-knappene lå utenfor skjermen |
| Markedsplan-skjemaet fløt ut sideveis med lang målgruppetekst | 3300 px bredt på mobil |
| Ny markedsplan lot gamle fase-oppgaver ligge og merket nye faser som «Lagt i oppgavene» | Oppgaver fra en forkastet plan på dashbordet |
| Planen viste 5 «kom i gang»-punkter, dashbordet fikk 6 | Tallene stemte ikke |
| Podkast-blogginnlegget viste rå `##` og `**` | Nå formatert |
| Spotify-lenke ga «kunne ikke hente URL-en» | Forklarer nå hva som skal limes inn |
| Farger i merkevare-boka kunne ikke fjernes på mobil | Knappen lå utenfor skjermen |
| Redigering av chat-melding kunne havne skjult bak toppen | Feltet får fokus og rulles fram |

Småting: bekreftelse når en tilbakemelding sendes/lagres, ny oppgave hopper
ikke lenger i lista ved omlasting, initialer «RB» i medlemslista, RSS-datoer
på norsk, ærlige tidsanslag (markedsplanen tar ca. 2 min, ikke 1).

### Runde 2 (29.11.2026) — beslutningene og «verdt å ta snart»
- **Årshjulet ruller 12 måneder fram, over årsskiftet.** Året ligger nå på hver
  måned i planen (`months[].year`; JSON, ingen migrasjon). Eldre planer uten år
  per måned bruker `plan.year` som før (`planMonthYear`). Kalenderen, hjulet
  (sentrum viser «2026–27») og .ics-feeden følger året per måned.
- **Lange genereringer lagres på serveren.** `streamAndSave`
  (`lib/on-poynt/actions/stream-and-save.ts`) strømmer til nettleseren og lagrer
  det ferdige resultatet selv, holdt i live med `after()`. Gjelder
  Kanalveileder, Markedsplan, Årshjul og Svar på henvendelser. Markedsplanens
  oppgaver lages også på serveren. Testet: siden ble lastet på nytt 25 s ut i en
  Årshjul-generering, og årshjulet ble likevel lagret.
- **Prompt-maler som aldri er redigert i admin, følger koden.** Alle malene ble
  seedet i juni og lå med den gamle teksten, så rettelser i koden (bl.a.
  «Si nei»-analysen og podkast-malen på nynorsk) ble aldri tatt i bruk. Nå
  oppdateres en uredigert mal av seg selv (`isUneditedSeed` i
  `prompt-template.ts`); «Hent standard» i admin gjør malen uredigert igjen.
- **Kanalveileder:** «Ta quizen på nytt» åpner quizen, alle fem svarene er
  utfylt, og «Avbryt»/«Tilbake til anbefalingen» går tilbake uten omlasting.
- **Avbryt** på «Lag ny plan» og «Lag nytt årshjul» — den gamle planen står til
  en ny faktisk lages.
- **Årshjul på mobil:** en liste over dagene med innhold i stedet for
  rutenettet, og hjulet er skalert ned så sirklene ikke overlapper.
- **Kortere skjemaer:** alternativkortene (`OptionCard`) er ~56 px høye, ikke
  120 px; kanalene står i to kolonner også på mobil.
- **Kanaler henger sammen:** Årshjulet forhåndsvelger kanalene Kanalveilederen
  anbefalte (sterk/god match), og «nytt innlegg» på en dag foreslår kanalene
  planen bruker (ikke alltid LinkedIn).
- **Angre på sletting** av oppgaver, lagrede innlegg (lista og kalenderen) og
  podkast-episoder (`useUndoableDelete`): skjules straks, slettes når
  «Angre»-toasten går ut, sendes uansett når siden forlates.
- **AI-kvalitet i årshjulet:** strengere prompt (bare valgte kanaler, ingen
  metakommentarer, bokmål uten engelske ord), og flere forslag i samme uke
  spres over uka (`weekSlots`) i stedet for å havne på samme dag.
- **Fellesskap på mobil:** én vei tilbake (ingen dobbel «Lukk»), synlig
  «…»-knapp på meldinger på berøringsskjerm, «Ny melding»/«Ny kanal» med tekst.
- **Omvisningene** har appens skrift, farger og knapper (`tour.css`).

### Nytt
**Sosiale medier (Instagram)** — se [SOSIALE-MEDIER.md](SOSIALE-MEDIER.md).
Bygget og prøvd mot demo-data; venter på Meta-app før den kan brukes.

## Gjenstår — prioritert

### 1–2. Beslutningene og «verdt å ta snart»
Tatt i runde 2 (se over).

### 3. Kan vente
- **Min bedrift har tre lagremodeller** på én side (autolagring, to knapper,
  «Lagre endringer»).
- **Læring:** de fleste kortene mangler bilde, kurskortet viser ikke framdrift,
  og «Neste leksjon» markerer ikke leksjonen som fullført.
- **Lagrede resultater** i «Si nei» og «Svar på henvendelser» vises uten
  inndata, dato eller historikk.
- **Ruta `/verktoy/podcast-til-innhald`** er fortsatt nynorsk (krever redirect).
- **Feature-bryterne skjuler, de sperrer ikke:** API-et bak en avskrudd
  funksjon svarer fortsatt. Greit som opprydding, ikke som tilgangskontroll.
- **Ingen mørk modus** — den ubrukte bryteren er fjernet.
- **Lastetilstand ved navigasjon:** sidene venter på serveren uten
  tilbakemelding. En `loading.tsx` ble prøvd, men ga en ny Next-advarsel i
  layouten og ble tatt ut igjen.
- **Utviklerstøy:** Next melder av og til «`Date.now()` while prerendering»
  fra innloggingssjekken i layouten. Var der fra før, påvirker ikke brukerne.

## Testdata som ligger igjen i dev-databasen (Bygga AS)

Ny kanalanbefaling, markedsplan med oppgaver, årshjul for nov–des med tre
lagrede innlegg, fire «QA»-meldinger i fellesskapet, én tilbakemelding, noen
lagrede avslag/svar og én fullført kursleksjon. Runde 2 la til et nytt årshjul for nov. 2026 – okt. 2027 (bare Facebook). Ingenting eksisterende ble
slettet. Globalen «On Poynt-funksjoner» er nå lagret i dev (alt på, også
«Sosiale medier»).
