# 15 — Palette and Color Tools

## Problem Statement

Bir renk değişimi eşleşen fakat farklı bölgelerdeki pikselleri de etkileyebilir.

## Solution

Kullanıcı renkleri palete eşitler veya tonları seçerek çevrimdışı bir renk varyantı hazırlar. Aynı tonu kullanan tüm pikselleri önizlerken eşleme dışındaki renkler ve saydamlık korunur.

## User Stories

1. Oyun geliştiricisi olarak görseli paletle eşlemek istiyorum. Böylece projenin renklerini kullanabilirim.
2. Oyun geliştiricisi olarak eşlenen tüm pikselleri önizlemek istiyorum. Böylece kırmızı iksiri koruyarak mavi varyantı hazırlayabilirim.

## Implementation Decisions

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

### Remap Colors to a Palette

Kullanıcı seçili palete geçiş sonucunu önizler; işlem Source'u değiştirmeden aday üzerinde uygulanır.

Görselin renkleri seçili palete eşitlenir.

### Create a Local Color Variant

Kırmızı iksirin üç tonu hedef mavi tonlara bağlanır; aynı tonu kullanan tıpa seçimi de görünür ve kullanıcı eşlemeyi değiştirebilir.

Eşleşen bütün pikseller önizlenir, diğer renk ve saydamlık korunarak bağımsız varyant adayı hazırlanır.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Kırmızı iksirin üç rengi mavi tonlara eşlenir; aynı renkli tıpa pikselleri önizlemeye dahil olur, eşlemeyen renkler ve saydamlık PNG'de değişmez. Eski iksir korunur, yeni ayrı varlık için aday hazırdır.
- Mavi iksir adayı onaylandığında kırmızı iksirden türetilmiş ayrı bir Asset oluşur. Kırmızı iksirin onaylı Revision’ı korunur.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `editing` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; çıkan PNG yeniden decode edilip RGBA değerleri karşılaştırılır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değiştiğinde `ci.yml / pixel-regression` çalışır.
- Önceki altyapı: Faz 10’un RGBA fixture’ları.

## Out of Scope

- Bu deterministik renk eşlemesi yerel çalışır; AI ile reskin, palet kilidi kuralı ve bağımsız asset onayı kendi özelliklerindedir.

## Further Notes

- [Phase Context](../../../workflow/1-mvp/15-palette-color-tools/phase-context.md)
- [Product Requirements](../../../prd/1-mvp.md)
- MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Stage Decision](../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

### Local Tickets

- [01 — Remap Colors to a Palette](tickets/01-remap-colors-to-a-palette.md)
- [02 — Create a Local Color Variant](tickets/02-create-a-local-color-variant.md)
