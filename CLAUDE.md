# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

E-Learning platform with digital product sales built as a **Bun monorepo** using:
- **Next.js 16** with App Router and React 19
- **Payload CMS 3.70** with PostgreSQL
- **Stripe** for payments (synced with Payload)
- **Zustand** for client-side cart state
- **Turborepo** for build orchestration

## Commands

```bash
# Development
bun run dev              # Start all services (Turborepo)

# Build & Clean
bun run build            # Production build
bun run clean            # Clean build artifacts
bun run nuke             # Full reset (rm node_modules, reinstall)

# Code Quality
bun run check            # Biome lint + format (with fixes)
bun run check:ci         # CI-friendly Biome check (no fixes)
bun run lint             # Biome lint (whole repo, single pass)
bun run typecheck        # TypeScript validation
bun run format           # Format with Biome

# Block previews (run from repo root)
bun run block-previews  # Bygg Storybook + skyt skjermbilder til blokkvelgeren i Payload

# Payload CMS (run from apps/web)
bun run generate:types   # Regenerate Payload TypeScript types
bun run payload          # Payload CLI

# Database migrations (run from repo root) — see docs/MIGRATIONS.md
bun run payload:status         # Show applied Payload migrations
bun run payload:migrate:create # Generate a Payload migration from schema changes
bun run payload:migrate        # Apply pending Payload migrations
bun run on-poynt:generate      # Generate a Drizzle (on_poynt schema) migration
bun run on-poynt:migrate       # Apply Drizzle (on_poynt schema) migrations
```

**Migrations**: Payload (`public` schema) and Better-Auth/Drizzle (`on_poynt` schema) are
isolated into separate Postgres schemas, so each migration tool only sees its own objects.
Payload runs with `push: false` — schema changes go through committed migration files
(`payload:migrate:create` → review the generated `up()` → `payload:migrate`). Migrations remain
the source of truth for both sides; only use `drizzle-kit push` for throwaway local experiments.
Full workflow and rationale in `docs/MIGRATIONS.md`.

**Ytelsesmåling**: Lighthouse mot produksjon kjøres av `.github/workflows/lighthouse.yml` (manuelt + ukentlig, median av 3, ikke i PR-CI) — se `docs/PERFORMANCE.md`.

## Architecture

### Monorepo Structure

```
apps/web/                 # Main Next.js + Payload app
packages/
  cart/                   # Zustand cart store (localStorage persistence)
  email/                  # Resend email integration
  stripe/                 # Stripe SDK wrapper
  types/                  # Shared TypeScript types
  ui/                     # Radix UI components + Tailwind
tooling/
  tailwind/               # Tailwind config
  typescript/             # TypeScript presets
docs/                     # Project documentation (DESIGN, STRIPE, DRIZZLE, TESTING)
```

Linting and formatting are handled entirely by **Biome** (`biome.json` at root) — there is no ESLint in this repo.

### Dual Data Systems

- **Payload CMS + PostgreSQL**: Content management, admin panel, product sales
  - Collections: Users (admin only), Products, Orders, Pages, Media, BlogPosts
  - Users collection is for admin/partner only — no customer data here
- **Better Auth + Drizzle**: Customer auth, membership, AI tools
  - Lives in its own `on_poynt` **Postgres schema** (`pgSchema("on_poynt")` in `packages/on-poynt-db/schema/_schema.ts`), physically isolated from Payload's `public` schema
  - Tables: on_poynt.user, on_poynt.subscription, on_poynt.session, on_poynt.workspace, etc.
  - Auth: Google OAuth + magic link (no email+password)
  - Drizzle config: `packages/on-poynt-db/drizzle.config.ts` with `schemaFilter: ["on_poynt"]` — drizzle-kit can't see Payload's `public` objects, so cross-schema collisions are impossible
  - Migrations: `drizzle-kit generate` → `bun run db:migrate` from packages/on-poynt-db (prefer over `push`; the generated `0000_*.sql` needs `CREATE SCHEMA IF NOT EXISTS "on_poynt";` prepended — see `docs/MIGRATIONS.md`)

### Key Patterns

**Block-based pages**: `apps/web/blocks/` contains reusable page builder blocks (Hero, Content, Media, Features, etc.). New blocks must be registered in `payload.config.ts`.

