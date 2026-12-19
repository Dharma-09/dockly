[English](../../README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Italiano](README.it.md) · **Português (Brasil)** · [Русский](README.ru.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [हिन्दी](README.hi.md) · [中文 (简体)](README.zh-CN.md) · [العربية](README.ar.md)

<p align="center"><img src="../img/logo-animated.svg" width="110" alt="Dockly"></p>

# Dockly: transforme um celular velho em painel de mesa e central de controle para o seu PC

<p align="center"><a href="https://dharma-09.github.io/dockly/"><img src="../img/social-preview.png" alt="Dockly" width="820"></a></p>

**Coloque um celular parado na gaveta em cima da mesa e veja tudo de relance: a hora, o clima, o que está tocando, a CPU e a memória do PC, suas sessões do Claude Code e seus pull requests do GitHub. Toque nos botões grandes para abrir apps, trocar de janela, ajustar o volume, bloquear ou suspender o PC.** Grátis, sem conta, nada sai da sua rede.

Uma alternativa gratuita ao Stream Deck: um celular velho como painel do PC, com monitor do Claude Code embutido.

> Esta é uma versão resumida. A documentação completa está em inglês: [README](../../README.md) e [Docs](https://dharma-09.github.io/dockly/docs.html). Achou um erro de tradução? Pull requests são bem-vindos.

## Instalação (um comando)

**Você precisa de:** um PC (Windows, macOS ou Linux) com [Python 3.10 ou mais novo](https://www.python.org/downloads/) e um celular com navegador moderno (iOS 15+ no iPhone/iPad, ou um Chrome atual no Android). Sem conta e sem nuvem.

**Windows**: abra o PowerShell e cole:

```powershell
irm https://raw.githubusercontent.com/Dharma-09/dockly/main/install.ps1 | iex
```

**macOS / Linux**: abra um terminal e cole:

```sh
curl -fsSL https://raw.githubusercontent.com/Dharma-09/dockly/main/install.sh | sh
```

Isso instala o Dockly para o seu usuário (sem direitos de administrador), inicia em segundo plano e abre a **página de Configurações** em `http://127.0.0.1:8766/settings/`.

Depois, nas Configurações:

1. **Escolha um visual:** toque em **Templates**, escolha um (Desk, Entertainment, Coding, Claude Code, Productivity, System ou Gaming) e toque em **Save**.
2. **Conecte o celular:** abra a aba **Connect phone**, ative **Allow phone over Wi-Fi**, toque em **Save & restart Dockly** e escaneie o QR code com a câmera do celular (mesmo Wi-Fi). No iPhone: Compartilhar → **Adicionar à Tela de Início**. No Android: abra o link no Chrome e escolha **Instalar app**.

## O que você recebe

| | |
|---|---|
| **Painel** | relógio flip, céu do clima ao vivo, calendário, timer de foco, listas de tarefas |
| **Mais de 100 cartões** | relógios, ferramentas de foco e hábitos, dados e jogos, fundos animados, dados do PC, contadores para games |
| **Botões de apps** | toque para abrir ou ir até um app ou site; atalhos de teclado, teclas de mídia, bloqueio, suspensão |
| **Tocando agora** | Spotify, YouTube, VLC...: progresso, volume, playlists, vários players empilhados |
| **Monitor do sistema** | CPU com cada núcleo, memória, GPU, rede, discos e os apps que mais consomem |
| **Controle do Claude Code** | veja as sessões, leia as conversas e aprove pedidos de permissão pelo celular |
| **GitHub** | pull requests abertos com status de revisão e CI |
| **Visual e controle** | estilo Liquid glass com controle de transparência, layout de arrastar e redimensionar, permissões por celular (total / só botões / só ver) |
| **Leve com a bateria** | sem nuvem; só os dados que mudam são enviados |

## Onde funciona

**PC:** Windows 10/11 (o mais completo), macOS 12+, Linux (X11/Wayland). **Celular:** iPhone/iPad com iOS 15+, Android 7+ (Chrome 88+) ou qualquer navegador moderno.

## Conectar o celular

| Jeito | Melhor para | Como |
|---|---|---|
| **Wi-Fi** | O mais fácil | Configurações → **Connect phone** → escaneie o QR code |
| **Tailscale** | De qualquer lugar (dados móveis, Wi-Fi do trabalho) | Instale o [Tailscale](https://tailscale.com) no PC e no celular e use o link ou QR do Tailscale na mesma aba |
| **Cabo USB (Android)** | Sem Wi-Fi | Ative a depuração USB, conecte o cabo e execute `scripts\usb.ps1` |

Um QR code funciona uma vez e expira em 10 minutos.

## Privacidade

Tudo roda no seu próprio PC e na sua rede: sem conta, sem nuvem, sem rastreamento. Pareie celulares apenas em redes de confiança ou use o Tailscale. Detalhes em [SECURITY.md](../../SECURITY.md).

## Problemas?

- **O celular não conecta:** o celular e o PC estão no mesmo Wi-Fi? O modo Wi-Fi está ligado nas Configurações (depois salve e reinicie)? Libere a porta 8765 se o Firewall do Windows perguntar. Ou use o Tailscale.
- **Um botão não faz nada:** tente o botão **Test** dele na aba Control Deck.
- **Perdeu um celular?** Configurações → Connect phone → remova-o, ou **Sign out ALL phones**.

## Contribuir e licença

Quer ajudar? Leia o [CONTRIBUTING.md](../../CONTRIBUTING.md) (boas primeiras contribuições: um cartão, um template ou um logo de app) e o [Código de Conduta](../../CODE_OF_CONDUCT.md). O Dockly é software livre sob a [licença GPL-3.0](../../LICENSE).
