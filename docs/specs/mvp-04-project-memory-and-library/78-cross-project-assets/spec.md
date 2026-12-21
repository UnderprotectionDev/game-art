# 78 — Using Assets Across Projects

## Problem Statement

Ortak asset’in yeni sürümü diğer projemdeki seçimi kendiliğinden değiştirmemeli.

## Solution

Kullanıcı bir asset’i kopyalamadan başka projeye bağlar. Her proje seçtiği revizyonu korur ve yeni sürüme geçişi kullanıcı o proje için başlatır.

## User Stories

1. Oyun geliştiricisi olarak asset’i başka projeye bağlamak istiyorum. Böylece kopya oluşturmadan kullanabilirim.
2. Oyun geliştiricisi olarak revizyonu proje bazında seçmek istiyorum. Böylece geçiş zamanını belirleyebilirim.

## Implementation Decisions

Bu yetenek MVP 4 kapsamındadır.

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

- [Product Requirements](../../../prd/mvp-04-project-memory-and-library.md)
- [MVP 3 paket kabulü (66.02)](../../mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) olumlu sonuçlandığında MVP 4 çalışması başlar.

### Local Tickets

- [01 — Using Assets Across Projects](tickets/01-using-assets-across-projects.md)