**Block previews**: blokkvelgeren («Legg til blokk») viser et Storybook-skjermbilde per blokk. Mappingen blokk-slug → story ligger i `apps/web/blocks/block-previews.ts`; bildene genereres av `bun run block-previews` og committes til `apps/web/public/block-previews/`. Ny blokk med story → legg til i mappingen og kjør kommandoen.

**Media-admin**: Medielista har en egen rutenett-visning (`admin/components/media/media-grid.tsx`, montert som `beforeListTable`) som skjuler Payloads tabell med css i stedet for å erstatte listevisningen — da beholdes søk, filtre, mapper, paginering og masse-sletting. Alt-tekst fylles automatisk av en vision-modell ved opplasting (`lib/ai/alt-text.ts`). «Brukt på»-panelet (`lib/media-usage.ts`) utleder hvor et bilde står ved å følge fremmednøklene til `media(id)` opp til dokumentet, så nye blokker dekkes automatisk. Duplikatsøket (`lib/media-hash.ts` + `lib/media-duplicates.ts`) bruker sha256 + dHash beregnet ved opplasting; eksisterende bilder må få avtrykk via `scripts/backfill-media-hashes.ts`.

**Media-opplasting**: Vercel Blob med `clientUploads: true` (fila går nettleser → Blob, utenom Vercels 4,5 MB-grense). Maksstørrelse i `apps/web/lib/media-limits.ts`. Originalen lagres urørt; `imageSizes.large` (webp, maks 2400 px) er leveringskilden `<PayloadImage>` foretrekker. Nye imageSizes krever Payload-migrasjon + `scripts/regenerate-media-sizes.ts` for eksisterende bilder. Fokuspunktet (Media → dra prikken) styrer utsnittet i alle rammer via `object-position`; avkrysningen «Vis hele bildet» (`showWhole`) er for grafikk/logo/tekstbilder og bytter `object-cover` → `object-contain` i `<PayloadImage>`.

**MCP-server for Claude**: `POST /api/mcp/<MCP_SECRET>` lar Claude (claude.ai-connector, Claude Code) lage sider, kundehistorier og blogginnlegg som **utkast** via Payloads lokale API. Blokk-skjemaene genereres fra `blocks/` automatisk; richText sendes som markdown. Kode i `apps/web/lib/mcp/`, oppsett i `docs/MCP.md`.

**Lenker i rik tekst**: Lexical-lenker har typene nettadresse, side på nettstedet, forsiden, e-post og telefon (`apps/web/lib/lexical/link-feature.ts`, bruk `withPoyntLinks(defaultFeatures)` i alle `lexicalEditor({ features })`). Frontend rendrer alltid via `@/components/rich-text` (eller sprer inn `linkConverters`): eksterne lenker får ny fane + ikon, e-post/telefon får popover med «send/ring» og «kopier». Lenkelogikken ligger i `lib/lexical/link-fields.ts` (testet).

**Markdown for AI-agenter / llms.txt**: Alle offentlige sider kan hentes som markdown via `/<sti>.md` (forsiden `/index.md`), `?format=md` eller `Accept: text/markdown`. `proxy.ts` rewriter til `app/api/md/[[...path]]`; konverteringen (`lib/markdown/`) er skjemadrevet fra blokk-definisjonene, så nye blokker får markdown automatisk. `/llms.txt` og `/llms-full.txt` bygges fra samme data. Organisasjons-JSON-LD henter bedriftsfakta fra «Bedrift»-fanen i Nettsted-innstillinger (`lib/structured-data.ts`). Grunnleggeren derfra er én Person-node (`FOUNDER_ID`) som gjenbrukes som forfatter på blogg/kundehistorier (synlig via `<AuthorByline>`), hovedperson på `/om` (ProfilePage) og forfatter av boka. Produktet som «Bokøkonomi → Boka i nettbutikken» peker på blir `Product` + `Book` med ISBN/utgivelsesdato derfra. JSON-LD skal alltid speile noe som står synlig på siden.

**Spamvern på skjemaer**: Google reCAPTCHA v3 på alle offentlige skjemaer. Badgen er skjult (`app/globals.css`) — derfor MÅ `<RecaptchaNotice>` stå synlig ved hvert skjema som henter et token, ellers brytes Googles vilkår. Klient: `useRecaptcha(action)` + `recaptchaHeader(token)` (`components/recaptcha.tsx`), server: `guardRecaptcha(request, action)` (`lib/recaptcha.ts`) rett etter rate-limit. Tokenet går som header `x-recaptcha-token`. Uten `RECAPTCHA_SECRET_KEY` slipper alt gjennom. Nytt skjema → nytt `action`-navn begge steder (kun bokstaver/tall/understrek). **reCAPTCHA alene er ikke nok** — spam kom gjennom med gyldig token 20.09.2026, så `lib/spam-heuristics.ts` legger på honningkrukke (`HONEYPOT_FIELD`) + `looksLikeGibberish()` på navnefeltet; begge logger med prefiks `[spam]`. Se `docs/RECAPTCHA.md`.

