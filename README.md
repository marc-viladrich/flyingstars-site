# Flying Stars

Website: **[flyingstars-site.pages.dev](https://flyingstars-site.pages.dev/)** · [Blog](https://flyingstars-site.pages.dev/blog/) · [Design-Referenz](https://flyingstars-relaunch.vercel.app/)

Astro-Instanz des `astro-site-template` für den Flying-Stars-Relaunch. Dieser Branch setzt die Kundenreferenz mit Startseite, Preisrechner und vier Case-Seiten um. Die Produktionsseite aktualisiert sich erst nach dem freigegebenen Merge. [Umsetzung und Unterschiede zur Vercel-Vorlage](docs/flyingstars-reference.md) und [SMTP-Einrichtung](docs/credentials.md).

## Deployment und Editor

Aktiv vorgesehen ist der direkte Cloudflare-Deploy auf jeden Push nach `main`. Hetzner Webhosting L ist ein optionaler, mit `HETZNER_DEPLOY=on` freizuschaltender Zielbetrieb. Site und Editor liegen in diesem Repository. Branchmodell, Secrets, Einrichtung, Offline-Nachweis und Rückweg stehen in [docs/deployment.md](docs/deployment.md). Zusätzlich gibt es eine manuelle Cloudflare-Preview.

## Das Modell

```
Issue Form (Inhalt)      ──► content-intake.yml ──► Datei + PR ─┐
Issue Form (Änderung) ──► Label agent-go (Mensch) ──► agent.yml ──► PR ─┤
                                                                       ├─► CI-Gates + manuelle Preview ──► Mensch merged ──► Deploy main
```

- **Spur A, deterministisch:** Blogpost, Projekt, FAQ kommen als Issue Form rein, ein Skript macht daraus eine Content-Datei und einen PR. Kein LLM.
- **Spur B, Agent:** Änderungswünsche werden erst durch das Label `agent-go` freigegeben (Klick 1). Dann baut Claude Code mit dem Subscription-Token einen PR. Niemand außer dem Label-Setzer verbraucht Kontingent.
- **Gate:** CI (axe, Request-Allowlist, HTML-Hygiene, Lighthouse-Budgets, Link-Check) und bei Bedarf eine manuelle Preview. Merge = Freigabe (Klick 2). `main` deployt in Produktion.

Neue Blogposts, Projekte und FAQ werden im PR mit `draft: false` erzeugt. Solange der PR offen ist, erscheinen sie nur im PR beziehungsweise in einer manuell ausgelösten Preview. Der Merge ist die Freigabe, danach veröffentlicht der Produktions-Deploy sie automatisch. Absichtlich mit `draft: true` markierte Inhalte bleiben verborgen. Der Test `scripts/issue-to-content.test.mjs` schützt diesen Ablauf für alle drei Inhaltstypen; `tests/publication.spec.ts` prüft den freigegebenen Testbeitrag im gebauten Blog.

## Veröffentlichung und Cache

Ein Merge ändert zuerst GitHub main. Danach ruft `deploy-hetzner.yml` den SSH-Hook auf, ohne erneute CI (Code-PRs sind vor dem Merge geprüft, Inhalte hat der Editor lokal gebaut). Der Host baut einen festen Git-Stand und wechselt erst nach Erfolg den öffentlichen Webroot. Inhaltsentwürfe auf `content/draft` werden beim Code-Deploy erhalten; freigegeben wird der Inhalt durch den Editor.

Die bisherige Cloudflare-Konfiguration und der tatsächlich eingerichtete Branch-Schutz gehören zum früheren Pilot. Vor Inbetriebnahme muss Marc den Schutz an das neue Modell anpassen: `gates` bleibt erforderlich für Code-PRs, der manuelle Cloudflare-Job `upload` darf kein Pflichtcheck mehr sein. Der redaktionelle Host-Key muss geprüfte Fast-forward-Pushes auf main durchführen dürfen. Bestehende GitHub-Regeln wurden durch diese lokale Arbeit nicht geändert.

## Struktur

| Pfad | Zweck |
|---|---|
| `src/schemas/content-schema.mjs`, `src/content.config.ts` | Gemeinsame Schemas und Collection-Registrierung `pages`, `posts`, `projects`, `faq` |
| `src/content/` | Inhalte. `pages/*.yaml` = Section-Listen, Rest Markdown |
| `src/components/sections/` | Eine Komponente pro Section-Typ, typisierte Props |
| `src/components/SectionRenderer.astro` | Einzige Zuordnung Typ → Komponente |
| `src/layouts/Base.astro`, `src/site.config.ts`, `src/styles/global.css` | Rahmen, Navigation, Tokens |
| `scripts/issue-to-content.mjs` | Intake-Skript (Spur A) mit Tests |
| `tests/` | Playwright-Gates. `routes.ts` ist die gemeinsame Routenliste |
| `.github/ISSUE_TEMPLATE/` | Vier Issue Forms: Blogpost, Projekt, FAQ, Änderungswunsch |
| `.github/workflows/` | `ci.yml` (Gates), `content-intake.yml` (Spur A), `agent.yml` (Spur B), `deploy-hetzner.yml` (Produktion), `deploy-cloudflare-preview.yml` (manuell) |
| `editor/` | FlyingStars-Adapter und -Erweiterungen, Editor-Launcher, Integrationstests, CI-Einstieg und Deploy-Hook (die Editor-Laufzeit ist das Paket `astro-frontend-editor`) |
| `.npmrc` | Das Editor-Paket ist privat (`@marc-viladrich/astro-frontend-editor` auf GitHub Packages, als `astro-frontend-editor` installiert). `npm ci` braucht dafür ein Token mit `read:packages` (siehe `docs/deployment.md`) |
| `AGENTS.md` | Agent-Vertrag, gilt für Claude Code und Codex |

## Inhalt und Designsprache

Das aktuelle Besuchsdesign folgt [docs/DESIGN.md](docs/DESIGN.md). `src/schemas/content-schema.mjs` ist die gemeinsame Zod-Quelle für Astro und den Editor; `src/content.config.ts` registriert die vier Collections. Die vollständigen Section-Typen stehen ausschließlich in der dort exportierten `sectionSchema`-Union. Komponenten liegen unter `sections/` und `landing/`, die Zuordnung erfolgt in `SectionRenderer.astro`.

DE-Inhalte liegen am Root der jeweiligen Collection, EN/NL als vollständige Dateien unter `en/` und `nl/`. Sie verwenden keine alten Übersetzungs-Overlays. Der Build prüft Vollständigkeit und SHA-256-Frische. Anleitung: [docs/i18n/README.md](docs/i18n/README.md).

Die Editor-Integration verwendet vollständige Inhaltsdateien und renderseitige Feldbindungen. Sie verwendet das veröffentlichte private AFE-Paket 0.3.0 über einen versionierten npm-Alias und ein geprüftes Registry-Lockfile. [Betrieb und Voraussetzungen](docs/editor-designsprache.md), [Migrationsnachweis](docs/editor-migration-2026-11.md). Die älteren Editor-Dokumente beschreiben die Vorgängerarchitektur und bleiben historische Nachweise.

## Neue Kundensite anlegen

1. Privates Repo anlegen und die Template-Historie übernehmen, damit spätere Template-Updates per Merge ankommen:
   ```sh
   gh repo create marc-viladrich/<name>-site --private
   git clone git@github.com:marc-viladrich/<name>-site.git && cd <name>-site
   git remote add template git@github.com:marc-viladrich/astro-site-template.git
   git fetch template && git reset --hard template/main && git push -u origin main
   ```
   Template-Updates später: `git fetch template && git merge template/main`.
2. `src/site.config.ts`, `src/styles/global.css` (Tokens, Fonts self-hosted nach `public/fonts/`), Beispielinhalte in `src/content/` ersetzen. Die Tests erfassen alle gebauten HTML-Routen automatisch.
3. Repository-Variablen setzen: `SITE_URL`, `PREVIEW_URL`, `MEDIA_HOST`, `PUBLIC_FORM_ENDPOINT`, `CF_PAGES_PROJECT`.
4. Secrets setzen, siehe unten.
5. Labels anlegen: `content:blogpost`, `content:projekt`, `content:faq`, `aenderungswunsch`, `agent-go`, `content`.
6. Branch-Schutz auf `main`: PR erforderlich, Status-Check `gates`; den redaktionellen Host-Key für Fast-forward-Pushes zulassen. Bei eigener Bot-Identität zusätzlich ein Pflichtreview; mit dem eigenen Token vorerst 0 erforderliche Reviews. Braucht GitHub Pro bei privaten Repos.
7. Kund*innen als Collaborators einladen (Rolle „Triage“ reicht zum Erstellen von Issues, nicht zum Setzen von `agent-go`).

## Secrets

| Secret | Wofür | Woher |
|---|---|---|
| `CLAUDE_CODE_OAUTH_TOKEN` | Spur B, Subscription-Auth | lokal `claude setup-token` (Pro/Max). Läuft auf das Kontingent des Erzeugers |
| `BOT_TOKEN` | PRs und Issue-Rückmeldungen erstellen, CI/Preview ohne zusätzlichen Freigabeklick starten | Für den Prototyp Marcs Token; langfristig GitHub-App-Installationstoken oder eingeschränkter PAT. Rechte passend zum Workflow: Contents, Pull requests und Issues write |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | Deploy (nur bei Cloudflare Pages) | Dashboard → Profil → API-Tokens → Custom Token mit Account-Permission „Cloudflare Pages: Edit“; Account-ID aus `wrangler whoami` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `CONTACT_FROM`, `CONTACT_TO` | Mailversand des Kontaktformulars (Pages-Function-Secrets, nicht GitHub) | [Einrichtung der Pages-Secrets](docs/credentials.md); ohne diese Werte antwortet das Formular ehrlich mit „nicht konfiguriert“ und speichert nichts |

**Warum `BOT_TOKEN`?** Mit einem eigenen Token starten die PR-Workflows automatisch. Der eingebaute `GITHUB_TOKEN` kann bei bestimmten PR-Ereignissen ebenfalls Workflows erzeugen, verlangt aber eine zusätzliche Freigabe. Ein Token aus Marcs Account genügt für den Prototyp. Ein weiterer Token desselben Accounts ändert die Identität nicht. Eine eigenständige GitHub-App kann PRs als Bot öffnen, die Marc dann offiziell genehmigen kann. [GitHub-Workflow-Regeln](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow#triggering-a-workflow-from-a-workflow).

Vor dem Claude-Start prüft der Workflow Schreibrechte des ursprünglichen und gegebenenfalls erneuten Auslösers. Die Claude-Action ist auf einen Commit festgelegt. Vor dem PR wird der Diff mit einem Prüfer aus dem Start-Commit auf erlaubte Dateipfade kontrolliert. Diese Prüfungen begrenzen Fehler und unerlaubte Änderungen; der ausführende Agent-Prozess braucht weiterhin seine Credentials und ist dadurch kein vom Secret isolierter Sandbox-Prozess. Details stehen in der [Credential-Anleitung](docs/credentials.md).

## Kontaktformular

`src/components/sections/ContactForm.astro` postet ohne JavaScript an `site.formEndpoint`, standardmäßig `/api/contact`. Dahinter liegt `functions/api/contact.ts`, eine Cloudflare Pages Function: validiert, prüft Honeypot und optional Turnstile, versendet über das E-Mail-Postfach von FlyingStars (SMTP), speichert nichts, leitet auf `/danke/` weiter. Der Versand bleibt bis zur SMTP-Einrichtung deaktiviert und meldet dies ehrlich. Lokal testen mit `npx wrangler pages dev dist`.

Hot-Swap: Entweder die Function auf eine andere Runtime kopieren (Deno, Node, EU-Worker) und `PUBLIC_FORM_ENDPOINT` auf deren URL setzen, oder einen externen Dienst eintragen (EU-Kandidat laut Recherche: Form.taxi). Das Formular-HTML bleibt gleich.

## Hosting wechseln

Der aktuelle Betriebsvertrag ist [Hetzner Webhosting L](docs/deployment.md), mit SSH-Hook und einem Node-Editor. `deploy-cloudflare-preview.yml` erlaubt ausschließlich eine manuell gestartete Preview. Ein anderer Hoster braucht denselben privaten Node-/Git-/Buildbetrieb und eine geprüfte statische Aktivierung.

Intake und Agent öffnen weiterhin PRs gegen main. Das Kontaktformular nutzt bisher eine Pages Function; beim Hostwechsel muss diese gesondert umziehen oder `PUBLIC_FORM_ENDPOINT` auf einen externen Endpunkt zeigen.

## Medien

Kundenbilder stammen derzeit von `flyingstars.art` und der geteilten Vercel-Referenz; der konfigurierte `MEDIA_HOST` bleibt ebenfalls erlaubt. Astro optimiert die Remote-Bilder beim Build. Videos werden über die feste Registrierung in `src/lib/videos.ts` erst auf Klick geladen. Lokale Fontlizenzen, das Technik-PDF und Formations-JSON liegen unter `public/`. Ein eigener S3-kompatibler Medienspeicher kann später die Kundenquellen ersetzen.

## Lokal

```sh
nvm use   # Node 26 LTS für Entwicklung und CI
npm ci
npx astro dev
npx astro check && npx astro build && npx playwright test
```

## Lokale Laufzeit

Site und Editor benötigen Node >=24.15.0. `.nvmrc` und CI verwenden Node 26 LTS. Node 24.15+ bleibt aus Kompatibilitätsgründen unterstützt. `npm run test:unit` (schnell, ohne Astro-Builds), `npm run test:editor` (Record-Proofs mit Astro-Build) und `npm run test:pipeline` (Offline-Pipeline) teilen einen Testvertrag (`scripts/unit-contract.mjs`); `npm run ci` führt alle drei aus. Historische Prüfprotokolle mit Node 22 dokumentieren den damaligen Stand.
