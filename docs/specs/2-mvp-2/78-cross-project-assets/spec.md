# 78 — Using Assets Across Projects

## Problem Statement

Ortak asset’in yeni sürümü diğer projemdeki seçimi kendiliğinden değiştirmemeli.

## Solution

Kullanıcı bir asset’i kopyalamadan başka projeye bağlar. Her proje seçtiği revizyonu korur ve yeni sürüme geçişi kullanıcı o proje için başlatır.

## User Stories

1. Oyun geliştiricisi olarak asset’i başka projeye bağlamak istiyorum. Böylece kopya oluşturmadan kullanabilirim.
2. Oyun geliştiricisi olarak revizyonu proje bazında seçmek istiyorum. Böylece geçiş zamanını belirleyebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Kopyasız Asset bağlantısı proje başına seçilen Revision’ı tutar. Güncelleme açık bir kullanıcı işlemidir.

## Testing Decisions

İki projede aynı iksirin farklı sürümlerini seçip bir projedeki düzeltmenin diğerine etkisini karşılaştır.

- Kırmızı iksir iki projede farklı seçilmiş Revision'larla bağlı kalır. Birincideki düzeltme ikincinin seçimlerini bozmaz; ikinci kullanıcı isterse daha yeni sürüme geçebilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `assets` ve `library` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Asset kopyalanmadan paylaşılır ama sürüm seçimi proje bazında yapılır. Bağımsız mavi iksir ayrı Asset'tir; bulut paylaşımı yoktur.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/78-cross-project-assets/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Using Assets Across Projects](tickets/01-using-assets-across-projects.md)
