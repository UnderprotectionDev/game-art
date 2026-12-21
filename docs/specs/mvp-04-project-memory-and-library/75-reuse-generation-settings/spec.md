# 75 — Reusing Previous Generation Settings

## Problem Statement

Eski bir üretimin ayarlarını elle yeniden kurmak zor.

## Solution

Önceki Generation Record’dan ayarlar yeni üretim için yüklenir; yeni üretimi kullanıcı başlatır, revizyon geri alma ile karıştırılmaz.

## User Stories

1. Oyun geliştiricisi olarak kayıttan ayarları yüklemek istiyorum. Böylece önceki tarifi kullanabilirim.
2. Oyun geliştiricisi olarak yeni işi kendim başlatmak istiyorum. Böylece önceki çıktıyı koruyabilirim.

## Implementation Decisions

Bu yetenek MVP 4 kapsamındadır.

Generation Record ayarları yeni işin girdilerine kopyalanır. Kullanıcı başlattığında ayrı Generation Job açılır.

### Uygulama kuralları

Önceki prompt, referans ve ayarlar yeni Generation Job oluşturmak için yeniden yüklenebilir; aynı prompt veya prompt içindeki seed metni birebir AI üretimi sağlamaz. Birebir eski çıktı için saklanan PNG/Revision seçilir. Yerel tarif tekrarında kaynak, seçim/maske, açık renk eşlemesi veya malzeme parametreleri, algoritma sürümü ve yalnız malzeme varyasyonunda varsa seed doğrulanır; decode RGBA karşılaştırılır, saklanan dosya tekrarında SHA eşitliği aranır; yeni AI üretimi yalnız kullanıcı açıkça başlatır.

## Testing Decisions

Geçmiş kaydı yükledikten önce ve Başlat sonrasında iş listesini ve eski çıktıyı karşılaştır.

- Önceki üretimin prompt ve ayarları kayıttan yüklenir, kullanıcı bunlarla açıkça yeni üretim başlatabilir; önceki çıktı korunur.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `generation` ve `library` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Yeni Generation Job, önceki revizyonu geri alma veya reçete ara çıktısından devam etme değildir.

## Further Notes

- [Product Requirements](../../../prd/mvp-04-project-memory-and-library.md)
- [MVP 3 paket kabulü (66.02)](../../mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) olumlu sonuçlandığında MVP 4 çalışması başlar.

### Local Tickets

- [01 — Reusing Previous Generation Settings](tickets/01-reusing-previous-generation-settings.md)
