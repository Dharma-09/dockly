[English](../../README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Italiano](README.it.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md) · **日本語** · [한국어](README.ko.md) · [हिन्दी](README.hi.md) · [中文 (简体)](README.zh-CN.md) · [العربية](README.ar.md)

<p align="center"><img src="../img/logo-animated.svg" width="110" alt="Dockly"></p>

# Dockly: 使わなくなったスマホを、PC用のデスクダッシュボード兼コントロールデッキに

<p align="center"><a href="https://dharma-09.github.io/dockly/"><img src="../img/social-preview.png" alt="Dockly" width="820"></a></p>

**引き出しで眠っているスマホをデスクに置けば、時刻、天気、再生中の曲、PCのCPUとメモリ、Claude Codeのセッション、GitHubのプルリクエストが一目でわかります。大きなボタンをタップして、アプリを開く、ウィンドウを切り替える、音量を調整する、PCをロックやスリープにする、といった操作もできます。** 無料、アカウント不要、データはネットワークの外に出ません。

無料のStream Deck代替: 古いスマホをPCのダッシュボードにします。Claude Codeモニター付き。

> これは要約版です。完全なドキュメントは英語です: [README](../../README.md)、[Docs](https://dharma-09.github.io/dockly/docs.html)。翻訳の誤りを見つけたら、プルリクエストを歓迎します。

## インストール(コマンド1つ)

**必要なもの:** [Python 3.10以降](https://www.python.org/downloads/)が入ったPC(Windows、macOS、Linux)と、最新ブラウザを備えたスマホ(iPhone/iPadはiOS 15以降、Androidは最新のChrome)。アカウントもクラウドも不要です。

**Windows**: PowerShellを開いて次を貼り付けます:

```powershell
irm https://raw.githubusercontent.com/Dharma-09/dockly/main/install.ps1 | iex
```

**macOS / Linux**: ターミナルを開いて次を貼り付けます:

```sh
curl -fsSL https://raw.githubusercontent.com/Dharma-09/dockly/main/install.sh | sh
```

ユーザー用にDocklyをインストールし(管理者権限は不要)、バックグラウンドで起動して、`http://127.0.0.1:8766/settings/` の**設定ページ**を開きます。

続いて設定で:

1. **見た目を選ぶ:** **Templates** を押し、テンプレート(Desk、Entertainment、Coding、Claude Code、Productivity、System、Gaming)を選んで **Save** を押します。
2. **スマホをつなぐ:** **Connect phone** タブを開き、**Allow phone over Wi-Fi** をオンにして **Save & restart Dockly** を押し、スマホのカメラでQRコードを読み取ります(同じWi-Fi)。iPhoneは共有 → **ホーム画面に追加**。AndroidはChromeでリンクを開き、**アプリをインストール**を選びます。

## できること

| | |
|---|---|
| **ダッシュボード** | フリップ時計、ライブの天気、カレンダー、集中タイマー、チェックリスト |
| **100種類以上のカード** | 時計、集中や習慣のツール、サイコロやゲーム、アニメーション背景、PCの状態、ゲーム用カウンター |
| **アプリボタン** | タップしてアプリやサイトを開く、または切り替える。ホットキー、メディアキー、ロック、スリープ |
| **再生中** | Spotify、YouTube、VLCなど。進行状況、音量、プレイリスト、複数プレーヤーの重ね表示 |
| **システムモニター** | コアごとのCPU、メモリ、GPU、ネットワーク、ディスク、負荷の高いアプリ |
| **Claude Codeの操作** | セッションの確認、会話の閲覧、権限リクエストのスマホからの承認 |
| **GitHub** | レビューとCIの状態つきの未マージのプルリクエスト |
| **見た目と権限** | 透明度スライダー付きのLiquid glass、ドラッグとリサイズで作るレイアウト、スマホごとの権限(フル / ボタンのみ / 表示のみ) |
| **バッテリーにやさしい** | クラウドなし。変化したデータだけを送信 |

## 対応環境

**PC:** Windows 10/11(最も充実)、macOS 12以降、Linux(X11/Wayland)。**スマホ:** iOS 15以降のiPhone/iPad、Android 7以降(Chrome 88以降)、または最新のブラウザ。

## スマホの接続方法

| 方法 | 向いている場面 | 手順 |
|---|---|---|
| **Wi-Fi** | いちばん簡単 | 設定 → **Connect phone** → QRコードを読み取る |
| **Tailscale** | どこからでも(モバイル回線、会社のWi-Fi) | PCとスマホに[Tailscale](https://tailscale.com)を入れ、同じタブのTailscaleリンクまたはQRを使う |
| **USBケーブル(Android)** | Wi-Fiなしで | USBデバッグをオンにしてケーブルを接続し、`scripts\usb.ps1` を実行 |

QRコードは1回だけ使え、10分で期限切れになります。

## プライバシー

すべてあなたのPCとネットワーク内で動きます。アカウントなし、クラウドなし、トラッキングなし。スマホのペアリングは信頼できるネットワークでのみ行うか、Tailscaleを使ってください。詳しくは [SECURITY.md](../../SECURITY.md) をご覧ください。

## 困ったときは

- **スマホがつながらない:** スマホとPCは同じWi-Fiですか? 設定でWi-Fiモードはオンですか(保存して再起動も)? Windowsファイアウォールが尋ねたらポート8765を許可してください。またはTailscaleを使ってください。
- **ボタンが反応しない:** Control Deckタブでそのボタンの **Test** を試してください。
- **スマホをなくした:** 設定 → Connect phone → 削除、または **Sign out ALL phones**。

## コントリビュートとライセンス

協力したい方は [CONTRIBUTING.md](../../CONTRIBUTING.md)(最初の貢献におすすめ: カード、テンプレート、アプリのロゴ)と[行動規範](../../CODE_OF_CONDUCT.md)をお読みください。Docklyは[GPL-3.0ライセンス](../../LICENSE)のフリーソフトウェアです。
