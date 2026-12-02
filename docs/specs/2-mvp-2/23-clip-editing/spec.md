# 23 — Clip Editing and Playback

## Problem Statement

Yürüyüşte sıçrayan ayak veya yanlış süre ancak klip hareket hâlindeyken anlaşılabilir.

## Solution

Kullanıcı kareleri seçer, sıralar ve gizler, süreleri timeline'da ayarlar, döngüde oynatır ve pivotla ayak hizasını sabitler.

## User Stories

1. Oyun geliştiricisi olarak kareleri seçmek ve gizlemek istiyorum. Böylece oynatılacak sırayı belirleyebilirim.
2. Oyun geliştiricisi olarak timeline üzerinde süreleri ayarlamak istiyorum. Böylece basış ritmini denetleyebilirim.
3. Oyun geliştiricisi olarak döngüleri karşılaştırmak istiyorum. Böylece kasıtlı beklemeyi kusurdan ayırabilirim.
4. Oyun geliştiricisi olarak pivot ve ayağı hizalamak istiyorum. Böylece onaylanan klibi aynı hareketle açabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 1. teslim diliminin ürün yolculuğuna katkı verir.

Kare süreleri ve pivot Rust belge modelinde kalır. Canvas 2D’nin hedef kare süresini karşılamadığı ölçülürse PixiJS/WebGL2 değerlendirilir; bu geçiş şimdiden zorunlu sayılmaz.

### Select, Reorder, and Hide Frames

Kullanıcı klipte bir kareyi siler, yerini değiştirir veya gizler; gizli kare oynatma ve teslimde kullanılmaz.

Kareler silinir, sıralanır ve bozuk kare gizlenir.

### Edit Timing with the Timeline and Onion Skinning

Komşu kareler üst üste incelenir ve Frame süreleri ayrıdır; yere basış örneğinde bir kare komşusunun iki katı süre alır.

Kare süreleri ayarlanır ve komşu kareler onion skin ile görünür.

### Play and Compare Loops

Oynatma sırasında son kare ile ilk kare karşılaştırılır; yerel ölçüm olası sıçramayı işaretler ancak kasıtlı beklemeyi kabul edip etmeme kullanıcı kararıdır.

Olası takılmalar işaretlenir; son–ilk kare geçişi karşılaştırılıp son seçimi kullanıcı yapar.

### Align Pivots and Feet

Frame pivot ve hizalama ayarlarıyla ayak hattı ve konum tutarlı hâle getirilir; komşu kareler birlikte incelenir.

Pivot ile ayak çizgisi bütün karelerde sabitlenir.

### Uygulama kuralları

Kare sırası, görünürlük, süre, pivot, ayak baseline ve açık root height bağımsız düzenlenir. Yere basan kareler aynı taban, hava karesi seçilen root offset; clip canvas tüm kareleri kesmeden kapsar. Önceki neutral frame bitişte aynı PNG olarak kullanılabilir; yeni AI karesi sayılmaz. Loop ölçümü görsel takılmayı işaretler fakat otomatik doğal hareket onayı değildir.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Klipte bir kare gizlenir, basış süresi iki kat yapılır, kare sırası ve pivot değiştirilir; döngüde görülen ayak çizgisi ve süreler beklenen görünümü verir. Döngü uyarısı kasıtlı bekleme ile gerçek sıçrama örneklerinde sınanır.
- Kullanıcı düzenlenmiş klibi onaylar. Görünür kareler, sıra, süre ve pivotlar onaylı Revision ile yeniden açılır. Sonraki düzenlemeler yeniden onaya kadar bu Revision’ı korur.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `animations` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: Üç yürüyüş döngüsündeki gerçek sıçrama ve kasıtlı bekleme yerel oynatmada karşılaştırılır. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Animation Clip zamanlama bilgisini Sprite Sheet'ten ayrı tutar. Ara kare üretimi, collider, kemik ve özel hareket aktarımı yoktur.

## Further Notes

- [Phase Context](../../../workflow/2-mvp-2/23-clip-editing/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Select, Reorder, and Hide Frames](tickets/01-select-reorder-and-hide-frames.md)
- [02 — Edit Timing with the Timeline and Onion Skinning](tickets/02-edit-timing-with-the-timeline-and-onion-skinning.md)
- [03 — Play and Compare Loops](tickets/03-play-and-compare-loops.md)
- [04 — Align Pivots and Feet](tickets/04-align-pivots-and-feet.md)
