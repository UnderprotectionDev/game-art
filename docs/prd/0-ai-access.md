# PRD 0 — AI erişim doğrulaması

## Amaç

Ürünün dayandığı AI yolunun çalıştığını kanıtlamak: GameArtCraft, kullanıcının Mac'teki kendi Codex oturumunu programdan çalıştırarak, API anahtarı olmadan GPT Image ile görsel üretebilmeli ve bu kullanım OpenAI kullanım koşullarına uygun olmalı. Bu doğrulama geçilmeden [MVP](1-mvp.md) geliştirmesine başlanmaz.

## Kapsam

- Codex'i programdan çalıştırma yolunun seçilmesi: `codex exec`, Codex SDK veya `codex app-server`.
- Seçilen yolla üç işlemin denenmesi: metinden görsel, referans görselden üretim ve prompt ile düzenleme.
- Hata durumlarının denenmesi: Codex kurulu değil, oturum kapalı, görsel aracı kullanılamıyor.
- Codex üzerinden erişilebilen kontrollerin belirlenmesi: kalite seviyesi, maske, çözünürlük, şeffaf arka plan, ara görseller, aday sayısı.
- MVP 2 için aynı istekte karakter ve poz görsellerini ayrı girdiler olarak dene. Gönderilen girdileri ve sonuçta şövalyenin ayırt edici özellikleriyle istenen pozun birlikte korunup korunmadığını kaydet. Çoklu referans deneyi MVP geçişini belirlemez.
- Denemeler geliştiricinin kendi ChatGPT hesabıyla yapılır.

## Geçiş koşulları

PRD 0, aşağıdakilerin hepsi sağlandığında geçilir:

- [ ] Seçilen yolla, API anahtarı olmadan, Git deposu olmayan sıradan bir klasöre okunabilir bir PNG üretilir.
- [ ] Aynı yolla referans görselden üretim ve prompt ile düzenleme çalışır.
- [ ] Oturum kapalıyken kullanıcı uygulanabilir bir hata mesajı ve yönlendirme görür.
- [ ] Seçilen yol ve Codex üzerinden erişilebilen kontrollerin listesi yazılı olarak kaydedilir.
- [ ] Bu kullanımın OpenAI kullanım koşullarına uygunluğu **olumlu** sonuçlanır. Olumsuz veya belirsiz sonuç, MVP'ye geçişi durdurur.

Dört aday ayrı isteklerle üretilebiliyorsa tek istekte birden fazla aday üretme desteği önkoşul değildir.

## Sonuç

- **Geçildi:** [MVP](1-mvp.md) geliştirmesine başlanır. Kaydedilen kontrol listesi MVP'deki yetenek listesinin (GEN-016) temelidir. Kalite seçimi, maskeli düzenleme ve aşamalı üretim gibi [MVP 2](2-mvp-2.md) özelliklerinin kabulü, burada doğrulanan desteğe bağlıdır.
- **Geçilemedi:** [B planı](open-decisions.md#risk) değerlendirilir. B planı seçilirse [yapay zekâ kararı](vision.md#yapay-zekâ) ile birlikte [Hesap ve Fiyat kararları](decisions.md) da değişir.

## Bilinen bulgular

- Codex CLI'ye ChatGPT hesabıyla giriş yapılabiliyor (`codex login`); API anahtarı gerekmiyor. [Kaynak](https://developers.openai.com/codex/auth)
- Codex'in yerleşik görsel aracı API anahtarı olmadan çalışıyor, ancak bazı oturumlarda kullanılamayabiliyor. Görsel üretimi genel Codex kullanım limitinden düşüyor. [Kaynak](https://learn.chatgpt.com/docs/image-generation)
- OpenAI'nin üçüncü taraf uygulamalar için sunduğu "Sign in with ChatGPT" yolu şu an görsel üretimini desteklemiyor. [Kaynak](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations)
- Codex'i MCP sunucusu olarak çalıştıran arayüz kaldırıldı. [Kaynak](https://developers.openai.com/codex/mcp-server)
- `codex exec`, Codex SDK ve `codex app-server` belgelenmiş programatik arayüzlerdir. [Kaynak](https://developers.openai.com/codex/noninteractive)
- GPT Image'ın en küçük çıktısı yaklaşık 655.360 pikseldir; 32×32 doğrudan üretilemez. Kalite seviyeleri vardır, şeffaf arka plan desteği önizlemededir, seed ve negatif prompt parametresi yoktur. [Kaynak](https://developers.openai.com/api/docs/guides/image-generation)
