# 95 — Verify Offline Local Tools Across Releases

## Problem Statement

MVP 2–5 arasında eklenen yerel araçların bağlantı kesilince çalışmaya devam etmesi gerekiyor.

## Solution

MVP'nin çevrimdışı davranışı korunurken MVP 2–5’te eklenen dilimleme ve kalite kontrolü gibi yerel araçlar da internet veya Codex oturumu olmadan çalışır.

## User Stories

1. Oyun geliştiricisi olarak sheet’i çevrimdışı dilimlemek istiyorum. Böylece oturumsuz yerel düzenlemeyi sürdürebilirim.
2. Oyun geliştiricisi olarak teslimi çevrimdışı denetlemek istiyorum. Böylece AI işi açmadan sonucu sınayabilirim.

## Implementation Decisions

Bu yetenek MVP 5 kapsamındadır.

Yeni yerel araçlar MVP’deki çevrimdışı proje akışını kullanır. Sheet dilimleme ve kalite kontrolü AI işi başlatmaz.

## Testing Decisions

İnternet ve Codex oturumu yokken eski ve yeni yerel araçları çalıştırıp iş günlüğünü kontrol et.

- İnternet kesikken MVP'nin yerel akışı yeniden sınanır; grid, ölçek, palet, sheet dilimleme ve kalite kontrolü çalışır. Yeni yerel araçlar gereksiz AI işi veya oturum gereksinimi oluşturmaz.

- Ağ ve Codex oturumu kapalıyken kayıtlı girdilerle timeline/onion skin, sheet paketleme, dikiş ve eski atlas önizlemesi, 9-slice, iki zeminde VFX kontrolü, parallax önizlemesi ve kontur/gölge/dithering denenir. Yerel teslimlerde Godot, BMFont, PSD, Aseprite, medya, atlas/JSON, PNG dizisi, adlandırma ve toplu dışa aktarım sonuçları açılır. Her işlem için AI gönderim sayısı sıfırdır.
- Her MVP kendi yerel araçlarının çevrimdışı kabulünü kaydeder. 95.02, MVP 5 PRD’sindeki bütünleşik senaryoyu ve ek kabul ölçütlerini tek paketli projede tekrar doğrular.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: yerel araç modülleri (`editing`, `exports`, `library`) davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- E2E (Playwright): paketlenmiş uygulamada ağ kapalıyken MVP 1–5 yerel akışları.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

- Paket kabulünde native kontrollerin kapalı davranışı ile yerel alternatiflerin başarı koşulları ayrı doğrulanır: gerçek final/turn, yerel maskeli RGBA koruma, sekiz yön, görünür ownership, BMFont, seam/nine-slice, VFX alfa, yerel büyütme ve kaydedilmiş reçete tekrarında 0 yeni AI isteği. Semantik onay kullanıcıdadır.

## Out of Scope

- AI gerektiren işlemler bağlantı gerektirir; yerel araçların çevrimdışı garantisi bulut eşitlemesi veya bağlantısız AI üretimi değildir.

## Further Notes

- [Product Requirements](../../../prd/mvp-05-automation-and-delivery.md)
- [MVP 4 paket kabulü (80.02)](../../mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) olumlu sonuçlandığında MVP 5 çalışması başlar.

### Local Tickets

- [01 — Verify Offline Local Tools Across Releases](tickets/01-verify-offline-local-tools.md)
- [02 — Verify the Integrated Packaged Scenario](tickets/02-verify-the-integrated-packaged-scenario.md)
