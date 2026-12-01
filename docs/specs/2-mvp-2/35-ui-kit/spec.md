# 35 — UI Kits and State Images

## Problem Statement

Panel ve düğme durumları farklı zamanlarda hazır olabilir.

## Solution

Kullanıcı yazısız panel ve istenen düğme durumlarıyla oyun arayüzü hazırlar. Her durum ayrı onaylanır, eksik durum görünür ve yalnız o görsel tamamlanabilir.

## User Stories

1. Oyun geliştiricisi olarak yazısız UI kit üretmek istiyorum. Böylece oyunun metnini bağımsız yerleştirebilirim.
2. Oyun geliştiricisi olarak durumları ayrı onaylamak istiyorum. Böylece yalnız eksik görseli tamamlayabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 4. teslim diliminin ürün yolculuğuna katkı verir.

### Generate a Text-Free UI Kit

Panelde yazı ve harf kalıntısı olmadan görsel hazırlanır ki motor aynı PNG üzerinde farklı başlık kullanabilsin.

Panel yazı kalıntısı olmadan hazırlanır; düğme, çerçeve ve diğer arayüz görselleri üretilir.

### Approve Each State Image Separately

Hazır, beklemede ve kullanılamaz görselleri ayrı durumlar olarak ele alınır. İki onay diğer durumun tamamlanmış sayılmasına yol açmaz.

Her durum ayrı onaylanır; eksik durum görünür ve yalnız o üretilir.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Envanter paneli yazısız üretilir; büyü düğmesinin hazır ve beklemede onayından sonra kullanılamaz durumu eksik görünür ve sadece bu görsel tamamlanır.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `ui_kits` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: Gerçek Codex üretiminde panelde harf kalıntısı aranır. Durumların ayrı onayı ve eksik durum göstergesi projede denetlenir. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Panel içinde sabit başlık yoktur. Gerçek 9-slice ve Godot Theme teslimi kendi özelliklerine aittir; oyun arayüzü kodlanmaz.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [34.02 Verify Character Consistency Across Views and Motion](../34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md)

- [Phase Context](../../../workflow/2-mvp-2/35-ui-kit/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Generate a Text-Free UI Kit](tickets/01-generate-a-text-free-ui-kit.md)
- [02 — Approve Each State Image Separately](tickets/02-approve-each-state-image-separately.md)
