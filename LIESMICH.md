# Intervallbefragung

Web-App (PWA) für zeitgesteuerte Fragebögen: Prä-Fragebogen → Interims-Fragebogen in festen Abständen (optional mit Emotionsabfrage) → Post-Fragebogen, später ein Follow-up. Läuft nach der Installation **ohne Internet** auf iPhone, iPad, Android und am PC. Alle Daten bleiben auf dem Gerät.

## 1. Veröffentlichen (einmalig)

Damit die App installiert werden kann und offline läuft, muss sie einmal über **HTTPS** erreichbar sein. Kostenlose Möglichkeiten:

- **Netlify Drop:** Unter <https://app.netlify.com/drop> den Ordner `Fragebogen-App` in das Browserfenster ziehen. Für eine dauerhafte Adresse ein kostenloses Konto anlegen.
- **GitHub Pages:** Den Inhalt dieses Ordners in ein GitHub-Repository laden und unter *Settings → Pages* veröffentlichen.

Die Adresse selbst enthält keine Daten. Wer sie kennt, kann nur die leere App öffnen.

## 2. Auf den Geräten installieren

- **iPhone/iPad:** Adresse in **Safari** öffnen → *Teilen* → *Zum Home-Bildschirm*.
- **Android:** Adresse in **Chrome** öffnen → Menü → *App installieren*. Alternativ unten auf dem Startbildschirm der App auf *Installieren* tippen.

Danach die App einmal öffnen. Ab dann funktioniert sie ohne Internet.

## 3. Lokal am PC testen

```
powershell -ExecutionPolicy Bypass -File serve.ps1
```

Danach <http://localhost:8080> im Browser öffnen. Die Probandenansicht lässt sich in den Entwicklerwerkzeugen des Browsers (F12, Gerätesymbol) in Handygröße ansehen.

## 4. Bedienung in Kürze

| Wo | Aktion | Wirkung |
|---|---|---|
| Probandenansicht | blaue Leiste oben **5 s** drücken | Menü: Experiment abbrechen bzw. beenden |
| „Experiment beenden?“ | **Ja** kurz tippen | Post-Fragebogen folgt |
| „Experiment beenden?“ | **Ja 5 s** gedrückt halten | Experiment abbrechen, ohne Post-Fragebogen |
| Warnung bei Probandencode | **OK** | zurück zur Eingabe |
| Warnung bei Probandencode | Meldung **5 s** gedrückt halten | Warnung überschreiben, wird in den Daten vermerkt |
| nach Abschluss | blaue Leiste **5 s** drücken | nächste Durchführung oder zurück zur Übersicht |

Abbrüche löschen keine Daten. Sie werden mit Zeitpunkt und Phase im Datensatz vermerkt. Stürzt die App ab oder wird sie geschlossen, bietet sie beim nächsten Start an, die Durchführung fortzusetzen.

## 5. Versionsnummern

Jedes Projekt hat eine Versionsnummer `YYMMDD-HHMM`, also den Zeitpunkt der letzten Änderung. Jede Durchführung speichert die Version, mit der sie lief (`EXP_Projektversion`, `FU_Projektversion`). Beim Import einer Projektdatei bleiben Name und Version unverändert. So lässt sich im Export prüfen, ob auf allen Geräten dieselbe Version verwendet wurde.

## 6. Export

Über das Projektmenü → **Export**. Zur Auswahl stehen Excel (`.xlsx`), CSV mit Semikolon (deutsches Excel) und CSV mit Komma (R, SPSS, Python).

Mögliche Tabellen:

- **Breit:** eine Zeile pro Proband
- **Interims lang:** eine Zeile pro Interims-Abfrage
- **Emotionen:** eine Zeile pro Tipp
- **Codebuch:** Variablen und Antwortcodes

Fehlende Werte werden standardmäßig mit `-99` kodiert, der Code ist einstellbar.

## 7. Empfehlungen für die Durchführung

- **App fixieren**, damit Probanden sie nicht verlassen können:
  - iPhone/iPad: *Einstellungen → Bedienungshilfen → Geführter Zugriff*
  - Android: *Einstellungen → Sicherheit → App fixieren*
- **Ladekabel:** Der Bildschirm bleibt dauerhaft an. Bei längeren Sitzungen das Gerät ans Ladekabel hängen.
- **Signalton:** Lautstärke prüfen. Auf dem iPhone ggf. den Stummschalter beachten.
- **Android:** Bei manchen Herstellern die App von der Akkuoptimierung ausnehmen.
- **Datensicherung:** Nach jedem Studientag *Datensicherung* oder *Projektdatei exportieren (mit Daten)*. Die Daten liegen nur auf dem Gerät.
- **Mehrere Geräte:** Projekt auf einem Gerät erstellen, als Projektdatei exportieren und auf den anderen Geräten importieren. Zum Schluss die Projektdateien *mit Daten* aller Geräte auf einem Gerät importieren. Die Datensätze werden dann zusammengeführt.

## 8. App aktualisieren

Nach Änderungen an den Programmdateien in `sw.js` die Zeile `const VERSION = '…'` erhöhen und neu hochladen. Die Geräte übernehmen die neue Fassung beim nächsten Start mit Internetverbindung. Die Daten bleiben dabei erhalten.

## Dateien

```
index.html             Einstiegsseite
manifest.webmanifest   App-Beschreibung für die Installation
sw.js                  Offline-Speicher (Service Worker)
css/app.css            Gestaltung
js/app.js              Startbildschirm, Projektübersicht, Import/Export
js/editor.js           Projekterstellung und -bearbeitung
js/runner.js           Probandenansicht, Zeitsteuerung, Abbruchlogik
js/blocks.js           Fragebogen-Bausteine
js/export.js           Tabellen für Excel/CSV
js/xlsx.js             Excel-Dateien schreiben (ohne Fremdbibliothek)
js/store.js            Datenspeicherung, Versionsnummern
js/util.js             Hilfsfunktionen
serve.ps1              lokaler Testserver
```
