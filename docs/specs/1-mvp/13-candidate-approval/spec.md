# 13 — Candidate Approval and Asset Lifecycle

## Problem Statement

Aday, düzeltme ve bağımsız varyant aynı biçimde kaydedilirse hangi görselin onaylandığı belirsizleşir.

## Solution

Kullanıcının onayı adayı Asset ve Revision'a dönüştürür; özgün kaynak ve önceki onaylı revizyon korunur, onaylanmamış aday onaylı asset gibi görünmez.

## User Stories

1. Oyun geliştiricisi olarak adayı ilk kez onaylamak istiyorum. Böylece kalıcı Asset kimliğini oluşturabilirim.
2. Oyun geliştiricisi olarak düzeltmeyi yeni Revision olarak onaylamak istiyorum. Böylece önceki çalışmayı koruyabilirim.
3. Oyun geliştiricisi olarak yeni pozu ayrı onaylamak istiyorum. Böylece kaynak şövalyeyi kullanmaya devam edebilirim.

## Implementation Decisions

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

### Approve a New Asset

Onay öncesinde Candidate, proje kayıtlarında onaylı Asset durumuna geçmez. Bu ayrım galeri hazır olduğunda kütüphanede de doğrulanır. İlk onay bir Asset kimliği ve korunmuş ilk Revision üretir.

Seçilen aday ilk Revision’ıyla yeni Asset olur; pixel art adayı için hedef ölçüde düzeltilmiş önizleme sonraki düzenlemenin başlangıcıdır.

### Approve a Correction as a Revision

Mevcut kimliğe ait düzeltme adayı onaylanınca yeni değişmez Revision etkinleşir; başarısız kayıt veya onay bekleyen aday etkin durumu değiştirmez.

Mevcut asset için hazırlanan adayın onayı aynı Asset'e yeni revizyon ekler, öncekini değiştirmez.

### Approve an Independent Variant as a Separate Asset

Ayrı poz veya farklı kullanılacak renk varyantı, kaynakla soy ilişkisini koruyarak kendi Asset kimliğini kazanır.

Poz veya renk varyantının onayı kaynağından türetilmiş ayrı Asset oluşturur.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Yeni şövalye onayı ilk Revision’ı oluşturur. İlk onaydan sonra bu Revision’dan açılan yerel düzeltme adayında grid düzeltilir. Bu ikinci aday onaylandığında aynı Asset’e yeni Revision eklenir. Başarısız kayıt ve onaysız değişiklik aktif revizyonu veya kaynakları değiştirmez.
- Ayşe dört üretim adayını hedef ölçüde karşılaştırır, şövalyeyi onaylar ve bu Revision’ı referans olarak seçip yeni bir poz üretir. Poz onaylandığında ayrı Asset oluşur ve şövalyenin ilk Revision’ı korunur.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `assets` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; çıkan PNG yeniden decode edilip RGBA değerleri karşılaştırılır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değiştiğinde `ci.yml / pixel-regression` çalışır.
- Önceki altyapı: Faz 10’un RGBA fixture’ları.

## Out of Scope

- Candidate, Asset ve Revision ayrı anlamlara sahiptir. Export ve Delivery Status onayla birlikte otomatik değişmez; çöp kutusu ve revizyona geri dönüş MVP 2 kapsamındadır.

## Further Notes

- [Phase Context](../../../workflow/1-mvp/13-candidate-approval/phase-context.md)
- [Product Requirements](../../../prd/1-mvp.md)
- MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Stage Decision](../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

### Local Tickets

- [01 — Approve a New Asset](tickets/01-approve-a-new-asset.md)
- [02 — Approve a Correction as a Revision](tickets/02-approve-a-correction-as-a-revision.md)
- [03 — Approve an Independent Variant as a Separate Asset](tickets/03-approve-an-independent-variant-as-a-separate-asset.md)
