# 55 — Parallax Preview and Layer Correction

## Problem Statement

Parallax kusuru bazen yalnız belirli bir kamera konumunda ortaya çıkıyor.

## Solution

Kullanıcı aynı kamera hareketiyle katmanların farklı kaydırma hızlarını önizler, kusur gördüğü konumda tek katmanı değiştirip tekrar sınar. Diğer onaylı katmanlar korunur.

## User Stories

1. Oyun geliştiricisi olarak katmanları farklı hızlarda kaydırmak istiyorum. Böylece kusurun yerini görebilirim.
2. Oyun geliştiricisi olarak bir katmanı düzeltip aynı hareketi sınamak istiyorum. Böylece diğer onaylı katmanları koruyabilirim.

## Implementation Decisions

Bu yetenek MVP 3 kapsamındadır.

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

- [Product Requirements](../../../prd/mvp-03-art-production-and-editing.md)
- [MVP 2 paket kabulü (39.04)](../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) olumlu sonuçlandığında MVP 3 çalışması başlar.

### Local Tickets

- [01 — Parallax Preview and Layer Correction](tickets/01-parallax-preview-and-layer-correction.md)
