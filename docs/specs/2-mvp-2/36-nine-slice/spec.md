# 36 — Nine-Slice Panel and Title Preview

## Problem Statement

Panel genişlediğinde köşeler bozulabilir veya başlık taşabilir.

## Solution

Kullanıcı 9-slice sınırlarını ayarlar, aynı PNG üzerinde iki genişlik ve iki örnek başlıkla metnin sığdığını ve köşelerin biçimini koruduğunu görür.

## User Stories

1. Oyun geliştiricisi olarak 9-slice sınırlarını ayarlamak istiyorum. Böylece paneli farklı genişliklerde kullanabilirim.
2. Oyun geliştiricisi olarak iki başlığı önizlemek istiyorum. Böylece metnin ve köşelerin sığdığını görebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 4. teslim diliminin ürün yolculuğuna katkı verir.

Aynı panel PNG’sinde köşeleri koruyacak dilim sınırları kullanılır. Başlık, görselden ayrı önizlenir.

### Uygulama kuralları

Yerel nine-slice işleminde dört köşe değişmez, kenarlar ve merkez seçili yönteme göre uzatılır/döşenir. Dilim sınırları manuel düzeltilebilir; kaynak PNG ve metin ayrı, iki genişlik ve iki başlıkta taşma ve dört köşe RGBA eşitliği sınanır. Her panel için otomatik sınır garantisi yok.

## Testing Decisions

İki genişlik ve iki başlıkla köşe biçimini ve metnin sığmasını karşılaştır.

- Aynı yazısız PNG için dilim sınırları ayarlanarak dar Eşyalar ve geniş Görev eşyaları başlığı denenir; her iki örnekte metin sığar ve köşeler biçimini korur.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `ui_kits` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; çıkan PNG yeniden decode edilip RGBA değerleri karşılaştırılır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değiştiğinde `ci.yml / pixel-regression` çalışır.
- Önceki altyapı: Faz 10’un RGBA fixture’ları.

## Out of Scope

- 9-slice görsel önizlemesidir, font düzenleme veya çalışan UI bileşeni üretimi değildir; motor formatı ayrı teslimdir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [34.02 Verify Character Consistency Across Views and Motion](../34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md)

- [Phase Context](../../../workflow/2-mvp-2/36-nine-slice/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Nine-Slice Panel and Title Preview](tickets/01-nine-slice-panel-and-title-preview.md)
