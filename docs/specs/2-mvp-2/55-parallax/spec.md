# 55 — Parallax Preview and Layer Correction

## Problem Statement

Parallax kusuru bazen yalnız belirli bir kamera konumunda ortaya çıkıyor.

## Solution

Kullanıcı aynı kamera hareketiyle katmanların farklı kaydırma hızlarını önizler, kusur gördüğü konumda tek katmanı değiştirip tekrar sınar. Diğer onaylı katmanlar korunur.

## User Stories

1. Oyun geliştiricisi olarak katmanları farklı hızlarda kaydırmak istiyorum. Böylece kusurun yerini görebilirim.
2. Oyun geliştiricisi olarak bir katmanı düzeltip aynı hareketi sınamak istiyorum. Böylece diğer onaylı katmanları koruyabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Önizleme katman başına kaydırma hızı kullanır. Düzeltme yalnız seçilen katmana uygulanır.

## Testing Decisions

Aynı kamera hareketini düzeltmeden önce ve sonra oynatıp kusurun görüldüğü konumu karşılaştır.

- Kaydırma sırasında ağaç arkasındaki dağ boşluğu görülür; dağ katmanı düzeltilip aynı hız ve kamera hareketi tekrarlanır. Diğer iki PNG önceki onaylı içerikleriyle aynıdır.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `parallax` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; çıkan PNG yeniden decode edilip RGBA değerleri karşılaştırılır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: ticket’larda “Manuel kanıt” olarak işaretlenen gerçek Codex oturumu denemeleri. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- CI: Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değiştiğinde `ci.yml / pixel-regression` çalışır.
- Önceki altyapı: Faz 10’un RGBA fixture’ları.

## Out of Scope

- Arka plandaki eksik dokunun tamamlanması seçilmiş Codex yolunda sınanabilir; diğer katmanların yeniden üretilmesi gerekmez. Parallax2D teslimi ayrıdır.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/55-parallax/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Parallax Preview and Layer Correction](tickets/01-parallax-preview-and-layer-correction.md)
