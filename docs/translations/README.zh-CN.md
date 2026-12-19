[English](../../README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Italiano](README.it.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [हिन्दी](README.hi.md) · **中文 (简体)** · [العربية](README.ar.md)

<p align="center"><img src="../img/logo-animated.svg" width="110" alt="Dockly"></p>

# Dockly:把旧手机变成电脑的桌面仪表盘和控制台

<p align="center"><a href="https://dharma-09.github.io/dockly/"><img src="../img/social-preview.png" alt="Dockly" width="820"></a></p>

**把闲置的旧手机放在桌上,一眼就能看到时间、天气、正在播放的音乐、电脑的 CPU 和内存、Claude Code 会话以及 GitHub 拉取请求。点按大按钮即可打开应用、切换窗口、调节音量,或锁定、休眠电脑。** 免费、无需账号,数据不会离开你的网络。

免费的 Stream Deck 替代品:把旧手机变成电脑仪表盘,内置 Claude Code 监视器。

> 这是精简版。完整文档为英文:[README](../../README.md) 和 [Docs](https://dharma-09.github.io/dockly/docs.html)。发现翻译错误?欢迎提交 pull request。

## 安装(一条命令)

**你需要:** 一台装有 [Python 3.10 或更高版本](https://www.python.org/downloads/) 的电脑(Windows、macOS 或 Linux),以及一部带现代浏览器的手机(iPhone/iPad 需 iOS 15 以上,安卓需较新的 Chrome)。无需账号,无需云服务。

**Windows**:打开 PowerShell,粘贴:

```powershell
irm https://raw.githubusercontent.com/Dharma-09/dockly/main/install.ps1 | iex
```

**macOS / Linux**:打开终端,粘贴:

```sh
curl -fsSL https://raw.githubusercontent.com/Dharma-09/dockly/main/install.sh | sh
```

这会为当前用户安装 Dockly(无需管理员权限),在后台启动它,并在 `http://127.0.0.1:8766/settings/` 打开**设置页面**。

然后在设置中:

1. **选择外观:** 点击 **Templates**,选一个模板(Desk、Entertainment、Coding、Claude Code、Productivity、System 或 Gaming),再点 **Save**。
2. **连接手机:** 打开 **Connect phone** 标签页,开启 **Allow phone over Wi-Fi**,点击 **Save & restart Dockly**,然后用手机相机扫描二维码(同一 Wi-Fi)。iPhone:分享 → **添加到主屏幕**。安卓:在 Chrome 中打开链接并选择**安装应用**。

## 功能一览

| | |
|---|---|
| **仪表盘** | 翻页时钟、实时天气天空、日历、专注计时器、清单 |
| **100 多种卡片** | 时钟、专注与习惯工具、骰子与小游戏、动态背景、电脑状态、游戏计数器 |
| **应用按钮** | 点按即可打开或跳转到应用或网站;热键、媒体键、锁定、休眠 |
| **正在播放** | Spotify、YouTube、VLC 等:进度、音量、播放列表、多个播放器叠放 |
| **系统监视器** | 每个核心的 CPU、内存、GPU、网络、磁盘以及最耗资源的应用 |
| **Claude Code 控制** | 查看会话、阅读对话,并在手机上批准权限请求 |
| **GitHub** | 显示评审和 CI 状态的未合并拉取请求 |
| **外观与权限** | 带透明度滑块的 Liquid glass 外观、可拖动缩放的布局、按手机分配权限(完全 / 仅按钮 / 仅查看) |
| **省电** | 无云端;只发送发生变化的数据 |

## 支持的设备

**电脑:** Windows 10/11(功能最完整)、macOS 12+、Linux(X11/Wayland)。**手机:** iOS 15+ 的 iPhone/iPad、Android 7+(Chrome 88+),或任何现代浏览器。

## 连接手机

| 方式 | 适合 | 怎么做 |
|---|---|---|
| **Wi-Fi** | 最简单 | 设置 → **Connect phone** → 扫描二维码 |
| **Tailscale** | 随时随地(移动数据、办公室 Wi-Fi) | 在电脑和手机上安装 [Tailscale](https://tailscale.com),然后使用同一标签页中的 Tailscale 链接或二维码 |
| **USB 数据线(安卓)** | 完全不用 Wi-Fi | 打开 USB 调试,插上数据线,运行 `scripts\usb.ps1` |

二维码只能使用一次,10 分钟后失效。

## 隐私

一切都在你自己的电脑和网络上运行:无账号、无云端、无跟踪。请只在可信网络中配对手机,或使用 Tailscale。详情见 [SECURITY.md](../../SECURITY.md)。

## 遇到问题?

- **手机连不上:** 手机和电脑在同一个 Wi-Fi 吗?设置里的 Wi-Fi 模式开了吗(然后保存并重启)?如果 Windows 防火墙询问,请允许 8765 端口。或者改用 Tailscale。
- **按钮没反应:** 在 Control Deck 标签页里试试它的 **Test** 按钮。
- **手机丢了?** 设置 → Connect phone → 移除它,或点 **Sign out ALL phones**。

## 参与贡献与许可证

想帮忙?请阅读 [CONTRIBUTING.md](../../CONTRIBUTING.md)(适合入门的贡献:新卡片、模板或应用图标)和[行为准则](../../CODE_OF_CONDUCT.md)。Dockly 是遵循 [GPL-3.0 许可证](../../LICENSE)的自由软件。
