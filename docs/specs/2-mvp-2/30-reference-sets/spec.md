# 30 — Reference Sets and Character and Pose Inputs

## Problem Statement

Stil, karakter ve poz referansları farklı amaçlara hizmet ediyor ve oturumun kabul ettiği girdi sayısı değişebilir.

## Solution

Kullanıcı görselleri amaca göre Reference Set olarak saklar ve aynı stilde yeni karakterler üretir. App-server karakter ile pozu ayrı görsel girdileri olarak destekler; oturum uyumluluğu denetlenir, tek görselde karakter varsayılandır ve kullanıcı seçimle pozu metinde tarif edebilir.

## User Stories

1. Oyun geliştiricisi olarak referansları amaçlarıyla saklamak istiyorum. Böylece aynı stilde yeni karakter üretebilirim.
2. Oyun geliştiricisi olarak gönderilecek görselleri seçmek istiyorum. Böylece tek girdide pozu metinle tarif edebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 3. teslim diliminin ürün yolculuğuna katkı verir.

### Save Style and Content Reference Sets

Kullanıcı beğendiği görseli stil, konu veya poz gibi rolüyle saklar ve aynı stilde yeni karakter üretirken seçebilir.

Seçilen görseller amaçlarıyla referans seti olarak saklanır.

### Generate with Character and Pose References

Onaylı şövalye ile saldırı pozu ayrı görseller olarak destekleniyorsa birlikte seçilir. Tek görsel desteğinde gönderilecek görsel açıkça gösterilir ve değiştirilebilir.

Gönderilecek görsel üretimden önce görünür; tek görsel desteğinde onaylı karakter varsayılandır ve poz metinle tarif edilir.

### Uygulama kuralları

App-server karakter ve poz için iki ayrı PNG alabilir. Kullanıcı gerçek gönderilecek görseli, rolü ve kaynak sürümü görür; prompt rollerini açıkça belirtir, iş kaydına gönderilen girdi hash’leri ve varsa araçtan doğrulanmış inputImages ayrı yazılır. İki referans tek gerçek deney örneğinde gözlendi; başlangıç ürün arayüzü en fazla iki referans gönderir (oturum tek girdiye düşebilir). Üçüncü veya daha fazla girdi ancak belgelenmiş kapasiteye ek olarak gerçek izinli oturumda her açılacak girdi sayısı sınanıp 30.02 kabul kaydına yazıldıktan sonra etkinleşir; desteksiz seçim açıkça engellenir, sessiz kırpma yoktur. Karakter/poz sonucu ayrı onaylanır; kimlik/poz native deterministik parametresi değildir. Oturum birden fazla girdi alamazsa tek referans seçimi ve metin pozu alternatifi sunulur; kullanıcının onayı olmadan başka referansa düşülmez.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Stil ve poz referansları saklanır; aynı tarz goblin ve şövalye saldırı pozu adayları üretilir. Gönderilecek görseller önceden görülür, tek girişte karakter varsayılanı değiştirilebilir ve poz metinle tarif edilebilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `references` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Çoklu görsel desteği koşulludur. Set kayıtları model eğitimi değildir; üretime giden bütün kuralların ve sürümlerin denetimi ayrı bağlam özelliğindedir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [29.02 Verify the Terrain Delivery Slice](../29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md)

- [Phase Context](../../../workflow/2-mvp-2/30-reference-sets/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Save Style and Content Reference Sets](tickets/01-save-style-and-content-reference-sets.md)
- [02 — Generate with Character and Pose References](tickets/02-generate-with-character-and-pose-references.md)
