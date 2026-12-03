# Zugangsdaten für Kontaktformular und Agent

## Versand über das E-Mail-Postfach von FlyingStars (SMTP)

Die Cloudflare Pages Function sendet Anfragen und Herkunftsantworten an ein festes Empfängerpostfach. Bei Anfragen steht die Besucheradresse im Reply-To.

| Name | Wert |
|---|---|
| `SMTP_HOST` | Hostname des Postfachanbieters |
| `SMTP_PORT` | `465` mit implizitem TLS oder `587` mit STARTTLS |
| `SMTP_USER` | SMTP-Benutzername des Postfachs |
| `SMTP_PASS` | SMTP-Passwort des Postfachs |
| `CONTACT_FROM` | Absenderadresse des SMTP-Kontos |
| `CONTACT_TO` | Empfängeradresse für Anfragen und Herkunftsantworten |

Die sechs Werte vor dem jeweiligen Deployment als Secrets in **Workers & Pages → flyingstars-site → Settings → Variables and Secrets** für Production bzw. Preview hinterlegen. Bei fehlender Versandkonfiguration liefert die Function `not-configured`. `SITE_NAME` kann den Anzeigenamen des Absenders setzen. `TURNSTILE_SECRET` setzt ein passendes Widget voraus. [Cloudflare-Bindings](https://developers.cloudflare.com/pages/functions/bindings/)

Für Preview und lokale Tests aktiviert `CONTACT_TEST_MODE=true` das Betreffpräfix `[Test FlyingStars-Formular]`; die Eingangsbestätigung geht dann ebenfalls an `CONTACT_TO`, nie an die eingetippte Adresse. `CONTACT_TEST_COPY` (nur im Testmodus) legt jede Mail zusätzlich als Blindkopie in ein prüfbares Postfach. Das Absenderpostfach bekommt keine Kopie mehr: In Produktion ist es FlyingStars' eigenes Postfach.

Preview seit 03.12.2026: FlyingStars' IONOS-Versandkonto (gopass `kunden/flyingstars/ionos-smtp/wordpress-bestand/*`, smtp.ionos.de, 587 STARTTLS, Absender team@flyingstars.art), Empfänger hey@marcviladrich.com, Testkopie an Marcs Biohost-Postfach. `CONTACT_SIGNING_KEY` (gopass kunden/flyingstars/kontaktformular/) signiert die Daten für die vollständige Ergänzungsmail; Produktion braucht einen eigenen Wert. `CONTACT_BCC` schickt in jeder Umgebung eine Blindkopie (für die ersten Wochen nach dem Livegang an Marc, danach löschen). Für Produktion dieselben SMTP-Werte, `CONTACT_TO` = team@flyingstars.art, ohne Testmodus. Vor dem Livegang DKIM für flyingstars.art bei IONOS einschalten (siehe docs/kontaktmails.md). Wrangler kann die Werte für lokale Tests mit `CLOUDFLARE_INCLUDE_PROCESS_ENV=true` aus der Prozessumgebung übernehmen.

Nach dem Preview-Deployment schickt `node scripts/kontakt-e2e.mjs <url>` eine Anfrage ohne und eine mit Testlogo und beantwortet die Herkunftsfrage pro Anfrage. Mit `--without-logo` oder `--with-logo` lässt sich ein einzelner Ablauf prüfen. `CONTACT_E2E_REPLY_TO` setzt bei Bedarf eine erreichbare Antwortadresse für die Testanfrage. Im Zielpostfach Eingang, Reply-To und Anhänge prüfen.

## Claude-OAuth und das Restrisiko

Der bestehende Agent-Workflow nutzt `CLAUDE_CODE_OAUTH_TOKEN` als GitHub-Actions-Secret. Anthropic unterstützt diesen Weg offiziell. Ein mit `claude setup-token` erzeugter Token verwendet das Abo der Person, die ihn erzeugt. Für mehrere Kundenrepos empfiehlt Anthropic API-Authentifizierung. [Claude GitHub Actions](https://code.claude.com/docs/en/github-actions)

Das Restrisiko ist real. GitHub verschlüsselt Secrets bei der Speicherung. Während eines freigegebenen Laufs muss die Action den verwendeten Token lesen können. Eine kompromittierte Action, Abhängigkeit oder Runner-Umgebung kann dann ebenfalls an ihn gelangen. Die Maskierung von Logs verhindert absichtliches Auslesen oder Versenden nicht. Eine eigene GitHub-Bot-Identität ändert diese Eigenschaft des Claude-Tokens nicht. [GitHub erklärt kompromittierte Runner](https://docs.github.com/en/actions/concepts/security/compromised-runners)

Der Workflow prüft vor dem Claude-Start die Schreibrechte des ursprünglichen und erneuten Auslösers. Die Claude-Action ist auf einen konkreten Commit festgelegt. Vor dem Öffnen eines PR prüft ein Skript aus dem vertrauenswürdigen Start-Commit den Diff auf freigegebene Dateipfade. Diese Kontrollen isolieren den Agent-Prozess nicht von seinen Laufzeit-Secrets.

Deshalb Zugangsdaten auf ihren Einsatzzweck begrenzen, freigegebene Workflows prüfen und verdächtige Tokens widerrufen beziehungsweise ersetzen. Eine lokale `.env` ist eine Klartextdatei, kein verschlüsselter Tresor. Bestehende Claude- oder Codex-Anmeldedaten werden nicht aus lokalen Credential-Dateien kopiert. Zugangsdaten für CI werden gezielt über den vorgesehenen Anbieterweg eingerichtet.

## Codex ergänzen

Codex passt als weitere Engine zum Issue-zu-PR-Ablauf. Ob es für diese Website schneller oder günstiger ist, sollte ein isolierter Vergleich mit denselben Aufgaben, Qualitätsprüfungen, Laufzeiten und Kosten zeigen. Ein zweiter Agent ist keine Voraussetzung für die Veröffentlichung von Inhalten.

Für gewöhnliche CI empfiehlt OpenAI API-Authentifizierung. Die offizielle Codex Action verwendet `OPENAI_API_KEY`; diese Nutzung wird separat vom ChatGPT-Abo über die API abgerechnet. [Codex GitHub Action](https://learn.chatgpt.com/docs/github-action), [Authentifizierung](https://learn.chatgpt.com/docs/auth)

OpenAI dokumentiert außerdem einen fortgeschrittenen Weg mit ChatGPT-Anmeldung für vertrauenswürdige private CI. Dafür muss die von Codex aktualisierte `auth.json` sicher zwischen Läufen erhalten bleiben und ihre Nutzung serialisiert werden. Ein einmal kopierter OAuth-Token reicht dafür nicht dauerhaft. Dieselbe Session darf nicht parallel zwischen lokalen Geräten und CI geteilt werden. OpenAI schließt diesen Accountauth-Weg für öffentliche und Open-Source-Repositories ausdrücklich aus. Unsere beiden Repositories sind derzeit öffentlich, deshalb verwenden wir ihn hier nicht. API-Authentifizierung bleibt die Empfehlung für die meisten CI-Aufgaben. [Codex-Kontoauthentifizierung in CI](https://learn.chatgpt.com/docs/auth/ci-cd-auth)

Für dieses Projekt den unterstützten Claude-Weg zunächst beibehalten. Codex anschließend getrennt testen und erst nach dem Vergleich als auswählbare Engine integrieren. Dafür einen eigenen, passenden CI-Zugang einrichten, statt die lokale Codex-Session zu exportieren.

## Cloudflare direkt per CLI/API

Der lokale Helfer `flyingstars-cf` unterstützt Projekt- und Deploymentabfragen. Änderungen am Preview-Projekt können über die Pages-Projekt-API im Abschnitt `deployment_configs.preview.env_vars` gesetzt werden. Für den lokalen Versandtest den Astro-Build mit `npx wrangler pages dev dist` starten. [Cloudflare Pages API](https://developers.cloudflare.com/api/resources/pages/subresources/projects/methods/edit/)
