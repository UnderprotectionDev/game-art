# 11 — Actual Size (1:1) View

## Problem Statement

Yakınlaştırılmış önizlemeden gerçek dosya ölçüsünü anlamak zor.

## Solution

Uygulama görselin piksel ölçüsünü okur ve bir görsel pikselini bir çizim yüzeyi pikseliyle gösterir; teslim PNG'leri gerçek ölçüleriyle yeniden açılır.

## User Stories

1. Oyun geliştiricisi olarak düzenlerken 1:1’e dönmek istiyorum. Böylece gerçek piksel ayrıntısını görebilirim.
2. Oyun geliştiricisi olarak teslim PNG’sini yeniden açmak istiyorum. Böylece dosyadan okunan ölçüyü doğrulayabilirim.

## Implementation Decisions

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

### View at 1:1 While Editing

Kullanıcı yakınlaştırma yaparken gerçek dosya ölçüsünü görebilir ve bir görsel pikseline karşılık bir çizim yüzeyi pikseline dönebilir.

Kullanıcı yakınlaştırıp 1:1'e döner ve okunan ölçüyü görür.

### Reopen an Exported PNG at Its Actual Size

Son PNG tekrar decode edilerek dosyadaki gerçek ölçü okunur; yalnız arayüzde seçilen hedef değerin gösterilmesi yeterli değildir.

Kabul örnekleri olarak kullanılan 32×32 ve 64×64 PNG dosyaları yeniden açılır ve gerçek ölçüleri gösterilir. Uygulamanın ürettiği iki teslim dosyasıyla aynı kontrol PNG dışa aktarımı sırasında tekrarlanır.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Yakınlaştırmadan 1:1'e dönen kullanıcı gerçek kaynak ve hedef ölçülerini ayırt eder; 32×32 ve 64×64 PNG'ler yeniden açıldığında ölçüler doğru okunur. Retina ve ekran değişimi fiziksel cihazda sınanır.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `editing` ve `exports` (PNG ölçü okuma) davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; çıkan PNG yeniden decode edilip RGBA değerleri karşılaştırılır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: fiziksel Retina ve farklı ölçekli ekranlarda 1:1 çizim. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- CI: Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değiştiğinde `ci.yml / pixel-regression` çalışır.
- Önceki altyapı: Faz 10’un RGBA fixture’ları.

## Out of Scope

- 1:1 görünüm büyütülmüş sanatsal önizleme ile aynı değildir. Kullanıcı etkileşimi ve navigasyon tasarımı henüz kararlaştırılmamıştır.

## Further Notes

- [Phase Context](../../../workflow/1-mvp/11-real-size-view/phase-context.md)
- [Product Requirements](../../../prd/1-mvp.md)
- MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Stage Decision](../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

### Local Tickets

- [01 — View at 1:1 While Editing](tickets/01-view-at-1-1-while-editing.md)
- [02 — Reopen an Exported PNG at Its Actual Size](tickets/02-reopen-an-exported-png-at-its-actual-size.md)
