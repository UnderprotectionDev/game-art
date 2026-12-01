# 14 — Background Removal and Alpha Thresholds

## Problem Statement

Saydamlık eşiği yükseltildiğinde ince ayrıntılar kaybolabiliyor.

## Solution

Arka plan kaldırılır, chroma-key temizliği ve saydamlık eşiği aynı adayın eşik öncesi kaynağından yeniden uygulanarak hedef ölçüde ince ayrıntı korunur.

## User Stories

1. Oyun geliştiricisi olarak arka planı kaldırmak istiyorum. Böylece şövalyeyi farklı zeminlerde kullanabilirim.
2. Oyun geliştiricisi olarak eşiği önceki kaynaktan yeniden uygulamak istiyorum. Böylece kaybolan kılıç ucunu geri getirebilirim.

## Implementation Decisions

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

### Remove the Background

Bir görselin arka planı ayrılır. GPT Image mı yerel araç mı kullanılacağı ve ince ayrıntıyı koruyan ara görselin elde edilmesi deneyle belirlenecektir.

Adayın arka planı kaldırılarak saydam görsel elde edilir.

### Adjust the Alpha Threshold from the Preserved Source

Eşik her değiştiğinde korunmuş eşik öncesi yerel görselden hesaplanır; kesilmiş ince kılıç ucunu geri görmek için AI'ya yeniden başvurulmaz.

Eşik geri çekildiğinde kaybolan ince ayrıntı yeni üretim işi açmadan geri gelir.

### Decide the Background Removal Method

Arka plan kaldırma yöntemi (EDIT-005) ve eşik öncesi görselin kaynağı (EDIT-026) açık karardır. 14.03 bunu örnek görsellerle karara bağlar; 14.01 ve 14.02 bu karara bağlıdır.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Şövalyenin ince kılıç ucu eşik artırıldığında kaybolur, azaltıldığında eşik öncesi kaynaktan geri gelir; sonuç hedef ölçüde önizlenir ve ikinci AI işi oluşmaz.
- Kılıç ucunu koruyan düzeltme onaylandığında aynı şövalye Asset’ine yeni Revision eklenir ve önceki Revision yeniden açılabilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `editing` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; çıkan PNG yeniden decode edilip RGBA değerleri karşılaştırılır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: fazın karar ticket’ındaki örnek girdiler, karşılaştırma çıktıları ve yazılı karar saklanır; sonraki ticket’lar bu örnekleri test fixture’ı olarak kullanır.
- CI: Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değiştiğinde `ci.yml / pixel-regression` çalışır.
- Önceki altyapı: Faz 10’un RGBA fixture’ları.

## Out of Scope

- Arka plan ayırma AI veya yerel araç olabilir, henüz seçilmemiştir. Chroma-key ve eşik sonrası dönüşüm yerel ve çevrimdışıdır; iki zeminli VFX kontrolü MVP 2'de genişler.

## Further Notes

- [Phase Context](../../../workflow/1-mvp/14-background-transparency/phase-context.md)
- [Product Requirements](../../../prd/1-mvp.md)
- MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Stage Decision](../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

### Local Tickets

- [01 — Remove the Background](tickets/01-remove-the-background.md)
- [02 — Adjust the Alpha Threshold from the Preserved Source](tickets/02-adjust-the-alpha-threshold-from-the-preserved-source.md)
- [03 — Decide the Background Removal Method](tickets/03-decide-the-background-removal-method.md)