**E-post bare fra prod**: Utsending er lukket som standard (`packages/email/delivery.ts`, testet i `apps/web/lib/email-delivery.test.ts`). Ekte mottakere nås bare når `VERCEL_ENV=production` eller `EMAIL_DELIVERY=live`. Ellers går alt til `EMAIL_DEV_REDIRECT` (emnet merkes `[DEV → opprinnelig mottaker]`), eller stoppes og logges med prefiks `[e-post]` hvis den ikke er satt. Nyhetsbrev-broadcasts og nyhetsbrev-påmelding til Resend er sperret utenfor prod. Ny utsending MÅ gå via `sendEmail()` i `@poynt/email` (eller `applyEmailDelivery()`), aldri `getResend().emails.send` direkte.

**Nyhetsbrev (Resend Broadcasts)**: Skrives i «Nyhetsbrev»-collectionen og sendes fra send-panelet via `/api/newsletter-broadcast`. Kontakter i Resend er **globale** og ligger ikke i noe segment av seg selv, mens en broadcast må sendes til et segment — derfor legger `syncNewsletterSegment()` (`packages/email/index.ts`) alle kontaktene i målsegmentet («General») før hver utsending, og nye påmeldinger legges inn fortløpende. Uten det svarer Resend «The audience you are sending has no contacts» (skjedde 22.11.2026). Finnes det flere segmenter i Resend enn «General» og test-segmentet, dukker de opp som valg («Send til») i bekreftelsen — brukes til ettersending til dem som ikke fikk en utsending; slike segmenter sendes til som de står, uten synkronisering. En kopi av et sendt nyhetsbrev blir et nytt utkast (`beforeDuplicate`). E-post-HTML-en lages i `apps/web/lib/newsletter-html.ts` (testet) med egne konvertere: bilder blir en `<img>` låst til `EMAIL_CONTENT_WIDTH` fra `tablet`-størrelsen (aldri originalen), og lenketypene fra `link-feature.ts` løses. **Måling**: lenker til eget nettsted UTM-merkes automatisk (`tagNewsletterLinks` → `tagNewsletterUrl` i `lib/share-link.ts`, kanal «nyhetsbrev», likt for alle mottakere) og leses i Vercel Analytics. Åpnings-/klikksporing i Resend skal stå AV på domenet — det krever et eget samtykke til måling (ekomloven § 3-15) som påmeldingstekstene ikke dekker. Admin-skrevet HTML i e-post skal alltid gjennom `<RichContent>`, som legger stilene rett på taggene (`packages/email/rich-text-styles.ts`) — `<style>`-blokker utenfor `<head>` kastes av flere e-postklienter.

**Sporing (analytics)**: Én `trackEvent(name, params)` i `apps/web/lib/analytics.ts` sender til Vercel Web Analytics (alltid, cookieløs — Pro tillater bare 2 egenskaper, valgt i `VERCEL_PROPS`), GA4 (statistikk-samtykke) og Meta Pixel (markedsførings-samtykke). Knapp-lenker (`<Button asChild>` → `data-slot="button"`), utgående lenker og mailto/tel spores automatisk av en global klikklytter i `components/site-analytics.tsx`; `data-track="navn"` / `data-no-track` overstyrer. Ny hendelse → legg til i `TrackedEvent` + `VERCEL_PROPS`. Aldri persondata i parametrene. **Delingslenker**: «Del-lenke» i admin-headeren (`admin/components/share-link-button.tsx`) og «Del» i admin-pillen på nettsiden kopierer en UTM-merket lenke per kanal (Instagram-story/bio, Facebook, nyhetsbrev …); kanalene og merkingen ligger i `lib/share-link.ts` (testet).

