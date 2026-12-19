[English](../../README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · **Español** · [Italiano](README.it.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [हिन्दी](README.hi.md) · [中文 (简体)](README.zh-CN.md) · [العربية](README.ar.md)

<p align="center"><img src="../img/logo-animated.svg" width="110" alt="Dockly"></p>

# Dockly: convierte un móvil viejo en un panel de escritorio y una consola de control para tu PC

<p align="center"><a href="https://dharma-09.github.io/dockly/"><img src="../img/social-preview.png" alt="Dockly" width="820"></a></p>

**Pon un móvil que ya no usas en tu escritorio y mira todo de un vistazo: la hora, el tiempo, lo que suena, la CPU y la memoria del PC, tus sesiones de Claude Code y tus pull requests de GitHub. Toca sus botones grandes para abrir apps, cambiar de ventana, subir el volumen o bloquear y suspender el PC.** Gratis, sin cuenta, nada sale de tu red.

Una alternativa gratuita a Stream Deck: un móvil viejo como panel para tu PC, con monitor de Claude Code incluido.

> Esta es una versión resumida. La documentación completa está en inglés: [README](../../README.md) y [Docs](https://dharma-09.github.io/dockly/docs.html). Si ves un error de traducción, los pull requests son bienvenidos.

## Instalación (un solo comando)

**Necesitas:** un PC (Windows, macOS o Linux) con [Python 3.10 o superior](https://www.python.org/downloads/) y un móvil con navegador moderno (iOS 15+ en iPhone/iPad, o un Chrome actual en Android). Sin cuenta ni nube.

**Windows**: abre PowerShell y pega:

```powershell
irm https://raw.githubusercontent.com/Dharma-09/dockly/main/install.ps1 | iex
```

**macOS / Linux**: abre una terminal y pega:

```sh
curl -fsSL https://raw.githubusercontent.com/Dharma-09/dockly/main/install.sh | sh
```

Esto instala Dockly para tu usuario (sin permisos de administrador), lo inicia en segundo plano y abre la **página de Ajustes** en `http://127.0.0.1:8766/settings/`.

Después, en Ajustes:

1. **Elige un aspecto:** pulsa **Templates**, elige una plantilla (Desk, Entertainment, Coding, Claude Code, Productivity, System o Gaming) y pulsa **Save**.
2. **Conecta el móvil:** abre la pestaña **Connect phone**, activa **Allow phone over Wi-Fi**, pulsa **Save & restart Dockly** y escanea el código QR con la cámara del móvil (misma Wi-Fi). En iPhone: Compartir → **Añadir a pantalla de inicio**. En Android: abre el enlace en Chrome y elige **Instalar app**.

## Qué incluye

| | |
|---|---|
| **Panel** | reloj flip, cielo del tiempo en vivo, calendario, temporizador de enfoque, listas |
| **Más de 100 tarjetas** | relojes, herramientas de enfoque y hábitos, dados y juegos, fondos animados, datos del PC, contadores para gaming |
| **Botones de apps** | toca para abrir o saltar a una app o web; atajos de teclado, teclas multimedia, bloqueo, suspensión |
| **Reproduciendo ahora** | Spotify, YouTube, VLC...: progreso, volumen, listas de reproducción, varios reproductores apilados |
| **Monitor del sistema** | CPU con cada núcleo, memoria, GPU, red, discos y las apps que más consumen |
| **Control de Claude Code** | ve las sesiones, lee las conversaciones y aprueba permisos desde el móvil |
| **GitHub** | pull requests abiertos con estado de revisión y CI |
| **Aspecto y control** | estilo Liquid glass con control de transparencia, diseño arrastrable y redimensionable, permisos por móvil (completo / solo botones / solo ver) |
| **Ligero con la batería** | sin nube; solo se envían los datos que cambian |

## Dónde funciona

**PC:** Windows 10/11 (el más completo), macOS 12+, Linux (X11/Wayland). **Móvil:** iPhone/iPad con iOS 15+, Android 7+ (Chrome 88+) o cualquier navegador moderno.

## Conectar el móvil

| Forma | Ideal para | Cómo |
|---|---|---|
| **Wi-Fi** | Lo más fácil | Ajustes → **Connect phone** → escanea el QR |
| **Tailscale** | Desde cualquier sitio (datos móviles, Wi-Fi de la oficina) | Instala [Tailscale](https://tailscale.com) en el PC y el móvil y usa el enlace o QR de Tailscale en la misma pestaña |
| **Cable USB (Android)** | Sin Wi-Fi | Activa la depuración USB, conecta el cable y ejecuta `scripts\usb.ps1` |

Un código QR sirve una vez y caduca a los 10 minutos.

## Privacidad

Todo se ejecuta en tu propio PC y tu red: sin cuenta, sin nube, sin seguimiento. Empareja móviles solo en redes de confianza o usa Tailscale. Más detalles en [SECURITY.md](../../SECURITY.md).

## ¿Problemas?

- **El móvil no conecta:** ¿están el móvil y el PC en la misma Wi-Fi? ¿Está activado el modo Wi-Fi en Ajustes (y guardado y reiniciado)? Permite el puerto 8765 si el Firewall de Windows lo pide. O usa Tailscale.
- **Un botón no hace nada:** prueba su botón **Test** en la pestaña Control Deck.
- **¿Perdiste un móvil?** Ajustes → Connect phone → quítalo, o **Sign out ALL phones**.

## Contribuir y licencia

¿Quieres ayudar? Lee [CONTRIBUTING.md](../../CONTRIBUTING.md) (buenas primeras contribuciones: una tarjeta, una plantilla o un logo de app) y el [Código de conducta](../../CODE_OF_CONDUCT.md). Dockly es software libre bajo la [licencia GPL-3.0](../../LICENSE).
