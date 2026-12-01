# 01 — Codex Image Access Validation

## Problem Statement

Ürün kararı gerçek oturumdaki teknik ve kullanım koşullarına ilişkin kanıta bağlı.

## Solution

Mac’te geliştiricinin kendi ChatGPT oturumuyla, API anahtarı olmadan GPT Image üretiminin programatik yolla çalıştığı ve kullanımın OpenAI koşullarına uygun olduğu doğrulanır. Tüm geçiş koşulları sağlanmadan MVP başlamaz; olumsuz veya belirsiz sonuçta B planı değerlendirilir, henüz seçilmez.

## User Stories

1. Geliştirici olarak Mac’imde sıradan bir klasöre PNG üretmek istiyorum. Böylece erişim yolunu çalışan bir dosyayla seçebilirim.
2. Geliştirici olarak aynı yolda referans ve düzenleme denemek istiyorum. Böylece üç işlemin birlikte desteklendiğini görebilirim.
3. Geliştirici olarak erişim hatalarının nedenini görmek istiyorum. Böylece uygun düzeltmeyi uygulayabilirim.
4. Geliştirici olarak her kontrolün deney sonucunu kaydetmek istiyorum. Böylece MVP’de sunulabilecek seçenekleri belirleyebilirim.
5. Geliştirici olarak oturumun bu kullanımına ilişkin koşulları değerlendirmek istiyorum. Böylece uygunluk kararını gerekçelendirebilirim.
6. Geliştirici olarak teknik kanıtları uygunluk kararıyla birlikte incelemek istiyorum. Böylece MVP’ye başlanıp başlanamayacağına karar verebilirim.

## Implementation Decisions

Bu faz PRD 0 doğrulama kapsamındadır.

### Select a Programmatic Interface and Generate a PNG from Text

Geliştiricinin mevcut Mac Codex oturumu kullanılır; uygun programatik arayüz deneyle belirlenir ve dosya gerçek PNG olarak yeniden okunur.

exec, SDK veya app-server arasından seçilen yolla Git deposu olmayan sıradan bir klasöre okunabilir PNG üretilir.

### Generate from a Reference and Edit with a Prompt

Metin üretiminden bağımsız olarak bir görsel girdiyle yeni bir sonuç alınır, ardından doğal dille mevcut görsel değiştirilir; aynı erişim yolu kullanılmalıdır.

Aynı yolla referans görselden üretim ve prompt ile düzenleme çalışır.

### Explain Codex Access Failures

Eksik kurulum, kapalı oturum ve görsel aracının bulunmaması ayrı ayrı görülür; sorunlu durumda üretim başarısı varsayılmaz.

Codex kurulu değilken, oturum kapalıyken veya görsel aracı yokken kullanıcı uygulanabilir yönlendirme görür.

### Record Supported Image Controls

Deneyde erişilebilen her kontrol gerçekten kullanılabilirliğiyle kaydedilir; bu kayıt sonraki ürün yetenek listesinin dayanağıdır.

Seçilen yol ile kalite, maske, çözünürlük, saydamlık, ara görsel ve aday sayısı desteği ayrı ayrı yazılı kaydedilir; dört adayın ayrı isteklerle üretilebilmesi yeterlidir.

### Assess Compliance with the Terms of Use

Üçüncü taraf uygulamanın geliştiricinin ChatGPT oturumunu programatik olarak kullanması, geçerli OpenAI kullanım koşulları açısından değerlendirilir.

İncelenen koşullar ve kararın gerekçesi kaydedilir. Sonuç olumlu, olumsuz veya belirsiz olarak belirtilir.

### Record the MVP Go or No-Go Decision

Her deneme için gözlenen sonuç veya neden sınanamadığı kaydedilir. Üç üretim denemesi, hata yönlendirmeleri, kontrol kaydı ve uygunluk değerlendirmesi birlikte incelenir. Teknik bir başarısızlıkta da geçiş kararı yazılabilir.

MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir.

## Testing Decisions

Gerçek sağlayıcı erişimi geliştiricinin Mac’indeki kendi ChatGPT oturumuyla sınanır. Kanıtı deneyin gerçek girdileri, çıktıları ve kullanıcıya gösterilen sonuç oluşturur.

- Geliştiricinin Mac'inde seçilen tek programatik yol ile Git dışı klasöre okunabilir PNG, referans üretimi ve prompt düzenlemesi gösterilir; kapalı oturum yönlendirmesi, yazılı kontrol kaydı ve olumlu kullanım koşulları değerlendirmesi birlikte doğrulanır.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Ürün kodu yazılmaz; deney atılabilir bir prototiptir ve test sınırı yalnız manuel kanıttır.
- Manuel kanıt: geliştiricinin Mac’indeki gerçek ChatGPT oturumuyla yapılan denemelerin girdileri, çıktıları ve ekran görüntüleri yazılı deney kaydında saklanır.
- CI kullanılmaz; gerçek Codex hesabı hiçbir zaman CI girdisi olmaz.

## Out of Scope

- Bu, kullanıcıya sunulan uygulama bağlantısı değil bir geçiş deneyidir. B planı ve API anahtarlı alternatif seçilmiş sayılmaz; mevcut ücretsiz uygulama ve ChatGPT planı kararları korunur, programatik yol deneyle belirlenir; tek istekte çoklu aday şart değildir.

## Further Notes

- [Phase Context](../../../workflow/0-ai-access/01-ai-access-validation/phase-context.md)
- [Product Requirements](../../../prd/0-ai-access.md)
- Çoklu referans deneyi MVP kararından bağımsızdır. Kontrol kaydı MVP yetenek listesini besler. MVP 2’de kalite, maske ve ara görsel kabulü ilgili desteğin sonucuna bağlıdır.

### Local Tickets

- [01 — Select a Programmatic Interface and Generate a PNG from Text](tickets/01-select-a-programmatic-interface-and-generate-a-png-from-text.md)
- [02 — Generate from a Reference and Edit with a Prompt](tickets/02-generate-from-a-reference-and-edit-with-a-prompt.md)
- [03 — Explain Codex Access Failures](tickets/03-explain-codex-access-failures.md)
- [04 — Record Supported Image Controls](tickets/04-record-supported-image-controls.md)
- [05 — Assess Compliance with the Terms of Use](tickets/05-assess-compliance-with-the-terms-of-use.md)
- [06 — Record the MVP Go or No-Go Decision](tickets/06-record-the-mvp-go-or-no-go-decision.md)
