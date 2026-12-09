# Sosiale medier i On Poynt

Medlemmene kobler til sosiale kontoer, og vi henter **deres egne innlegg** med
tall (likerklikk, kommentarer, rekkevidde). Det brukes til to ting:

1. **Siden «Sosiale medier»** (`/on-poynt/sosiale-medier`) viser innleggene og
   hva som traff best.
2. **AI-verktøyene** får de fem innleggene med mest engasjement som en del av
   «felles hjerne» (`profile-context.ts`), så de lærer stemmen og ser hva
   følgerne responderer på.

Bygget 28.11.2026. **Instagram er første og eneste plattform** — resten av
dokumentet forklarer hvorfor, og hva som må til for de neste.

## Status akkurat nå

| Del | Status |
|---|---|
| Kode (tilkobling, synk, visning, AI-kontekst) | Ferdig, testet mot demo-data |
| Databasetabeller | Migrert på `dev`. **Må kjøres på prod** før funksjonen skrus på der |
| Meta-app (`INSTAGRAM_APP_ID` / `INSTAGRAM_APP_SECRET`) | **Ikke opprettet** — se «Oppsett hos Meta» |
| Ekte tilkobling mot Instagram | **Ikke testet** (krever appen over) |
| Feature-flagget «Sosiale medier» | Av som standard |

Koden mot Instagram er skrevet etter Metas dokumentasjon, men har aldri snakket
med Instagram på ekte. Regn med småjusteringer første gang — se «Usikkert»
nederst.

## Hvordan det henger sammen

```
Medlem trykker «Koble til Instagram»
  → GET /on-poynt/api/social/instagram/connect      (state-cookie, redirect)
  → instagram.com/oauth/authorize                   (medlemmet godkjenner)
  → GET /on-poynt/api/social/instagram/callback     (kode → token 60 dager)
       lagrer on_poynt.social_account (token kryptert)
       henter innleggene første gang → on_poynt.social_post
  → /on-poynt/sosiale-medier?koblet=instagram
```

- **Kode:** `packages/on-poynt-api/lib/social/` (`instagram.ts` = HTTP-kallene,
  `sync.ts` = lagring, `post-stats.ts` = regning, `token-crypto.ts` =
  kryptering). tRPC-ruter i `routers/social.ts`. OAuth-rutene ligger i
  `apps/web/app/(on-poynt)/on-poynt/api/social/instagram/`.
- **Tabeller:** `on_poynt.social_account` og `on_poynt.social_post`
  (`packages/on-poynt-db/schema/social.ts`). Koblingen eies av **bedriften**
  (workspace), ikke personen.
- **Token:** lagres kryptert (AES-256-GCM). Nøkkelen utledes fra
  `SOCIAL_TOKEN_SECRET`, ellers `BETTER_AUTH_SECRET`. Dev og prod har ulike
  hemmeligheter, så en rad kopiert fra prod til dev virker ikke der — med
  vilje. Tokenet sendes aldri til nettleseren.
- **Synk:** de 100 nyeste innleggene, innsikt for de 30 nyeste. Skjer ved
  tilkobling og når medlemmet trykker «Oppdater» (maks én gang i minuttet).
  **Ingen cron** — databasen skal få sove (se CLAUDE.md). Tokenet lever i 60
  dager og fornyes ved synk når under 50 dager gjenstår. Er et medlem borte i
  mer enn 60 dager, må de koble til på nytt.
- **Bilder:** vi lagrer bare lenken til bildet hos Instagram, ikke selve fila.
  Lenkene utløper; de fornyes ved neste synk, og kortet viser en plassholder
  imens.
- **Sletting:** «Koble fra» sletter konto, token og innlegg. Det samme skjer
  når eieren fjerner appen i Instagram (`…/deauthorize`) eller ber Meta om
  sletting (`…/data-deletion`) — begge er signerte kall fra Meta.

## Oppsett hos Meta (må gjøres av Robin)

Uten godkjenning virker tilkoblingen bare for kontoer du selv legger til som
testere. Det holder til å prøve funksjonen med Susanne og noen pilotmedlemmer.

