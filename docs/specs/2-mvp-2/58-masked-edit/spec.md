# 58 — Masked Region Editing

## Problem Statement

Bölgesel AI düzenlemesinin seçim dışındaki pikselleri değiştirmesi onaylı görseli bozabilir.

## Solution

PRD 0 maske desteğini doğruladıysa seçilen bölge yeniden üretilir ve seçim dışındaki RGBA değerleri korunur; doğrulanmadıysa özellik kullanılamaz gösterilir ve tam görsel düzenlemesi garantisiz ayrı işlem olarak sunulur.

## User Stories

1. Oyun geliştiricisi olarak desteklenen maskeyle bölge seçmek istiyorum. Böylece yalnız seçimi yeniden üretebilirim.
2. Oyun geliştiricisi olarak desteğin durumunu görmek istiyorum. Böylece tam görsel işleminin sınırlarını bilebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Maske desteği PRD 0 kontrol kaydından okunur. Olumlu dalda seçim dışı RGBA eşitliği zorunludur. Diğer dalda tam görsel düzenlemesi ayrı sunulur.

## Testing Decisions

32×32 miğfer örneğinde seçim dışını piksel piksel karşılaştır ve desteksiz oturumdaki yedeği ayrıca sına.

- Destek varsa 32×32 miğfer düzenlemesi konum kayması olmadan yerleşir ve yüz, kalkan, tüm seçim dışı RGBA pikselleri özgün sprite ile birebir karşılaştırılır. Destek yoksa kullanılamaz durum ve tam görsel düzenleme yedeği görülür.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `editing` ve `generation` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- PRD 0 maske desteğini doğrularsa seçim dışındaki piksellerin korunması sınanır. Destek doğrulanmazsa kullanılamaz durum ve tam görsel düzenleme seçeneği sınanır. Kalite seviyesi ve ara görsel desteği kendi PRD 0 sonuçlarına göre değerlendirilir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/58-masked-edit/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Masked Region Editing](tickets/01-masked-region-editing.md)
