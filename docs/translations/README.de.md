[English](../../README.md) · [Türkçe](README.tr.md) · **Deutsch** · [Français](README.fr.md) · [Español](README.es.md) · [Italiano](README.it.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [हिन्दी](README.hi.md) · [中文 (简体)](README.zh-CN.md) · [العربية](README.ar.md)

<p align="center"><img src="../img/logo-animated.svg" width="110" alt="Dockly"></p>

# Dockly: Mach aus einem alten Handy ein Schreibtisch-Dashboard und Steuerpult für deinen PC

<p align="center"><a href="https://dharma-09.github.io/dockly/"><img src="../img/social-preview.png" alt="Dockly" width="820"></a></p>

**Stell ein altes Handy auf den Schreibtisch und sieh alles auf einen Blick: Uhrzeit, Wetter, was gerade läuft, CPU und Arbeitsspeicher des PCs, deine Claude-Code-Sitzungen und GitHub-Pull-Requests. Tippe auf die großen Tasten, um Apps zu öffnen, Fenster zu wechseln, die Lautstärke zu regeln oder den PC zu sperren und in den Ruhezustand zu schicken.** Kostenlos, ohne Konto, nichts verlässt dein Netzwerk.

Eine kostenlose Stream-Deck-Alternative: ein altes Handy als PC-Dashboard, mit eingebautem Claude-Code-Monitor.

> Das ist eine Kurzfassung. Die vollständige Dokumentation gibt es auf Englisch: [README](../../README.md) und [Docs](https://dharma-09.github.io/dockly/docs.html). Übersetzungsfehler gefunden? Pull Requests sind willkommen.

## Installation (ein Befehl)

**Du brauchst:** einen PC (Windows, macOS oder Linux) mit [Python 3.10 oder neuer](https://www.python.org/downloads/) und ein Handy mit modernem Browser (iOS 15+ bei iPhone/iPad oder ein aktuelles Chrome unter Android). Kein Konto, keine Cloud.

**Windows**: PowerShell öffnen und einfügen:

```powershell
irm https://raw.githubusercontent.com/Dharma-09/dockly/main/install.ps1 | iex
```

**macOS / Linux**: Terminal öffnen und einfügen:

```sh
curl -fsSL https://raw.githubusercontent.com/Dharma-09/dockly/main/install.sh | sh
```

Das installiert Dockly für deinen Benutzer (ohne Administratorrechte), startet es im Hintergrund und öffnet die **Einstellungsseite** unter `http://127.0.0.1:8766/settings/`.

Dann in den Einstellungen:

1. **Look wählen:** auf **Templates** tippen, eine Vorlage wählen (Desk, Entertainment, Coding, Claude Code, Productivity, System oder Gaming) und **Save** drücken.
2. **Handy verbinden:** Reiter **Connect phone** öffnen, **Allow phone over Wi-Fi** einschalten, **Save & restart Dockly** drücken und den QR-Code mit der Handykamera scannen (gleiches WLAN). Beim iPhone: Teilen → **Zum Home-Bildschirm**. Unter Android: Link in Chrome öffnen und **App installieren** wählen.

## Was du bekommst

| | |
|---|---|
| **Dashboard** | Flip-Uhr, Live-Wetterhimmel, Kalender, Fokus-Timer, Checklisten |
| **Über 100 Karten** | Uhren, Fokus- und Gewohnheits-Tools, Würfel und Spiele, animierte Hintergründe, PC-Werte, Gaming-Zähler |
| **App-Tasten** | tippen, um eine App oder Webseite zu öffnen oder dorthin zu wechseln; Tastenkürzel, Medientasten, Sperren, Ruhezustand |
| **Wiedergabe** | Spotify, YouTube, VLC ...: Fortschritt, Lautstärke, Playlists, mehrere Player gestapelt |
| **Systemmonitor** | CPU mit jedem Kern, Arbeitsspeicher, GPU, Netzwerk, Laufwerke und die ressourcenhungrigsten Apps |
| **Claude-Code-Steuerung** | Sitzungen sehen, Unterhaltungen lesen und Berechtigungsanfragen vom Handy aus genehmigen |
| **GitHub** | offene Pull Requests mit Review- und CI-Status |
| **Look und Kontrolle** | Liquid-Glass-Optik mit Transparenzregler, per Ziehen anpassbares Layout, Rechte pro Handy (Voll / nur Tasten / nur Ansehen) |
| **Schont den Akku** | keine Cloud; es werden nur geänderte Daten gesendet |

## Wo es läuft

**PC:** Windows 10/11 (am vollständigsten), macOS 12+, Linux (X11/Wayland). **Handy:** iPhone/iPad mit iOS 15+, Android 7+ (Chrome 88+) oder jeder moderne Browser.

## Handy verbinden

| Weg | Am besten für | So geht's |
|---|---|---|
| **WLAN** | Am einfachsten | Einstellungen → **Connect phone** → QR-Code scannen |
| **Tailscale** | Von überall (Mobilfunk, Büro-WLAN) | [Tailscale](https://tailscale.com) auf PC und Handy installieren, dann den Tailscale-Link oder -QR im selben Reiter nutzen |
| **USB-Kabel (Android)** | Ganz ohne WLAN | USB-Debugging einschalten, Kabel anstecken, `scripts\usb.ps1` ausführen |

Ein QR-Code funktioniert einmal und läuft nach 10 Minuten ab.

## Datenschutz

Alles läuft auf deinem eigenen PC und in deinem Netzwerk: kein Konto, keine Cloud, kein Tracking. Koppel Handys nur in vertrauenswürdigen Netzwerken oder nutze Tailscale. Details in [SECURITY.md](../../SECURITY.md).

## Probleme?

- **Das Handy verbindet sich nicht:** Sind Handy und PC im selben WLAN? Ist der WLAN-Modus in den Einstellungen an (dann speichern und neu starten)? Erlaube Port 8765, wenn die Windows-Firewall fragt. Oder nutze Tailscale.
- **Eine Taste tut nichts:** Probiere ihre **Test**-Taste im Reiter Control Deck.
- **Handy verloren?** Einstellungen → Connect phone → entfernen, oder **Sign out ALL phones**.

## Mitmachen und Lizenz

Du willst helfen? Lies [CONTRIBUTING.md](../../CONTRIBUTING.md) (gute erste Beiträge: eine Karte, eine Vorlage oder ein App-Logo) und den [Verhaltenskodex](../../CODE_OF_CONDUCT.md). Dockly ist freie Software unter der [GPL-3.0-Lizenz](../../LICENSE).
