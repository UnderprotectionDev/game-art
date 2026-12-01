# 57 — Layered PSD Delivery

## Problem Statement

Düz PNG teslimi bağımsız düzenlenecek katmanları kaybettiriyor.

## Solution

Ayrı katmanlar düzenlenebilir PSD dosyasında korunur; seçilecek PSD yazıcısı gerçek dosyalarla doğrulanır.

## User Stories

1. Oyun geliştiricisi olarak katmanlı PSD almak istiyorum. Böylece dosyayı dışarıda açabilirim.
2. Oyun geliştiricisi olarak katmanları ayrı düzenlemek istiyorum. Böylece teslimin yapıyı koruduğunu doğrulayabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

PSD yazıcısı örnek çıktı bağımsız katmanlarla açılıp düzenlenebildiğinde seçilir.

### Evaluate PSD Writers for Layer Preservation

PSD yazıcısı açık karardır. 57.02 yazıcıyı seçer; 57.01 bu karara bağlıdır.

## Testing Decisions

Teslim PSD’sini açıp katmanları ayrı seçerek düzenlenebilirliği doğrula.

- Katmanlara ayrılmış görsel PSD olarak açıldığında katmanlar bağımsız görünür ve düzenlenebilir; gerçek çıktı yazıcısının bunları koruduğu doğrulanır.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `exports` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: PSD’nin gerçek bir görsel düzenleyicide açılması. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- Manuel kanıt (karar): fazın karar ticket’ındaki örnek girdiler, karşılaştırma çıktıları ve yazılı karar saklanır; sonraki ticket’lar bu örnekleri test fixture’ı olarak kullanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- PSD teslimidir, GameArtCraft içerisinde katmanlı çizim editörü veya harici editör entegrasyonu değildir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/57-psd-layered-export/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Layered PSD Delivery](tickets/01-layered-psd-delivery.md)
- [02 — Evaluate PSD Writers for Layer Preservation](tickets/02-evaluate-psd-writers-for-layer-preservation.md)
