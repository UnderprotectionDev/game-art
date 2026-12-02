# 75 — Reusing Previous Generation Settings

## Problem Statement

Eski bir üretimin ayarlarını elle yeniden kurmak zor.

## Solution

Önceki Generation Record’dan ayarlar yeni üretim için yüklenir; yeni üretimi kullanıcı başlatır, revizyon geri alma ile karıştırılmaz.

## User Stories

1. Oyun geliştiricisi olarak kayıttan ayarları yüklemek istiyorum. Böylece önceki tarifi kullanabilirim.
2. Oyun geliştiricisi olarak yeni işi kendim başlatmak istiyorum. Böylece önceki çıktıyı koruyabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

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

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/75-reuse-generation-settings/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Reusing Previous Generation Settings](tickets/01-reusing-previous-generation-settings.md)
