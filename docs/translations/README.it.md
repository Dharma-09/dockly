[English](../../README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · **Italiano** · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [हिन्दी](README.hi.md) · [中文 (简体)](README.zh-CN.md) · [العربية](README.ar.md)

<p align="center"><img src="../img/logo-animated.svg" width="110" alt="Dockly"></p>

# Dockly: trasforma un vecchio telefono in una dashboard da scrivania e in un pannello di controllo per il tuo PC

<p align="center"><a href="https://dharma-09.github.io/dockly/"><img src="../img/social-preview.png" alt="Dockly" width="820"></a></p>

**Appoggia un vecchio telefono sulla scrivania e tieni tutto sott'occhio: ora, meteo, cosa stai ascoltando, CPU e memoria del PC, le tue sessioni di Claude Code e le pull request di GitHub. Tocca i grandi pulsanti per aprire app, passare da una finestra all'altra, regolare il volume o bloccare il PC e metterlo in sospensione.** Gratis, senza account, e nulla esce dalla tua rete.

Un'alternativa gratuita allo Stream Deck: un vecchio telefono come dashboard per il PC, con un monitor per Claude Code già incluso.

> Questa è una versione breve. La documentazione completa è in inglese: [README](../../README.md) e [Docs](https://dharma-09.github.io/dockly/docs.html). Hai trovato un errore di traduzione? Le pull request sono benvenute.

## Installazione (un solo comando)

**Ti serve:** un PC (Windows, macOS o Linux) con [Python 3.10 o più recente](https://www.python.org/downloads/) e un telefono con un browser moderno (iOS 15+ su iPhone/iPad, oppure Chrome aggiornato su Android). Nessun account, nessun cloud.

**Windows**: apri PowerShell e incolla:

```powershell
irm https://raw.githubusercontent.com/Dharma-09/dockly/main/install.ps1 | iex
```

**macOS / Linux**: apri il Terminale e incolla:

```sh
curl -fsSL https://raw.githubusercontent.com/Dharma-09/dockly/main/install.sh | sh
```

Dockly viene installato per il tuo utente (senza permessi di amministratore), parte in background e apre la **pagina delle impostazioni** su `http://127.0.0.1:8766/settings/`.

Poi, nelle impostazioni:

1. **Scegli un aspetto:** tocca **Templates**, scegli un modello (Desk, Entertainment, Coding, Claude Code, Productivity, System o Gaming) e premi **Save**.
2. **Collega il telefono:** apri la scheda **Connect phone**, attiva **Allow phone over Wi-Fi**, premi **Save & restart Dockly** e inquadra il codice QR con la fotocamera del telefono (stessa rete Wi-Fi). Su iPhone: Condividi → **Aggiungi alla schermata Home**. Su Android: apri il link in Chrome e scegli **Installa app**.

## Cosa ottieni

| | |
|---|---|
| **Dashboard** | orologio a palette, cielo meteo animato, calendario, timer di concentrazione, liste di cose da fare |
| **Più di 100 schede** | orologi, strumenti per concentrazione e abitudini, dadi e giochi, sfondi animati, valori del PC, contatori per il gaming |
| **Pulsanti per le app** | tocca per aprire un'app o un sito, o per passarci se è già aperto; scorciatoie da tastiera, tasti multimediali, blocco, sospensione |
| **In riproduzione** | Spotify, YouTube, VLC...: avanzamento, volume, playlist, più lettori uno sopra l'altro |
| **Monitor di sistema** | CPU con ogni core, memoria, GPU, rete, dischi e le app che consumano di più |
| **Controllo di Claude Code** | vedi le sessioni, leggi le conversazioni e approva le richieste di permesso dal telefono |
| **GitHub** | pull request aperte con stato di review e CI |
| **Aspetto e controllo** | stile Liquid Glass con regolazione della trasparenza, layout da sistemare trascinando, permessi per ogni telefono (completo / solo pulsanti / solo visualizzazione) |
| **Leggero sulla batteria** | niente cloud; vengono inviati solo i dati cambiati |

## Dove funziona

**PC:** Windows 10/11 (il più completo), macOS 12+, Linux (X11/Wayland). **Telefono:** iPhone/iPad con iOS 15+, Android 7+ (Chrome 88+) o qualsiasi browser moderno.

## Collegare il telefono

| Modo | Ideale per | Come fare |
|---|---|---|
| **Wi-Fi** | Il più semplice | Impostazioni → **Connect phone** → inquadra il codice QR |
| **Tailscale** | Da qualsiasi rete (dati mobili, Wi-Fi dell'ufficio) | Installa [Tailscale](https://tailscale.com) su PC e telefono, poi usa il link o il QR di Tailscale nella stessa scheda |
| **Cavo USB (Android)** | Senza Wi-Fi | Attiva il debug USB, collega il cavo, esegui `scripts\usb.ps1` |

Un codice QR funziona una sola volta e scade dopo 10 minuti.

## Privacy

Tutto gira sul tuo PC e nella tua rete: nessun account, nessun cloud, nessun tracciamento. Collega i telefoni solo su reti di cui ti fidi, oppure usa Tailscale. Dettagli in [SECURITY.md](../../SECURITY.md).

## Problemi?

- **Il telefono non si collega:** telefono e PC sono sulla stessa rete Wi-Fi? La modalità Wi-Fi è attiva nelle impostazioni (salva e riavvia)? Consenti la porta 8765 se il firewall di Windows lo chiede. Oppure usa Tailscale.
- **Un pulsante non fa nulla:** prova il suo pulsante **Test** nella scheda Control Deck.
- **Hai perso il telefono?** Impostazioni → Connect phone → rimuovilo, oppure **Sign out ALL phones**.

## Contribuire e licenza

Vuoi dare una mano? Leggi [CONTRIBUTING.md](../../CONTRIBUTING.md) (buoni primi contributi: una scheda, un modello o un logo di un'app) e il [codice di condotta](../../CODE_OF_CONDUCT.md). Dockly è software libero con [licenza GPL-3.0](../../LICENSE).
