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

### Approve a New Asset

Onay öncesinde Candidate, proje kayıtlarında onaylı Asset durumuna geçmez. Bu ayrım galeri hazır olduğunda kütüphanede de doğrulanır. İlk onay bir Asset kimliği ve korunmuş ilk Revision üretir.

Seçilen aday ilk Revision’ıyla yeni Asset olur; pixel art adayı için hedef ölçüde düzeltilmiş önizleme sonraki düzenlemenin başlangıcıdır.

### Approve a Correction as a Revision

Mevcut kimliğe ait düzeltme adayı onaylanınca yeni değişmez Revision etkinleşir; başarısız kayıt veya onay bekleyen aday etkin durumu değiştirmez.

Mevcut asset için hazırlanan adayın onayı aynı Asset'e yeni revizyon ekler, öncekini değiştirmez.

### Approve an Independent Variant as a Separate Asset

Ayrı poz veya farklı kullanılacak renk varyantı, kaynakla soy ilişkisini koruyarak kendi Asset kimliğini kazanır.

Poz veya renk varyantının onayı kaynağından türetilmiş ayrı Asset oluşturur.

### Adayları hızlı saklama

Karar, [#140](https://github.com/UnderprotectionDev/game-art/issues/140) ile onaylandı.

- Üretilmiş adayın ad alanı iş başlığı ve slot numarasıyla dolu ve seçili açılır (ör. `Lantern knight 2`). Uzun başlık, numara korunarak 80 karaktere kısaltılır. AI ad üretmez. Import ve yerel varyantta ad boş başlar.
- Ad alanında Enter onaylar. Correction adı ve etiketleri Asset'ten gelir ve panelde düzenlenmez.
- Yeni Asset ve ayrı Asset onayında isteğe bağlı etiketler aynı panelde girilir ve onayla birlikte kaydedilir.
- Kayıttan sonra **Next Candidate**, işin sıradaki onaylanabilir adayını onay paneli açık olarak getirir. Her aday yine ayrı onaylanır.
- Toplu onay MVP 1 kapsamı dışındadır.

### Uygulama kuralları

Doğrulanmış Candidate, bağlı Generation Attempt terminal başarısı olmasa bile 05’in aday mevcut durumlarında onaylanabilir; bozuk/eksik PNG onaylanamaz. Onay işin durumunu değiştirmez, Source korunur ve soy kaydı gerçek Attempt ile bağlı kalır. Kullanıcının seçtiği aday dışında başka aday onaylanmaz.

## Testing Decisions

Aşağıdaki kullanıcı işlemlerini ilgili ticket’ların kabul ölçütleri ve MVP senaryosu üzerinden doğrula.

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

- Candidate, Asset ve Revision ayrı anlamlara sahiptir. Export ve Delivery Status onayla birlikte otomatik değişmez; çöp kutusu ve revizyona geri dönüş MVP 4 kapsamındadır.

## Further Notes

- [Product Requirements](../../../prd/mvp-01-single-image-production.md)

### Local Tickets

- [01 — Approve a New Asset](tickets/01-approve-a-new-asset.md)
- [02 — Approve a Correction as a Revision](tickets/02-approve-a-correction-as-a-revision.md)
- [03 — Approve an Independent Variant as a Separate Asset](tickets/03-approve-an-independent-variant-as-a-separate-asset.md)
