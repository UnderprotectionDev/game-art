# 19 — Prompt-Based Image Editing

## Problem Statement

Onaylı şövalyeyi AI ile değiştirirken önceki teslimi korumam gerekiyor.

## Solution

Kullanıcı onaylı görseli yazılı bir istekle AI'a düzenletir; sonuç onaylı revizyonu değiştirmeden yeni aday olur.

## User Stories

1. Oyun geliştiricisi olarak kılıcın rengini tarif etmek istiyorum. Böylece düzenlenmiş adayı inceleyebilirim.
2. Oyun geliştiricisi olarak onayı ayrı vermek istiyorum. Böylece deneme sırasında mevcut Revision’ı kullanabilirim.

## Implementation Decisions

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

Düzenleme onaylı Revision’dan başlar. AI sonucu onay bekleyen yeni bir Candidate olarak kaydedilir.

## Testing Decisions

Kılıç rengi değiştirildikten sonra yeni aday, önceki revizyon ve mevcut teslim birlikte açılır.

- Onaylı şövalyede kılıcı mavi yap tarifi uygulanır, ayrı Candidate elde edilir; kullanıcı onay vermedikçe önceki Revision ve teslim PNG'si değişmez.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `generation` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Maske dışı piksel koruma garantisi bu tam görsel işlemi için yoktur. AI işi bağlantı gerektirir; maske desteği MVP 2'de koşulludur.

## Further Notes

- [Phase Context](../../../workflow/1-mvp/19-ai-prompt-edit/phase-context.md)
- [Product Requirements](../../../prd/1-mvp.md)
- MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Stage Decision](../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

### Local Tickets

- [01 — Prompt-Based Image Editing](tickets/01-prompt-based-image-editing.md)
