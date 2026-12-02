# 38 — Godot 4 UI Theme Delivery

## Problem Statement

Oyun temasında bir düğme durumunu değiştirmek diğer bağlantıları bozmamalı.

## Solution

Theme dosyasında dilim sınırları, normal ve devre dışı görünümler hazırdır. Beklemede durumu ayrı PNG ve manifest kaydıyla gelir, tek durum yeniden teslim edildiğinde diğer bağlantılar korunur.

## User Stories

1. Oyun geliştiricisi olarak dilimli paneli ve düğme durumlarını Theme ile almak istiyorum. Böylece Godot arayüzünü kurabilirim.
2. Oyun geliştiricisi olarak beklemede görselini ayrı teslim etmek istiyorum. Böylece ilgili kaydı bağımsız güncelleyebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 4. teslim diliminin ürün yolculuğuna katkı verir.

Panel sınırları ve desteklenen düğme durumları Theme’e taşınır. Beklemede durumu ayrı PNG ve manifest girdisiyle izlenir.

### Uygulama kuralları

Onaylı UI nine-slice sınırları StyleBoxTexture ve Theme kaynaklarına aktarılır. Motorun tanımadığı durum ayrı PNG/manifest; yalnız seçilen durumun yeniden teslimi diğer dosya/resource yollarını değiştirmez. Gerçek Godot import ile iki boyutta köşe/kenar korunumu ve durum eşlemesi sınanır.

## Testing Decisions

Godot’ta Theme’i uygula ve tek durum güncellendiğinde diğer sahne bağlantılarını kontrol et.

- Godot 4'te aynı panel görseli ile iki başlık ve genişlik denenir; normal/devre dışı eşlemeleri doğru çalışır. Beklemede görseli aynı res:// yoluna yeniden teslim edilince mevcut üç durum bağlantısı korunur.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `exports` ve `ui_kits` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: teslim edilen dosyaların gerçek bir Godot 4 projesine içe aktarılması. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- Önceki altyapı: Faz 25’in örnek Godot 4 projesi.

## Out of Scope

- Godot'da karşılığı olmayan durum ayrı PNG ve manifest kaydıdır; oyun kodunda gösterimini kullanıcı yapar. Motor eklentisi ve diğer motorlar dahil değildir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [34.02 Verify Character Consistency Across Views and Motion](../34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md)

- [Phase Context](../../../workflow/2-mvp-2/38-godot-theme/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Godot 4 UI Theme Delivery](tickets/01-godot-4-ui-theme-delivery.md)
