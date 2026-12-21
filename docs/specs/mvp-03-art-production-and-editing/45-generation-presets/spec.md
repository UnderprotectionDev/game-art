# 45 — Generation Presets

## Problem Statement

Tekrarlanan üretimlerde ölçü ve seçenekleri elle girmek hata yaratabilir.

## Solution

Kullanıcı yeniden kullanacağı ölçü ve seçenekleri 32px kahraman gibi adlandırılmış Generation Preset olarak kaydedip yükler; preset Recipe değildir.

## User Stories

1. Oyun geliştiricisi olarak 32px kahraman ayarını adlandırmak istiyorum. Böylece aynı üretim seçeneklerini saklayabilirim.
2. Oyun geliştiricisi olarak preset’i yeniden yüklemek istiyorum. Böylece sonraki işi bu ayarlarla hazırlayabilirim.

## Implementation Decisions

Bu yetenek MVP 3 kapsamındadır.

Generation Preset adlandırılmış ölçü ve üretim seçeneklerini saklar.

### Uygulama kuralları

Preset kaynak boyutu değil Target Size ve destekli seçenekleri taşır. Desteksiz native kalite/seed/mask/partial yeniden yüklenerek etkinleşmez. Yerel detay ve varyasyon ayarı ayrı isimlenir.

## Testing Decisions

32px kahraman preset’ini farklı bir üretim formuna yükleyip etkin değerleri incele.

- 32px kahraman preset'i kaydedilir, sonraki üretimde aynı ayarlar yüklenip kullanıcı yeni aday üretimini başlatabilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `generation/presets` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Generation Preset çok adımlı Recipe, stil profili veya model değildir. Önceki işin ayarını yükleme ayrı yaşam döngüsüdür.

## Further Notes

- [Product Requirements](../../../prd/mvp-03-art-production-and-editing.md)
- [MVP 2 paket kabulü (39.04)](../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) olumlu sonuçlandığında MVP 3 çalışması başlar.

### Local Tickets

- [01 — Generation Presets](tickets/01-generation-presets.md)
