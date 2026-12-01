# 08 — Saved Palettes and Palette Lock

## Problem Statement

Tekrar kullanılan renklerin projede tutarlı kalması gerekiyor.

## Solution

Palette tekrar kullanılabilir renk kümesi olarak kaydedilir; Palette Lock açıkken saydam olmayan renkler bu kümeyle sınırlanır. HD’de açıkça istenmeyen palet dönüşümü uygulanmaz.

## User Stories

1. Oyun geliştiricisi olarak paletimi kaydetmek istiyorum. Böylece yeniden açtığımda aynı renkleri bulabilirim.
2. Oyun geliştiricisi olarak palet kilidini seçmek istiyorum. Böylece çıktının saydam olmayan renklerini sınırlandırabilirim.

## Implementation Decisions

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

Palet kilidi önce yerel dönüşümden çıkan PNG yeniden okunarak sınanır. Aynı renk kontrolü PNG dışa aktarımında teslim dosyasına, HD kabulünde de kilidi kapalı görsele uygulanır.

### Save a Palette

Örneğin 16 renkten oluşan küme kayıtlı Palette olur ve sonraki çalışmalar için seçilebilir.

Seçilen renk kümesi projede saklanır.

### Apply Palette Lock

Saydam olmayan renkler için kesin kısıt uygulanır; kaynak ve dönüşüm sonucu ayrıdır, saydamlık korunur.

Kilit açıkken saydam olmayan pikseller seçili paletle sınırlanır.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- 16 renklik palet yeniden açılışta erişilir; kilit uygulanmış yerel PNG yeniden okunur ve saydam olmayan bütün renklerin seçili palette olduğu doğrulanır. Kilit kapalı HD görsel zorla değiştirilmez.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `styles` (palet) ve `editing` (palet kilidi) davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; çıkan PNG yeniden decode edilip RGBA değerleri karşılaştırılır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değiştiğinde `ci.yml / pixel-regression` çalışır.
- Bu fazda seçili paletten ve palet dışından renkler ile saydam pikseller içeren küçük bir PNG test girdisi hazırlanır. Palet kilidinin çıktısı yeniden okunup beklenen RGBA değerleriyle karşılaştırılır.

## Out of Scope

- Palet kilidi yalnızca prompt önerisi değildir. Renk eşlemesinin etkileşimli düzenleme davranışı ayrı özellik kapsamındadır.

## Further Notes

- [Phase Context](../../../workflow/1-mvp/08-palette-lock/phase-context.md)
- [Product Requirements](../../../prd/1-mvp.md)
- MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Stage Decision](../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

### Local Tickets

- [01 — Save a Palette](tickets/01-save-a-palette.md)
- [02 — Apply Palette Lock](tickets/02-apply-palette-lock.md)