1. Opprett en app på [developers.facebook.com](https://developers.facebook.com/apps):
   bruksområde «Annet», type **Business**, eid av bedriftens Business-portefølje.
2. Legg til produktet **Instagram** → «API setup with Instagram login». Noter
   **Instagram app ID** og **app secret**.
3. Under «Business login settings», legg inn:
   - Redirect: `https://poynt.no/on-poynt/api/social/instagram/callback`
     (og `http://localhost:3000/…` for lokal testing)
   - Deauthorize callback: `https://poynt.no/on-poynt/api/social/instagram/deauthorize`
   - Data deletion request: `https://poynt.no/on-poynt/api/social/instagram/data-deletion`
4. Sett miljøvariablene i Vercel (og `.env.local`): `INSTAGRAM_APP_ID`,
   `INSTAGRAM_APP_SECRET`. Valgfritt: `SOCIAL_TOKEN_SECRET` (egen nøkkel for
   token-krypteringen).
5. Legg til testere: appens roller → **Instagram Testers**. Testeren godtar
   invitasjonen på instagram.com under Innstillinger → Apper og nettsteder →
   Tester-invitasjoner.
6. Skru på «Sosiale medier» i admin (Innstillinger → On Poynt-funksjoner) og
   prøv å koble til.

**For at alle medlemmer skal kunne koble til** må appen godkjennes:

7. Fullfør **Business Verification** for porteføljen (firmadokumenter).
8. Send inn **App Review** for `instagram_business_basic` og
   `instagram_business_manage_insights`: beskrivelse per tillatelse,
   skjermopptak av hele flyten, og en testbruker reviewer kan logge inn med
   (medlemsområdet er lukket). Meta krever minst ett vellykket API-kall per
   tillatelse de siste 30 dagene før innsending.
9. Sett appen til **Live** når den er godkjent.

Regn med 3–5 uker fra start til godkjent. Personvernerklæringen må nevne at vi
henter innlegg og innsikt fra Instagram, hva det brukes til, og at det slettes
ved frakobling.

## Krav til medlemmets konto

Meta gir bare tilgang til **bedrifts- og creator-kontoer**. Personlige kontoer
har ingen offisiell vei (Basic Display API ble lagt ned 4.12.2024). Å bytte er
gratis og gjøres i Instagram-appen. Ingen Facebook-side trengs med denne
innloggingen.

## Andre plattformer — hva som er mulig

| Plattform | Offisiell vei | Vurdering |
|---|---|---|
| **Facebook-sider** | `pages_read_engagement` + `pages_read_user_content`, samme godkjenning som Instagram | Krever en **egen** Meta-app (en app bruker enten Instagram Login eller Facebook Login) |
| **LinkedIn firmaside** | Community Management API (`r_organization_social`), søknad + skjermopptak | Mulig, men tungvint |
| **LinkedIn personlig profil** | `r_member_social` er **stengt** for nye søkere | Ikke mulig på offisielt vis |
| **TikTok** | Display API (`video.list`), egen review | Mulig |

**Snarveien «alle andre» bruker** er en mellommann som allerede har
godkjenningene, f.eks. Zernio (tidl. Late) eller bundle.social: medlemmet
kobler til via deres ferdige flyt, og vi henter innlegg og tall fra ett API.
Pris ved 50–200 kontoer: ca. 100–420 USD/mnd. Ulemper: en databehandler til
(databehandleravtale), og vi blir avhengige av dem.

**Anbefaling:** Instagram direkte (gratis, varig, bygget). Kommer behovet for
Facebook/LinkedIn/TikTok, velg en mellommann framfor tre nye godkjenningsløp.
Tabellene har allerede `provider`-kolonne, så en ny kilde er en ny
`sync`-funksjon — ikke et nytt datalag.

**Ikke gjør:** skraping fra brukernavn (Apify o.l.). Billig, men bryter Metas
vilkår, gir ikke rekkevidde, og persondata fra skraping faller rett inn under
GDPR.

## Usikkert — sjekk ved første ekte test

- **`caption` og `media_product_type`**: Metas referanse merker dem
  «Facebook Login only», men de skal etter alt å dømme også komme med
  Instagram Login. Kommer ikke `caption`, mangler teksten på kortene og i
  AI-konteksten — da må vi vurdere Facebook Login i stedet.
- **Svarformatet på kodebyttet**: koden tåler både flat form og
  `{ data: [...] }`.
- **`user_id` i avkoblingskallene**: vi antar at den er den samme
  app-scopede id-en vi lagrer som `provider_account_id`.
- **Graph-versjon**: `v27.0` (kan overstyres med `INSTAGRAM_GRAPH_VERSION`).

## Tester

`apps/web/lib/social/social.test.ts` dekker regningen (engasjement,
oppsummering, AI-kontekst), felt-mappingen, signaturkontrollen og
token-krypteringen. Selve nettverkskallene er ikke testet.
