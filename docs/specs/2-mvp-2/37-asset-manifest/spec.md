# 37 — Asset Manifest

## Problem Statement

Durum görseli yeniden teslim edildiğinde oyunun hangi dosyayı kullanacağı açık olmalı.

## Solution

Manifest teslim edilen onaylı dosyaları ve durumlarını gerçek yollarıyla eşler. Tek durum yeniden teslim edildiğinde o durumun bir güncel kaydı kalır.

## User Stories

1. Oyun geliştiricisi olarak durumları gerçek teslim yollarıyla eşlemek istiyorum. Böylece onaylı dosyayı bulabilirim.
2. Oyun geliştiricisi olarak tek durumu güncellemek istiyorum. Böylece aynı durum için tek güncel kayıt tutabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 4. teslim diliminin ürün yolculuğuna katkı verir.

Manifestte her durumun güncel onaylı teslim yolu tutulur. Yeniden teslim edilen durum aynı kaydı günceller.

## Testing Decisions

Tek durumu yeniden teslim et ve manifestteki yolları diskteki dosyalarla karşılaştır.

- Üç onaylı UI durumunun manifestteki yolları gerçek PNG'leri açar; bir durum yeniden teslim edildiğinde o duruma tek güncel kayıt düşer ve diğer yollar değişmez.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `exports` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Manifest motorun okuyacağı teslim verisidir; dahili Generation Record / Lineage ya da Delivery Status değildir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [34.02 Verify Character Consistency Across Views and Motion](../34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md)

- [Phase Context](../../../workflow/2-mvp-2/37-asset-manifest/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Asset Manifest](tickets/01-asset-manifest.md)
