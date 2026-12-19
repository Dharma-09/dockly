[English](../../README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Italiano](README.it.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · **한국어** · [हिन्दी](README.hi.md) · [中文 (简体)](README.zh-CN.md) · [العربية](README.ar.md)

<p align="center"><img src="../img/logo-animated.svg" width="110" alt="Dockly"></p>

# Dockly: 안 쓰는 휴대폰을 PC용 데스크 대시보드이자 컨트롤 덱으로

<p align="center"><a href="https://dharma-09.github.io/dockly/"><img src="../img/social-preview.png" alt="Dockly" width="820"></a></p>

**서랍 속 휴대폰을 책상에 올려 두면 시간, 날씨, 지금 재생 중인 음악, PC의 CPU와 메모리, Claude Code 세션, GitHub 풀 리퀘스트를 한눈에 볼 수 있습니다. 큰 버튼을 눌러 앱을 열고, 창을 전환하고, 볼륨을 조절하고, PC를 잠그거나 절전 모드로 보낼 수도 있습니다.** 무료이며 계정이 필요 없고, 데이터는 내 네트워크 밖으로 나가지 않습니다.

무료 Stream Deck 대안: 오래된 휴대폰을 PC 대시보드로, Claude Code 모니터 포함.

> 이 문서는 요약본입니다. 전체 문서는 영어로 제공됩니다: [README](../../README.md), [Docs](https://dharma-09.github.io/dockly/docs.html). 번역 오류를 발견하면 풀 리퀘스트를 환영합니다.

## 설치 (명령어 한 줄)

**필요한 것:** [Python 3.10 이상](https://www.python.org/downloads/)이 설치된 PC(Windows, macOS, Linux)와 최신 브라우저가 있는 휴대폰(iPhone/iPad는 iOS 15 이상, Android는 최신 Chrome). 계정도 클라우드도 필요 없습니다.

**Windows**: PowerShell을 열고 다음을 붙여넣으세요:

```powershell
irm https://raw.githubusercontent.com/Dharma-09/dockly/main/install.ps1 | iex
```

**macOS / Linux**: 터미널을 열고 다음을 붙여넣으세요:

```sh
curl -fsSL https://raw.githubusercontent.com/Dharma-09/dockly/main/install.sh | sh
```

현재 사용자용으로 Dockly를 설치하고(관리자 권한 불필요), 백그라운드에서 실행한 뒤 `http://127.0.0.1:8766/settings/` 에서 **설정 페이지**를 엽니다.

그다음 설정에서:

1. **디자인 고르기:** **Templates**를 누르고 템플릿(Desk, Entertainment, Coding, Claude Code, Productivity, System, Gaming)을 선택한 뒤 **Save**를 누르세요.
2. **휴대폰 연결:** **Connect phone** 탭을 열고 **Allow phone over Wi-Fi**를 켠 다음 **Save & restart Dockly**를 누르고 휴대폰 카메라로 QR 코드를 스캔하세요(같은 Wi-Fi). iPhone은 공유 → **홈 화면에 추가**, Android는 Chrome에서 링크를 열고 **앱 설치**를 선택하세요.

## 제공 기능

| | |
|---|---|
| **대시보드** | 플립 시계, 실시간 날씨 하늘, 캘린더, 집중 타이머, 체크리스트 |
| **100개가 넘는 카드** | 시계, 집중과 습관 도구, 주사위와 게임, 애니메이션 배경, PC 상태, 게임용 카운터 |
| **앱 버튼** | 탭해서 앱이나 웹사이트를 열거나 전환; 단축키, 미디어 키, 잠금, 절전 |
| **지금 재생 중** | Spotify, YouTube, VLC 등: 진행률, 볼륨, 재생목록, 여러 플레이어 겹쳐 보기 |
| **시스템 모니터** | 코어별 CPU, 메모리, GPU, 네트워크, 디스크, 자원을 많이 쓰는 앱 |
| **Claude Code 제어** | 세션 확인, 대화 읽기, 휴대폰에서 권한 요청 승인 |
| **GitHub** | 리뷰와 CI 상태가 표시되는 열린 풀 리퀘스트 |
| **디자인과 제어** | 투명도 슬라이더가 있는 Liquid glass, 끌어서 크기를 바꾸는 레이아웃, 휴대폰별 권한(전체 / 버튼만 / 보기만) |
| **배터리 절약** | 클라우드 없음; 바뀐 데이터만 전송 |

## 지원 환경

**PC:** Windows 10/11(가장 완성도 높음), macOS 12+, Linux(X11/Wayland). **휴대폰:** iOS 15+ iPhone/iPad, Android 7+(Chrome 88+) 또는 최신 브라우저.

## 휴대폰 연결

| 방법 | 적합한 경우 | 방법 설명 |
|---|---|---|
| **Wi-Fi** | 가장 쉬움 | 설정 → **Connect phone** → QR 코드 스캔 |
| **Tailscale** | 어디서나(모바일 데이터, 회사 Wi-Fi) | PC와 휴대폰에 [Tailscale](https://tailscale.com)을 설치한 뒤 같은 탭의 Tailscale 링크나 QR 사용 |
| **USB 케이블(Android)** | Wi-Fi 없이 | USB 디버깅을 켜고 케이블을 연결한 뒤 `scripts\usb.ps1` 실행 |

QR 코드는 한 번만 사용할 수 있고 10분 뒤 만료됩니다.

## 개인정보 보호

모든 것이 내 PC와 내 네트워크에서 실행됩니다. 계정, 클라우드, 추적이 없습니다. 휴대폰은 신뢰할 수 있는 네트워크에서만 페어링하거나 Tailscale을 사용하세요. 자세한 내용은 [SECURITY.md](../../SECURITY.md)를 보세요.

## 문제가 있나요?

- **휴대폰이 연결되지 않아요:** 휴대폰과 PC가 같은 Wi-Fi인가요? 설정에서 Wi-Fi 모드가 켜져 있나요(저장 후 재시작)? Windows 방화벽이 물으면 8765 포트를 허용하세요. 또는 Tailscale을 사용하세요.
- **버튼이 아무 반응이 없어요:** Control Deck 탭에서 해당 버튼의 **Test**를 눌러 보세요.
- **휴대폰을 잃어버렸어요:** 설정 → Connect phone → 해당 휴대폰 제거, 또는 **Sign out ALL phones**.

## 기여와 라이선스

도움을 주고 싶으신가요? [CONTRIBUTING.md](../../CONTRIBUTING.md)(첫 기여로 좋은 것: 카드, 템플릿, 앱 로고)와 [행동 강령](../../CODE_OF_CONDUCT.md)을 읽어 보세요. Dockly는 [GPL-3.0 라이선스](../../LICENSE)의 자유 소프트웨어입니다.
