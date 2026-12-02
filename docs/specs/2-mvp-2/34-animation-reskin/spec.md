# 34 — Animation Reskinning

## Problem Statement

Bir karakterin hareketini başka bir karakter için yeniden hazırlamak istiyorum.

## Solution

Kullanıcı kaynak klibin görsel kareleri ve hareket tarifiyle başka bir karakter için yeni klip üretip oynatarak değerlendirir. Tek görsel desteğinde gönderilecek referansı seçer. İskelet veya uzman hareket aktarımı modeli kullanılmaz.

## User Stories

1. Oyun geliştiricisi olarak kaynak karelerle hareket tarifi vermek istiyorum. Böylece goblin için yeni yürüyüş üretebilirim.
2. Oyun geliştiricisi olarak gönderilecek kareyi seçmek istiyorum. Böylece tek görsel desteğinde de sonucu oynatıp değerlendirebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 3. teslim diliminin ürün yolculuğuna katkı verir.

Yeni klip hareket tarifi ve görsel karelerle üretilir. İki ayrı karakter/poz görseli doğrulanmış örnektir; üçüncü ve sonraki referanslar yalnız 30.02’nin doğrulanmış kapasite ve kayıt sözleşmesine göre etkinleşebilir. Hedef karakter ve seçilen hareket referansı ayrı rol ve kaynak sürümüyle iletilir; kapasite yetersizse kullanıcı gönderilecek görselleri seçer, sessiz kırpma yoktur. Kimlik ve hareket ayrı onaylanır.

## Testing Decisions

Şövalye yürüyüşünden üretilen goblin klibini oynat ve tek görsellik yolda gönderilen referansı doğrula.

- Onaylı şövalye yürüyüşünün kareleri ve hareket tarifiyle goblin klibi üretilir ve oynatılarak değerlendirilir. Tek görsel destekleniyorsa kullanıcı gönderilecek kareyi seçebilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `animations` ve `references` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Uzman hareket aktarımı, video/iskelet yönlendirme ve ayrı hareket modeli yoktur; görsel referanslı yeniden üretimdir.

- 3. dilimin bütünleşik kabulü 34.02 ticket’ında aynı proje üzerinden yürütülür.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [29.02 Verify the Terrain Delivery Slice](../29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md)

- [Phase Context](../../../workflow/2-mvp-2/34-animation-reskin/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Animation Reskinning](tickets/01-animation-reskinning.md)
- [02 — Verify Character Consistency Across Views and Motion](tickets/02-verify-character-consistency-across-views-and-motion.md)
