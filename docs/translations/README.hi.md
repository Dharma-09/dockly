[English](../../README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Italiano](README.it.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · **हिन्दी** · [中文 (简体)](README.zh-CN.md) · [العربية](README.ar.md)

<p align="center"><img src="../img/logo-animated.svg" width="110" alt="Dockly"></p>

# Dockly: अपने पुराने फ़ोन को PC का डेस्क डैशबोर्ड और कंट्रोल डेक बनाइए

<p align="center"><a href="https://dharma-09.github.io/dockly/"><img src="../img/social-preview.png" alt="Dockly" width="820"></a></p>

**एक बेकार पड़ा फ़ोन डेस्क पर रखिए और सब कुछ एक नज़र में देखिए: समय, मौसम, अभी क्या बज रहा है, PC का CPU और मेमोरी, Claude Code सेशन और GitHub pull request। बड़े बटन दबाकर ऐप खोलिए, विंडो बदलिए, वॉल्यूम कंट्रोल कीजिए, PC को लॉक या स्लीप कीजिए।** मुफ़्त, कोई अकाउंट नहीं, आपके नेटवर्क से कुछ बाहर नहीं जाता।

Stream Deck का मुफ़्त विकल्प: PC के लिए पुराने फ़ोन का डैशबोर्ड, जिसमें Claude Code मॉनिटर भी है।

> यह संक्षिप्त अनुवाद है। पूरा दस्तावेज़ अंग्रेज़ी में है: [README](../../README.md) और [Docs](https://dharma-09.github.io/dockly/docs.html)। अनुवाद में ग़लती मिले तो pull request का स्वागत है।

## इंस्टॉल (एक कमांड)

**ज़रूरत:** [Python 3.10 या नया](https://www.python.org/downloads/) वाला PC (Windows, macOS या Linux) और आधुनिक ब्राउज़र वाला फ़ोन (iPhone/iPad में iOS 15+, या Android में नया Chrome)। कोई अकाउंट या क्लाउड नहीं।

**Windows**: PowerShell खोलिए और यह पेस्ट कीजिए:

```powershell
irm https://raw.githubusercontent.com/Dharma-09/dockly/main/install.ps1 | iex
```

**macOS / Linux**: टर्मिनल खोलिए और यह पेस्ट कीजिए:

```sh
curl -fsSL https://raw.githubusercontent.com/Dharma-09/dockly/main/install.sh | sh
```

यह Dockly को आपके यूज़र के लिए इंस्टॉल करता है (एडमिन अधिकार नहीं चाहिए), बैकग्राउंड में चालू करता है और `http://127.0.0.1:8766/settings/` पर **Settings पेज** खोलता है।

फिर Settings में:

1. **लुक चुनिए:** **Templates** दबाइए, एक चुनिए (Desk, Entertainment, Coding, Claude Code, Productivity, System या Gaming) और **Save** दबाइए।
2. **फ़ोन जोड़िए:** **Connect phone** टैब खोलिए, **Allow phone over Wi-Fi** चालू कीजिए, **Save & restart Dockly** दबाइए और फ़ोन के कैमरे से QR कोड स्कैन कीजिए (वही Wi-Fi)। iPhone पर Share → **Add to Home Screen**; Android पर Chrome में लिंक खोलकर **Install app** चुनिए।

## आपको क्या मिलता है

| | |
|---|---|
| **डैशबोर्ड** | फ़्लिप क्लॉक, लाइव मौसम आसमान, कैलेंडर, फ़ोकस टाइमर, चेकलिस्ट |
| **100 से ज़्यादा कार्ड** | घड़ियाँ, फ़ोकस और आदत के टूल, पासा और खेल, एनिमेटेड बैकग्राउंड, PC के आँकड़े, गेमिंग ट्रैकर |
| **ऐप बटन** | ऐप या वेबसाइट खोलने या उस पर जाने के लिए टैप कीजिए; हॉटकी, मीडिया कीज़, लॉक, स्लीप |
| **अभी क्या बज रहा है** | Spotify, YouTube, VLC...: प्रोग्रेस, वॉल्यूम, प्लेलिस्ट, एक साथ कई प्लेयर |
| **सिस्टम मॉनिटर** | हर कोर के साथ CPU, मेमोरी, GPU, नेटवर्क, डिस्क, सबसे ज़्यादा चलने वाले ऐप |
| **Claude Code कंट्रोल** | सेशन देखिए, बातचीत पढ़िए, फ़ोन से permission अनुरोध मंज़ूर कीजिए |
| **GitHub** | खुले pull request, रिव्यू और CI स्थिति के साथ |
| **लुक और कंट्रोल** | ट्रांसपेरेंसी स्लाइडर वाला Liquid glass लुक, ड्रैग और रीसाइज़ वाला लेआउट, हर फ़ोन की अलग अनुमति (Full / सिर्फ़ बटन / सिर्फ़ देखना) |
| **बैटरी पर हल्का** | कोई क्लाउड नहीं, सिर्फ़ बदला हुआ डेटा भेजा जाता है |

## कहाँ चलता है

**PC:** Windows 10/11 (सबसे पूरा), macOS 12+, Linux (X11/Wayland)। **फ़ोन:** iPhone/iPad iOS 15+, Android 7+ (Chrome 88+), या कोई भी आधुनिक ब्राउज़र।

## फ़ोन कैसे जोड़ें

| तरीका | किसके लिए | कैसे |
|---|---|---|
| **Wi-Fi** | सबसे आसान | Settings → **Connect phone** → QR कोड स्कैन कीजिए |
| **Tailscale** | कहीं से भी (मोबाइल डेटा, ऑफ़िस Wi-Fi) | PC और फ़ोन दोनों पर [Tailscale](https://tailscale.com) लगाइए, फिर उसी टैब का Tailscale लिंक या QR इस्तेमाल कीजिए |
| **USB केबल (Android)** | बिना Wi-Fi | USB debugging चालू कीजिए, केबल लगाइए, `scripts\usb.ps1` चलाइए |

QR कोड एक बार चलता है और 10 मिनट में ख़त्म हो जाता है।

## प्राइवेसी

सब कुछ आपके अपने PC और नेटवर्क पर चलता है: कोई अकाउंट नहीं, कोई क्लाउड नहीं, कोई ट्रैकिंग नहीं। सिर्फ़ उन्हीं नेटवर्क पर फ़ोन जोड़िए जिन पर आपको भरोसा हो, या Tailscale इस्तेमाल कीजिए। ब्योरा [SECURITY.md](../../SECURITY.md) में।

## दिक़्क़त?

- **फ़ोन कनेक्ट नहीं होता:** क्या फ़ोन और PC एक ही Wi-Fi पर हैं? क्या Settings में Wi-Fi मोड चालू है (फिर Save और restart)? Windows Firewall पूछे तो पोर्ट 8765 की अनुमति दीजिए। या Tailscale इस्तेमाल कीजिए।
- **बटन कुछ नहीं करता:** Control Deck टैब में उसका **Test** बटन आज़माइए।
- **फ़ोन खो गया?** Settings → Connect phone → उसे हटाइए, या **Sign out ALL phones**।

## योगदान और लाइसेंस

मदद करना चाहते हैं? [CONTRIBUTING.md](../../CONTRIBUTING.md) पढ़िए (नया कार्ड, टेम्पलेट या ऐप लोगो अच्छी शुरुआत है) और [आचार संहिता](../../CODE_OF_CONDUCT.md)। Dockly [GPL-3.0 लाइसेंस](../../LICENSE) के तहत मुफ़्त सॉफ़्टवेयर है।
