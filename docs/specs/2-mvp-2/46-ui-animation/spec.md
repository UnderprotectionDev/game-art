# 46 — UI Animation

## Problem Statement

Durağan bir UI öğesinin kısa vurgusunu hareket hâlinde görmem gerekiyor.

## Solution

İkon ve düğmelere parlama, dönme veya yanıp sönme gibi kısa UI animasyonları eklenir.

## User Stories

1. Oyun geliştiricisi olarak düğmeye kısa animasyon eklemek istiyorum. Böylece etkileşim durumunu vurgulayabilirim.
2. Oyun geliştiricisi olarak hareketi oynatmak istiyorum. Böylece parlama veya dönüşü değerlendirebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Kısa hareket mevcut ikon veya düğme görseline uygulanır.

## Testing Decisions

Örnek UI öğesini animasyonlu oynatıp seçilen etkinin görünümünü değerlendir.

- Altın ikonu için parlama klibi oluşturulur ve oynatılıp süreleri değerlendirilir; uygun kareler UI görselini bağımsız hareketli asset olarak kullanılabilir kılar.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `ui_kits` ve `animations` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Çalışan Godot UI animasyon kodu ya da Lottie teslimi yoktur; Animation Clip davranışını kullanır.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/46-ui-animation/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — UI Animation](tickets/01-ui-animation.md)
