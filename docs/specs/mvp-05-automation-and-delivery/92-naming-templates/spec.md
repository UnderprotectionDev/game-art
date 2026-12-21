# 92 — Filename Templates

## Problem Statement

Tek tek adlandırdığım karelerin sıralaması tutarsız olabiliyor.

## Solution

Teslim dosyaları `knight_walk_01.png` gibi şablonla adlandırılır.

## User Stories

1. Oyun geliştiricisi olarak teslim adı şablonu seçmek istiyorum. Böylece hareket ve sıra bilgisini dosyaya taşıyabilirim.
2. Oyun geliştiricisi olarak oluşan adları görmek istiyorum. Böylece oyun dosyalarını doğru sırada kullanabilirim.

## Implementation Decisions

Bu yetenek MVP 5 kapsamındadır.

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

- [Product Requirements](../../../prd/mvp-05-automation-and-delivery.md)
- [MVP 4 paket kabulü (80.02)](../../mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) olumlu sonuçlandığında MVP 5 çalışması başlar.

### Local Tickets

- [01 — Filename Templates](tickets/01-filename-templates.md)
