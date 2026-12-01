# 18 — PNG and Transparent PNG Export

## Problem Statement

Önizlemesi doğru görünen bir görselin oyuna giden PNG’si farklı olabilir.

## Solution

Belirli bir onaylı revizyondan teslim PNG'si üretilir; ölçü, piksel blokları, palet ve saydamlık teslim dosyasında doğrulanır ve sonraki revizyonlar teslimi kendiliğinden değiştirmez.

## User Stories

1. Oyun geliştiricisi olarak onaylı revizyondan PNG almak istiyorum. Böylece oyundaki ölçü ve saydamlığı denetleyebilirim.
2. Oyun geliştiricisi olarak teslimi revizyona bağlamak istiyorum. Böylece yeni onaydan sonra mevcut oyun dosyasını koruyabilirim.

## Implementation Decisions

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

Bu teslim MVP’nin bütünleşik kabul senaryosundaki ilk oyunda kullanılabilir şeffaf PNG sonucudur.

Bu faz paketlenmiş uygulamadan alınan şeffaf PNG teslimini doğrular. Aynı teslim akışının imzalı/notarize macOS dağıtımındaki native yükleme ve açılış kanıtı 21.03 bütünleşik kabulünde kaydedilir.

### Validate the Exported PNG

Onaylı Revision hedef ölçüyle yazılır ve çıkan PNG okunarak saydamlık ile pixel art için blok ve palet doğruluğu sınanır.

Son PNG'nin ölçüsü, piksel blokları, paleti ve saydamlığı dışa aktarımda kontrol edilir.

### Keep Each Export Bound to Its Source Revision

Onaylı asset'in yeni Revision'ı önceki oynanabilir PNG'yi otomatik değiştirmez; kullanıcı dışa aktarımı yeniden başlattığında ilgili revizyon teslim edilir.

Teslimin kaynak revizyonu bilinir; yeni revizyon teslimi değiştirmez, yeniden teslimi kullanıcı başlatır.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Onaylı 64×64 şövalye oyunda açılan şeffaf PNG olarak alınır; hedef ölçü, pixel art blokları ve palet dosyada doğrulanır. Sonraki Revision onayından sonra önceki PNG kullanıcı yeniden dışa aktarmadıkça değişmez.
- 32×32 ve tam sayı ölçeklemesiyle hazırlanmış 64×64 teslim dosyaları uygulamada yeniden açılır. PNG’den okunan boyut 1:1 görünümde doğrulanır. Palet kilidi açıkken saydam olmayan pikseller kayıtlı paletle karşılaştırılır.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `exports` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; çıkan PNG yeniden decode edilip RGBA değerleri karşılaştırılır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- E2E (Playwright): paketlenmiş uygulamada onaylı Revision’dan şeffaf PNG teslimine kadar akış.
- CI: Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değiştiğinde `ci.yml / pixel-regression` çalışır.
- Önceki altyapı: Faz 10’un RGBA fixture’ları.

## Out of Scope

- Yalnız onaylı revizyonlar teslim kaynağıdır. HD için açıkça talep edilmemiş pixel art dönüşümleri yapılmaz. Godot ve çoklu format teslimi MVP 2'ye aittir.

## Further Notes

- [Phase Context](../../../workflow/1-mvp/18-png-export/phase-context.md)
- [Product Requirements](../../../prd/1-mvp.md)
- MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Stage Decision](../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

### Local Tickets

- [01 — Validate the Exported PNG](tickets/01-validate-the-exported-png.md)
- [02 — Keep Each Export Bound to Its Source Revision](tickets/02-keep-each-export-bound-to-its-source-revision.md)