**Leveringsadresse (fysiske varer)**: Produkter merket «Krever frakt» (`requiresShipping`, følger med på kurvlinja) utløser et påkrevd adresseskjema i handlekurven (`components/shipping-address-form.tsx`) for begge betalingsmåtene — vi stoler ikke på Stripe/Vipps for adressen (Vipps-kunden kan avslå profildeling). Validering i `lib/shipping-address.ts` (delt klient/server, testet). Vipps: lagres på pending-ordren før redirect. Stripe: reiser som `ship_*`-metadata på sesjonen og leses i webhooken. Lagres i `orders.shipping`, vises i admin, kvitterings-e-post og salgsvarsel; mangler den, advarer salgsvarselet. **Vipps-hurtigkasse med frakt**: vi bruker ePayment-API-et (ikke Vipps Checkout), som ikke har adresse-/fraktsteg. Vipps-knappen på produktsiden og i kurvskuffen åpner derfor `components/vipps-checkout-dialog.tsx` («Før du betaler») med adresseskjemaet, samtykkeboksen for umiddelbar levering og/eller beskjed om at handlekurven ligger urørt (hurtigkjøp fra produktsiden kjøper bare den ene varen, med snarvei «kjøp alt samlet»); betalingen starter fra Vipps-knappen i vinduet. Uten noe å avklare går knappen rett til Vipps. Adressen huskes i sessionStorage (`lib/shipping-storage.ts`, delt med handlekurv-siden). Serveren svarer `shippingRequired` som sikkerhetsnett for gamle kurvlinjer uten flagget — skuffen tvinger da skjemaet fram. Kvitteringen (`<ClearCart purchasedIds>`) fjerner bare de kjøpte produktene fra kurven ved Vipps-ordre. **Forsendelse i admin**: `orders.shippingStatus` («Under behandling» → «Sendt», `shippedAt` stemples av hooken `guardOrderChanges`), hurtigfiltre over lista (`admin/components/orders/order-filters.tsx`) og `groupBy`. Admin får lagre ordrer, men betalingsfeltene (`PAYMENT_FIELDS`) er `readOnly` og tilbakestilles av hooken når `req.user` er satt — webhookene (uten bruker) oppdaterer som før. **Bestillingsskjemaet** er ryddet for Susanne: varelinjene har `name` (produktnavnet ved kjøp, settes av begge kassene) som vises i radetikett og «Varer»-kolonnen (`admin/components/orders/order-items.tsx`), `internalNote` er det eneste frie feltet, samtykkepanelet (angrerett) vises bare når `termsAccepted` er satt (digitalt innhold), og Stripe/Vipps-referansene ligger sammenslått i sidekolonnen. Ordrer fra før frakt-flaget fantes mangler `requiresShipping` og `items[].name` — kjør `scripts/backfill-orders.ts` (tørrkjøring uten argument, `apply` / `apply sendt`).

**Databasen skal få sove (Neon scale-to-zero)**: Neon stopper etter 5 min uten spørringer, og hvert oppslag koster minst 5 min våkentid. Vanlige besøk treffer ikke databasen (statisk skall + PPR-resume), men roboter gjør det: Next gir `htmlLimitedBots` (bl.a. `facebookexternalhit`, som henter forsiden hvert 1.–5. minutt) full serverrender i stedet for skallet, og vanlig `"use cache"` ligger bare i minnet per funksjonsinstans på Vercel. Derfor: (1) CMS-hentere for offentlige sider bruker `"use cache: remote"` (delt cache hos Vercel) + `cacheTag("cms")`/`cacheLife` — ikke `"use cache"`. (2) `<PayloadImage>`/`pickImageSource` peker bildeoptimalisereren rett på Blob (`toBlobMediaUrl` i `lib/media-url.ts`), fordi `/api/media/file/...` går via Payload som slår opp i databasen per fil; private bilder (`isPrivate`) beholder Payload-ruta. (3) Ingen hyppig cron mot databasen — bruk hendelser + sikkerhetsnett én gang i timen på minutt 5 (se `lib/inngest/functions/event-payments.ts`). Måle: `neonctl operations list` (start/suspend) mot `vercel logs function-invocations`.

**On Poynt (medlemsområdet) — helhet**: Sidene bor i `app/(on-poynt)/on-poynt/(app)/` og deler ett skall. Hver side starter med `<PageShell>` + `<PageHeader>` (én h1 i h2-størrelse — h1-størrelsen er for markedssidene); verktøy med forklaring bruker `<ToolIntro>`. Aldri håndrullet `<h1 className=…>`. `<body>` har klassen `on-poynt-scope`, som gir en bar `border`/`border-b` border-tokenet som farge (`globals.css`) — uten den blir slike rammer harde og mørke. Hver server-side eksporterer `export const instant = false` (Next 16.4 validerer hver side for seg; layoutens opt-out dekker ikke søsken-navigasjon). `<Skeleton>` er `bg-muted` (aksentfargen er rosa og leses som feil).

