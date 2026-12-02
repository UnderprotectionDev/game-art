# 95 — Offline Use of MVP 2 Local Tools

## Problem Statement

MVP 2 ile eklenen yerel araçların bağlantı kesilince çalışmaya devam etmesi gerekiyor.

## Solution

MVP'nin çevrimdışı davranışı korunurken MVP 2'de eklenen dilimleme ve kalite kontrolü gibi yerel araçlar da internet veya Codex oturumu olmadan çalışır.

## User Stories

1. Oyun geliştiricisi olarak sheet’i çevrimdışı dilimlemek istiyorum. Böylece oturumsuz yerel düzenlemeyi sürdürebilirim.
2. Oyun geliştiricisi olarak teslimi çevrimdışı denetlemek istiyorum. Böylece AI işi açmadan sonucu sınayabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Yeni yerel araçlar MVP’deki çevrimdışı proje akışını kullanır. Sheet dilimleme ve kalite kontrolü AI işi başlatmaz.

## Testing Decisions

İnternet ve Codex oturumu yokken eski ve yeni yerel araçları çalıştırıp iş günlüğünü kontrol et.

- İnternet kesikken MVP'nin yerel akışı yeniden sınanır; grid, ölçek, palet, sheet dilimleme ve kalite kontrolü çalışır. Yeni yerel araçlar gereksiz AI işi veya oturum gereksinimi oluşturmaz.

- Ağ ve Codex oturumu kapalıyken kayıtlı girdilerle timeline/onion skin, sheet paketleme, dikiş ve eski atlas önizlemesi, 9-slice, iki zeminde VFX kontrolü, parallax önizlemesi ve kontur/gölge/dithering denenir. Yerel teslimlerde Godot, BMFont, PSD, Aseprite, medya, atlas/JSON, PNG dizisi, adlandırma ve toplu dışa aktarım sonuçları açılır. Her işlem için AI gönderim sayısı sıfırdır.
- Paketlenmiş MVP 2 kabulü aşağıdaki 95.02 kaydında, PRD 2 senaryosu ve ek kabul tablosuyla birlikte doğrulanır.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: yerel araç modülleri (`editing`, `exports`, `library`) davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- E2E (Playwright): paketlenmiş uygulamada ağ kapalıyken MVP ve MVP 2 yerel akışı.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

- Paket kabulünde native kontrollerin kapalı davranışı ile yerel alternatiflerin başarı koşulları ayrı doğrulanır: gerçek final/turn, yerel maskeli RGBA koruma, sekiz yön, görünür ownership, BMFont, seam/nine-slice, VFX alfa, yerel büyütme ve kaydedilmiş reçete tekrarında 0 yeni AI isteği. Semantik onay kullanıcıdadır.

## Out of Scope

- AI gerektiren işlemler bağlantı gerektirir; yerel araçların çevrimdışı garantisi bulut eşitlemesi veya bağlantısız AI üretimi değildir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/95-offline-mvp2-tools/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Offline Use of MVP 2 Local Tools](tickets/01-offline-use-of-mvp-2-local-tools.md)
- [02 — Verify the Packaged MVP 2 Scenario](tickets/02-verify-the-packaged-mvp-2-scenario.md)
