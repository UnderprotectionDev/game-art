# 72 — Multiple Style Profiles and Theme Assignment

## Problem Statement

Farklı tema koleksiyonlarının üretimlerinde aynı varsayılan stili kullanmak istemiyorum.

## Solution

Bir projede birden çok stil profili tutulur ve her profil bir tema koleksiyonuna varsayılan olarak atanır.

## User Stories

1. Oyun geliştiricisi olarak birden çok profili saklamak istiyorum. Böylece Alevli ve Buz temalarını ayırabilirim.
2. Oyun geliştiricisi olarak temaya varsayılan profil atamak istiyorum. Böylece üretime uygun stille başlayabilirim.

## Implementation Decisions

Bu yetenek MVP 4 kapsamındadır.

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

- [Product Requirements](../../../prd/mvp-04-project-memory-and-library.md)
- [MVP 3 paket kabulü (66.02)](../../mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) olumlu sonuçlandığında MVP 4 çalışması başlar.

### Local Tickets

- [01 — Multiple Style Profiles and Theme Assignment](tickets/01-multiple-style-profiles-and-theme-assignment.md)
