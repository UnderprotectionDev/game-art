# 92 — Filename Templates

## Problem Statement

Tek tek adlandırdığım karelerin sıralaması tutarsız olabiliyor.

## Solution

Teslim dosyaları `knight_walk_01.png` gibi şablonla adlandırılır.

## User Stories

1. Oyun geliştiricisi olarak teslim adı şablonu seçmek istiyorum. Böylece hareket ve sıra bilgisini dosyaya taşıyabilirim.
2. Oyun geliştiricisi olarak oluşan adları görmek istiyorum. Böylece oyun dosyalarını doğru sırada kullanabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Adlandırma şablonu teslim dosyasının adını belirler. Proje kimliği korunur.

## Testing Decisions

Sıra numaralı şablonla teslim alıp gerçek dosya adlarını incele.

- Kullanıcı adlandırma şablonuyla knight_walk_01.png gibi sıra numaralı tutarlı teslim adları oluşturur; elde edilen adlar teslim dosyalarında görünür.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `exports` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Şablon teslim dosyası adlandırmasıdır; proje içi kimliği veya Godot'da kararlı yeniden teslim yollarını kendiliğinden değiştirmez.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/92-naming-templates/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Filename Templates](tickets/01-filename-templates.md)
