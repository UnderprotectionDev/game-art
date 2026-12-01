# 72 — Multiple Style Profiles and Theme Assignment

## Problem Statement

Farklı tema koleksiyonlarının üretimlerinde aynı varsayılan stili kullanmak istemiyorum.

## Solution

Bir projede birden çok stil profili tutulur ve her profil bir tema koleksiyonuna varsayılan olarak atanır.

## User Stories

1. Oyun geliştiricisi olarak birden çok profili saklamak istiyorum. Böylece Alevli ve Buz temalarını ayırabilirim.
2. Oyun geliştiricisi olarak temaya varsayılan profil atamak istiyorum. Böylece üretime uygun stille başlayabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Varsayılan Style Profile tema koleksiyonuna aittir. Üretimde profil kapatılabilir.

## Testing Decisions

Alevli ve Buz temalarının varsayılanlarını ayrı ayrı ve profilsiz üretimle sına.

- Alevli ve Buz stilleri aynı projede saklanır ve ayrı tema koleksiyonlarına varsayılan atanır; kullanıcı bunlardan biriyle veya profil kapalıyken üretim yapabilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `styles` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- MVP'nin tek profil seçimi sürer. Temaya varsayılan atamak zorunlu stil kilidi, model eğitimi veya hazır tema şablonu değildir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/72-multi-style-profiles/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Multiple Style Profiles and Theme Assignment](tickets/01-multiple-style-profiles-and-theme-assignment.md)