**AI-verktøy i On Poynt — lagring og prompter**: Strømmende verktøy (server action + `useToolStream`) lagrer resultatet på SERVEREN via `streamAndSave` (`lib/on-poynt/actions/stream-and-save.ts`, holdt i live med `after()`), aldri fra nettleseren — ellers forsvinner en 2-minutters generering ved omlasting. Prompt-malene ligger i `on_poynt.prompt_template`; en mal som aldri er redigert i admin (`updatedAt ≈ createdAt`) følger standard-teksten i `prompt-template.ts` av seg selv, en redigert mal gjør det ikke. Årshjulet ruller 12 måneder over årsskiftet: bruk `planMonthYear(month, plan)`, aldri bare `plan.year`.

**Feature-brytere (On Poynt-funksjoner)**: Susanne skrur funksjoner av/på i admin (Innstillinger → On Poynt-funksjoner). Nøklene ligger i `lib/features/keys.ts`; funksjoner som krever oppsett utenfor admin står i `OFF_BY_DEFAULT`. En avskrudd funksjon skal være borte **alle** steder: menyen (`feature` på nav-punktet i `lib/constants.ts`), søket (`search-command.tsx` + `/api/on-poynt/search-index`), dashbordet (`lib/on-poynt/dashboard-state.ts` fjerner fasen fra reisen og knapper som peker dit; kortene i `oversikt/page.tsx` følger flaggene) og selve siden (`requireFeature`). Ny funksjon → nøkkel + felt i globalen (Payload-migrasjon) + `feature` på nav-punktet + `requireFeature` i siden. Route handlers leser flagget med `isFeatureEnabledUncached`. Flaggene caches (`"use cache: remote"`, tag `features`) — lagring i admin revaliderer, endring rett i databasen gjør ikke.

**Sosiale medier (Instagram)**: Medlemmer kobler til Instagram (offisiell «Instagram API with Instagram Login», kun bedrifts-/creator-kontoer) og får innleggene sine med tall på `/on-poynt/sosiale-medier`; de fem som traff best går inn i AI-verktøyenes «felles hjerne». Kode i `packages/on-poynt-api/lib/social/`, tabeller `on_poynt.social_account`/`social_post`, tokens lagres kryptert, ingen cron (synk ved tilkobling + «Oppdater»). Flagget `sosialeMedier` er av som standard og krever `INSTAGRAM_APP_ID`/`INSTAGRAM_APP_SECRET` + godkjent Meta-app. Oppsett, andre plattformer og hva som er utestet: `docs/SOSIALE-MEDIER.md`.

**Cart constraint**: Digital products limited to 1 per item in cart. Cart state persists to localStorage as "poynt-cart".

**Stripe sync**: Products and prices automatically sync to Stripe via Payload plugin. Stripe IDs stored on Product and User documents.

## Code Style (Biome)

- Use `for...of` instead of `.forEach()` — Biome rule `noForEach`
- Avoid `any` — use proper types or `unknown`
- All buttons inside forms need explicit `type` attribute
- **Tekst: kun skalaen og hele farger** — ingen `text-[13px]`/`text-[0.8rem]` (bruk `text-xs/sm/base/…`), ingen gjennomskinnelig tekst (`text-foreground/70`, `opacity-60`). Hierarki kommer fra størrelse/vekt, ikke gjennomsiktighet; `text-muted-foreground` feiler kontrast på saffron/salmon — bruk `text-foreground` der. Håndheves av `bun run check:tokens` (del av `check:ci`); bevisste unntak (dekorative former, bilder, deaktiverte kontroller) merkes `design-unntak: <grunn>` i en kommentar på linja eller inntil 3 linjer over.

## Important Files

- `apps/web/payload.config.ts` - CMS configuration, collections, plugins
- `apps/web/collections/` - Payload collection schemas
- `packages/cart/src/store.ts` - Zustand cart implementation
- `turbo.json` - Build task definitions and caching
- `biome.json` - Formatter/linter rules

## Localization

UI and CMS admin labels are in **Norwegian**. Maintain language consistency when adding Payload fields (e.g., "Kurstittel", "Pris (kr)", "Produktnavn").

## Roadmap

See `ROADMAP.md` for current status and future plans.
