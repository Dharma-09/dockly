[English](../../README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · **Français** · [Español](README.es.md) · [Italiano](README.it.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [हिन्दी](README.hi.md) · [中文 (简体)](README.zh-CN.md) · [العربية](README.ar.md)

<p align="center"><img src="../img/logo-animated.svg" width="110" alt="Dockly"></p>

# Dockly : transformez un vieux téléphone en tableau de bord et en pupitre de commande pour votre PC

<p align="center"><a href="https://dharma-09.github.io/dockly/"><img src="../img/social-preview.png" alt="Dockly" width="820"></a></p>

**Posez un téléphone qui dort dans un tiroir sur votre bureau et voyez tout d'un coup d'œil : l'heure, la météo, ce qui est en lecture, le processeur et la mémoire du PC, vos sessions Claude Code et vos pull requests GitHub. Appuyez sur ses grands boutons pour ouvrir des applications, changer de fenêtre, régler le volume, verrouiller ou mettre le PC en veille.** Gratuit, sans compte, rien ne quitte votre réseau.

Une alternative gratuite à Stream Deck : un vieux téléphone comme tableau de bord du PC, avec un moniteur Claude Code intégré.

> Ceci est une version abrégée. La documentation complète est en anglais : [README](../../README.md) et [Docs](https://dharma-09.github.io/dockly/docs.html). Une faute de traduction ? Les pull requests sont les bienvenues.

## Installation (une seule commande)

**Il vous faut :** un PC (Windows, macOS ou Linux) avec [Python 3.10 ou plus récent](https://www.python.org/downloads/) et un téléphone avec un navigateur récent (iOS 15+ sur iPhone/iPad, ou un Chrome récent sur Android). Sans compte ni cloud.

**Windows** : ouvrez PowerShell et collez :

```powershell
irm https://raw.githubusercontent.com/Dharma-09/dockly/main/install.ps1 | iex
```

**macOS / Linux** : ouvrez un terminal et collez :

```sh
curl -fsSL https://raw.githubusercontent.com/Dharma-09/dockly/main/install.sh | sh
```

Cela installe Dockly pour votre utilisateur (sans droits administrateur), le démarre en arrière-plan et ouvre la **page Réglages** sur `http://127.0.0.1:8766/settings/`.

Ensuite, dans les Réglages :

1. **Choisissez un style :** appuyez sur **Templates**, choisissez-en un (Desk, Entertainment, Coding, Claude Code, Productivity, System ou Gaming) puis **Save**.
2. **Connectez le téléphone :** ouvrez l'onglet **Connect phone**, activez **Allow phone over Wi-Fi**, appuyez sur **Save & restart Dockly** et scannez le QR code avec l'appareil photo du téléphone (même Wi-Fi). Sur iPhone : Partager → **Sur l'écran d'accueil**. Sur Android : ouvrez le lien dans Chrome et choisissez **Installer l'application**.

## Ce que vous obtenez

| | |
|---|---|
| **Tableau de bord** | horloge flip, ciel météo en direct, calendrier, minuteur de concentration, listes |
| **Plus de 100 cartes** | horloges, outils de concentration et d'habitudes, dés et jeux, fonds animés, infos du PC, compteurs pour le jeu |
| **Boutons d'applications** | touchez pour ouvrir ou aller à une appli ou un site ; raccourcis clavier, touches multimédia, verrouillage, veille |
| **En cours de lecture** | Spotify, YouTube, VLC... : progression, volume, listes de lecture, plusieurs lecteurs empilés |
| **Moniteur système** | processeur avec chaque cœur, mémoire, GPU, réseau, disques et applications les plus gourmandes |
| **Contrôle de Claude Code** | voyez les sessions, lisez les conversations et validez les demandes d'autorisation depuis le téléphone |
| **GitHub** | pull requests ouvertes avec état de revue et d'intégration continue |
| **Apparence et contrôle** | style Liquid glass avec réglage de la transparence, disposition à glisser et redimensionner, droits par téléphone (complet / boutons seulement / lecture seule) |
| **Économe en batterie** | pas de cloud ; seules les données modifiées sont envoyées |

## Où ça fonctionne

**PC :** Windows 10/11 (le plus complet), macOS 12+, Linux (X11/Wayland). **Téléphone :** iPhone/iPad iOS 15+, Android 7+ (Chrome 88+) ou tout navigateur récent.

## Connecter le téléphone

| Méthode | Idéal pour | Comment |
|---|---|---|
| **Wi-Fi** | Le plus simple | Réglages → **Connect phone** → scannez le QR code |
| **Tailscale** | De n'importe où (données mobiles, Wi-Fi du bureau) | Installez [Tailscale](https://tailscale.com) sur le PC et le téléphone, puis utilisez le lien ou le QR Tailscale du même onglet |
| **Câble USB (Android)** | Sans Wi-Fi | Activez le débogage USB, branchez le câble et lancez `scripts\usb.ps1` |

Un QR code ne fonctionne qu'une fois et expire au bout de 10 minutes.

## Confidentialité

Tout tourne sur votre propre PC et votre réseau : pas de compte, pas de cloud, pas de suivi. N'associez des téléphones que sur des réseaux de confiance, ou utilisez Tailscale. Détails dans [SECURITY.md](../../SECURITY.md).

## Un problème ?

- **Le téléphone ne se connecte pas :** le téléphone et le PC sont-ils sur le même Wi-Fi ? Le mode Wi-Fi est-il activé dans les Réglages (puis enregistré et redémarré) ? Autorisez le port 8765 si le pare-feu Windows le demande. Ou utilisez Tailscale.
- **Un bouton ne fait rien :** essayez son bouton **Test** dans l'onglet Control Deck.
- **Téléphone perdu ?** Réglages → Connect phone → retirez-le, ou **Sign out ALL phones**.

## Contribuer et licence

Envie d'aider ? Lisez [CONTRIBUTING.md](../../CONTRIBUTING.md) (bonnes premières contributions : une carte, un modèle ou un logo d'application) et le [Code de conduite](../../CODE_OF_CONDUCT.md). Dockly est un logiciel libre sous [licence GPL-3.0](../../LICENSE).
