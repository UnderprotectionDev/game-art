# 79 — Delivery Status

## Problem Statement

Onaylı dosyanın oyuna gerçekten eklendiğini ayrıca izlemem gerekiyor.

## Solution

Kullanıcı oyuna eklenen asset'leri onay ve dışa aktarımdan ayrı olarak "teslim edildi" diye işaretler.

## User Stories

1. Oyun geliştiricisi olarak teslim durumunu işaretlemek istiyorum. Böylece oyuna eklenenleri bulabilirim.
2. Oyun geliştiricisi olarak onaylı ama teslim edilmemiş öğeleri görmek istiyorum. Böylece kalan teslimleri planlayabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Delivery Status kullanıcı tarafından onay ve dışa aktarımdan ayrı kaydedilir.

## Testing Decisions

İki onaylı asset’ten birini teslim edildi olarak işaretleyip durumlarını karşılaştır.

- Kullanıcı oyuna eklediği onaylı asset'i teslim edildi olarak işaretler, diğer onaylı fakat teslim edilmemiş assetlerden ayırt eder.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `exports` ve `assets` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- İçerik onayı, Export ve Delivery Status aynı durum değildir; normal üretim veya indirme otomatik teslim kabulü anlamına gelmez.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/79-delivery-status/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Delivery Status](tickets/01-delivery-status.md)
