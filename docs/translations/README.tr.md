[English](../../README.md) · **Türkçe** · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Italiano](README.it.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [हिन्दी](README.hi.md) · [中文 (简体)](README.zh-CN.md) · [العربية](README.ar.md)

<p align="center"><img src="../img/logo-animated.svg" width="110" alt="Dockly"></p>

# Dockly: eski telefonunuzu bilgisayarınız için masa üstü panosuna ve kontrol paneline dönüştürün

<p align="center"><a href="https://dharma-09.github.io/dockly/"><img src="../img/social-preview.png" alt="Dockly" width="820"></a></p>

**Çekmecede duran eski bir telefonu masanıza koyun ve her şeyi tek bakışta görün: saat, hava durumu, çalan müzik, bilgisayarın işlemcisi ve belleği, Claude Code oturumlarınız ve GitHub pull request'leriniz. Büyük tuşlara dokunarak uygulama açın, pencere değiştirin, sesi ayarlayın, bilgisayarı kilitleyin veya uyutun.** Ücretsiz, hesap yok, ağınızdan hiçbir şey dışarı çıkmaz.

Ücretsiz bir Stream Deck alternatifi: bilgisayar için eski telefondan pano, Claude Code izleyicisi dahil.

> Bu kısa bir özettir. Tam belgeler İngilizce: [README](../../README.md) ve [Docs](https://dharma-09.github.io/dockly/docs.html). Çeviri hatası mı buldunuz? Pull request'ler memnuniyetle karşılanır.

## Kurulum (tek komut)

**Gerekenler:** [Python 3.10 veya üstü](https://www.python.org/downloads/) yüklü bir bilgisayar (Windows, macOS veya Linux) ve modern tarayıcılı bir telefon (iPhone/iPad'de iOS 15+, Android'de güncel Chrome). Hesap ve bulut gerekmez.

**Windows**: PowerShell'i açıp şunu yapıştırın:

```powershell
irm https://raw.githubusercontent.com/Dharma-09/dockly/main/install.ps1 | iex
```

**macOS / Linux**: bir terminal açıp şunu yapıştırın:

```sh
curl -fsSL https://raw.githubusercontent.com/Dharma-09/dockly/main/install.sh | sh
```

Bu komut Dockly'yi kullanıcınız için kurar (yönetici hakkı gerekmez), arka planda başlatır ve **Ayarlar sayfasını** `http://127.0.0.1:8766/settings/` adresinde açar.

Sonra Ayarlar'da:

1. **Görünümü seçin:** **Templates**'e basın, birini seçin (Desk, Entertainment, Coding, Claude Code, Productivity, System veya Gaming) ve **Save**'e basın.
2. **Telefonu bağlayın:** **Connect phone** sekmesini açın, **Allow phone over Wi-Fi**'ı açın, **Save & restart Dockly**'ye basın ve QR kodunu telefonun kamerasıyla okutun (aynı Wi-Fi). iPhone'da: Paylaş → **Ana Ekrana Ekle**. Android'de: bağlantıyı Chrome'da açıp **Uygulamayı yükle**'yi seçin.

## Neler var

| | |
|---|---|
| **Pano** | çevirmeli saat, canlı hava durumu gökyüzü, takvim, odak zamanlayıcısı, yapılacaklar listeleri |
| **100'den fazla kart** | saatler, odak ve alışkanlık araçları, zar ve oyunlar, animasyonlu arka planlar, bilgisayar verileri, oyun sayaçları |
| **Uygulama tuşları** | bir uygulamayı veya siteyi açmak ya da ona geçmek için dokunun; kısayollar, medya tuşları, kilitleme, uyku |
| **Şu an çalıyor** | Spotify, YouTube, VLC...: ilerleme, ses, çalma listeleri, üst üste dizilmiş birden çok oynatıcı |
| **Sistem izleyici** | her çekirdeğiyle işlemci, bellek, GPU, ağ, diskler ve en çok kaynak kullanan uygulamalar |
| **Claude Code kontrolü** | oturumları görün, konuşmaları okuyun, izin isteklerini telefondan onaylayın |
| **GitHub** | inceleme ve CI durumuyla açık pull request'ler |
| **Görünüm ve kontrol** | saydamlık ayarlı Liquid glass görünümü, sürükle-bırak yerleşim, telefon başına yetki (tam / yalnızca tuşlar / yalnızca görüntüleme) |
| **Pil dostu** | bulut yok; yalnızca değişen veriler gönderilir |

## Nerede çalışır

**Bilgisayar:** Windows 10/11 (en eksiksizi), macOS 12+, Linux (X11/Wayland). **Telefon:** iOS 15+ iPhone/iPad, Android 7+ (Chrome 88+) veya herhangi bir modern tarayıcı.

## Telefonu bağlama

| Yöntem | En uygun | Nasıl |
|---|---|---|
| **Wi-Fi** | En kolayı | Ayarlar → **Connect phone** → QR kodunu okutun |
| **Tailscale** | Her yerden (mobil veri, ofis Wi-Fi'ı) | [Tailscale](https://tailscale.com)'i bilgisayara ve telefona kurun, sonra aynı sekmedeki Tailscale bağlantısını veya QR'ını kullanın |
| **USB kablo (Android)** | Wi-Fi olmadan | USB hata ayıklamayı açın, kabloyu takın, `scripts\usb.ps1` çalıştırın |

Bir QR kodu yalnızca bir kez çalışır ve 10 dakika sonra geçersiz olur.

## Gizlilik

Her şey kendi bilgisayarınızda ve ağınızda çalışır: hesap yok, bulut yok, izleme yok. Telefonları yalnızca güvendiğiniz ağlarda eşleştirin veya Tailscale kullanın. Ayrıntılar [SECURITY.md](../../SECURITY.md) içinde.

## Sorun mu var?

- **Telefon bağlanmıyor:** telefon ve bilgisayar aynı Wi-Fi'da mı? Ayarlar'da Wi-Fi modu açık mı (sonra kaydedip yeniden başlatın)? Windows Güvenlik Duvarı sorarsa 8765 numaralı bağlantı noktasına izin verin. Ya da Tailscale kullanın.
- **Bir tuş hiçbir şey yapmıyor:** Control Deck sekmesindeki **Test** düğmesini deneyin.
- **Telefonu mu kaybettiniz?** Ayarlar → Connect phone → kaldırın veya **Sign out ALL phones**.

## Katkı ve lisans

Yardım etmek ister misiniz? [CONTRIBUTING.md](../../CONTRIBUTING.md) dosyasını (iyi ilk katkılar: yeni bir kart, şablon veya uygulama logosu) ve [Davranış Kuralları](../../CODE_OF_CONDUCT.md)'nı okuyun. Dockly, [GPL-3.0 Lisansı](../../LICENSE) altında özgür yazılımdır.
