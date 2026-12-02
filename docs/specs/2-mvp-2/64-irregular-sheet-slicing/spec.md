# 64 — Irregular Sprite Sheet Slicing

## Problem Statement

Düzensiz sheet’te kopuk parıltı yanlış eşyaya atanabilir.

## Solution

Düzensiz sheet'te önerilen kesimler düzeltilir; kopuk parçalar konumları korunarak aynı eşyanın şeffaf PNG'sine alınır.

## User Stories

1. Oyun geliştiricisi olarak önerilen kesimleri düzeltmek istiyorum. Böylece anahtarı iksirden ayırabilirim.
2. Oyun geliştiricisi olarak kopuk parçayı konumuyla gruplamak istiyorum. Böylece doğru şeffaf PNG alabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Kesimler yerelde düzeltilir. Aynı eşyanın kopuk bileşenleri konumları korunarak gruplanır.

### Uygulama kuralları

Bağlı alfa bileşenleri ve yakınlık/renk uyumuyla ayrık eşya ve kopuk parıltı önerilir. Temas eden öğelerde ince bağlantı/renk sınırı ile ayrım; aynı renk veya geniş overlap durumunda kullanıcı işaretleri ve label fırçası. Belirsiz veya eksik sahiplik otomatik kabul edilmez. Onaylı işaretler sabit, beklenen eşya sayısı ve görünür sahiplik doğrulanır; çekirdeksiz/ilişkisiz bileşen kullanıcı incelemesine gider. Eşik/noise temizliği açıkça raporlanır. Korunan her görünür RGBA tam bir sprite’a atanır; gruplar içindeki konum ve transparan padding korunur, tekrar birleştirme exact. Görünmeyen orijinal doku geri kazanılmaz.

## Testing Decisions

İksir ve anahtarı ayrı şeffaf PNG olarak açıp parıltının hangi dosyada ve nerede olduğunu kontrol et.

- Önerilen kesimlerde iksir ve kopuk parıltısı tek gruba alınır, bitişik anahtarın sınırı düzeltilir; iki ayrı şeffaf PNG açıldığında parıltı konumu korunur.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `editing` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; çıkan PNG yeniden decode edilip RGBA değerleri karşılaştırılır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değiştiğinde `ci.yml / pixel-regression` çalışır.
- Önceki altyapı: Faz 10’un RGBA fixture’ları.

## Out of Scope

- Yerel, çevrimdışı sheet dilimlemesidir. Animasyonun sheet'e paketlenmesi ayrı özelliktir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/64-irregular-sheet-slicing/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Irregular Sprite Sheet Slicing](tickets/01-irregular-sprite-sheet-slicing.md)
