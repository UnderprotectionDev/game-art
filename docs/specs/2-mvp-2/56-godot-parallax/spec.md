# 56 — Godot 4 Parallax2D Delivery

## Problem Statement

Editördeki parallax etkisinin Godot sahnesinde de aynı görünmesi gerekiyor.

## Solution

Parallax2D sahnesi katman sırasını ve önizlemedeki kaydırma oranlarını taşır; yalnız değişen katman yeniden teslim edilince sahne ve diğer onaylı katmanlar korunur. Teslim, 25.01 hedef uyumluluk matrisinden uygun Godot sürümünde gerçek bir Parallax2D sahnesiyle doğrulanır.

## User Stories

1. Oyun geliştiricisi olarak parallax2D sahnesi almak istiyorum. Böylece sıra ve kaydırma oranlarını oyunda kullanabilirim.
2. Oyun geliştiricisi olarak tek katmanı yeniden teslim etmek istiyorum. Böylece diğer sahne bağlantılarını koruyabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Parallax2D için en az Godot 4.3 gerekir. 25.01 uyumluluk matrisi, kullanılan gerçek test sürümü ve import sonucu birlikte belgelenir. Yeniden teslim yalnız değişen katmanı günceller.

## Testing Decisions

Godot sahnesini aynı kamera hareketiyle oynatıp sıra, hız ve tek katman güncellemesini sınayın.

- Godot Parallax2D sahnesinde aynı kamera hareketi önizlemeyle aynı kaydırma oranlarını verir; dağ PNG'sini yeniden teslim etmek sahneyi ve diğer katmanları değiştirmez.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `exports` ve `parallax` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: teslim edilen dosyaların gerçek bir Godot 4 projesine içe aktarılması. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- Önceki altyapı: Faz 25’in örnek Godot 4 projesi.

## Out of Scope

- Hedef sürüm 25.01 uyumluluk matrisine göre seçilir. Parallax2D için en az 4.3 gerekir. Eklenti veya başka motor teslimleri yoktur.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/56-godot-parallax/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Godot 4 Parallax2D Delivery](tickets/01-godot-4-parallax2d-delivery.md)
