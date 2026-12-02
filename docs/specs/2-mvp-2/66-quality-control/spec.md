# 66 — Pre-Delivery Quality Control

## Problem Statement

Teslim kusurlarını ancak motorda fark etmek yeniden iş çıkarıyor.

## Solution

Teslim öncesi ölçü, format, saydamlık, piksel grid, döngü, eksik asset/durum ve hedef motor uyumu yerel olarak kontrol edilir; AI oturumu gerekmez.

## User Stories

1. Oyun geliştiricisi olarak ölçü, grid ve döngüyü denetlemek istiyorum. Böylece teslimdeki kusurları görebilirim.
2. Oyun geliştiricisi olarak eksik durumları çevrimdışı görmek istiyorum. Böylece teslime hazır içeriği seçebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Kontroller seçilen teslim hedefini ve beklenen öğeleri kullanır. Son görsel karar kullanıcıdadır.

### Uygulama kuralları

Teslim kalite kontrolü native model kalite seviyesi değildir. Seçili hedef ölçü, gerçek alfa, boş hücre/kırpılma, grid, palet, silhouette, loop son-ilk, yön ve atlas coverage denetlenir. Hatalı/şüpheli sonuç nedenleri görünür; el ile düzeltme veya hedefli tekrar istek yapılabilir. Otomatik skor estetik/kimlik/semantik onay değil. Yerel denetimler internetsiz ve AI çağrısız çalışır.

## Testing Decisions

Aynı sprite ve klibi bağlantı açıkken ve kesikken denetleyip eksik durumların görünürlüğünü karşılaştır.

- Örnek sprite/klip teslim öncesinde ölçü, şeffaflık, grid, döngü ve hedef teslim açısından denetlenir; eksik durumlar görünür. İnternet kesikken yerel kontrol aynı çalışır.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `exports` (teslim kalite kontrolü) davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; çıkan PNG yeniden decode edilip RGBA değerleri karşılaştırılır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değiştiğinde `ci.yml / pixel-regression` çalışır.
- Önceki altyapı: Faz 10’un RGBA fixture’ları.

## Out of Scope

- Otomatik onay veya harici motor kontrolü vaat edilmez; kullanıcı son görsel kararı verir. MVP'nin temel PNG doğrulaması ayrıca korunur.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/66-quality-control/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Pre-Delivery Quality Control](tickets/01-pre-delivery-quality-control.md)
