# 59 — AI Image Transformations

## Problem Statement

Aynı kaynak üzerinde farklı AI düzeltmelerini özgün çalışmayı koruyarak denemem gerekiyor.

## Solution

Mevcut görsel AI ile tuval genişletme, ışık değiştirme, metin düzenleme, büyütme ve onarım işlemlerinden geçirilerek yeni aday üretilir.

## User Stories

1. Oyun geliştiricisi olarak tuvali genişletmek istiyorum. Böylece sahneyi yeni alanla değerlendirebilirim.
2. Oyun geliştiricisi olarak işığı değiştirmek istiyorum. Böylece farklı aydınlatmayı inceleyebilirim.
3. Oyun geliştiricisi olarak görseldeki yazıyı değiştirmek istiyorum. Böylece tabela çevirisini görebilirim.
4. Oyun geliştiricisi olarak AI ile büyütmek istiyorum. Böylece daha büyük adayı karşılaştırabilirim.
5. Oyun geliştiricisi olarak çizimi onarmak istiyorum. Böylece temizlenmiş adayı seçebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

### Extend the Canvas

Kullanıcı sahnenin mevcut kadrajını genişletmek istediğinde yeni kenar içeriği AI ile oluşturulur ve sonuç Candidate olarak korunur.

Görselin tuvali kenarlarına doğru tutarlı biçimde genişletilir.

### Change the Lighting

Orman sahnesi akşam ışığı gibi istenen yeni aydınlatmaya dönüştürülür; önceki onaylı görsel kullanıcı onayı olmadan değiştirilmez.

Sahne ışığı akşam ışığı gibi yeni bir ışığa çevrilir.

### Edit Text in an Image

Mevcut tabeladaki yazı değiştirilir veya başka dile çevrilir ve kullanıcı çıkan görseli inceler.

Tabeladaki yazı düzenlenir veya çevrilir.

### Upscale an Image with AI

Eski çizim AI ile daha ayrıntılı/büyük yeni aday hâline gelir. Deterministik tam sayı ölçeklemeden farklıdır.

Eski bir çizim AI ile büyütülür.

### Restore and Denoise an Image

Yıpranmış veya gürültülü çizimde AI onarım sonucu yeni aday olarak alınır ve kaynak korunur.

Görseldeki bozulma ve gürültü onarılır.

### Uygulama kuralları

Büyütmede başlangıç profili oran korumalı Lanczos ve kaynak alfa örneklemesidir. İsteğe bağlı yerel açık kaynak öğrenilmiş SR (Real-ESRGAN aday yöntem) renk detayı çıkarır; görüntüde görünmeyen detayın tahminidir. Kaynak alfa ayrı yeniden örneklenir, saydam RGB kenarları matte oluşturmadan hazırlanır. Klasik ve öğrenilmiş sonuçlar düşük güçte hibritle karşılaştırılır, gerektiğinde kaynak çözünürlüğüne indirilen farkın premultiplied RGB üzerine geri uygulanmasıyla kaynak sadakati iyileştirilir. Saf SR, hibrit ve klasik sonuçları aynı hedefte göster; kullanıcı seçer. Model, lisans, yürütme ve sürüm ürün kabulünde doğrulanır; model edinimi ile yerel inference ayrıdır, inference ayrı ücretli API gerektirmez. 2048×2048 ve 3840×2160 exact PNG, kaynak/türev ayrı; alfa ve oran korunur. Bilinen küçültülmüş gerçek örnekte referans MAE/kenar hatası ve gerçek hedefte kaynak roundtrip farkı ölçülür; daha büyük boyut native detay veya estetik garanti değildir. Pixel art integer ölçekleme ayrı.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Örnek sahne genişletilir, ışık değiştirilir, tabela yazısı çevrilir, eski çizim büyütülür ve onarılır; her işlem yeni aday üretir ve özgün/önceki onaylı içerik korunur.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `generation` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Her işlem AI erişimine bağlıdır. Yerel deterministik büyütme ve koşullu maskeli düzenleme ayrı feature'dır; tam katmanlı editör değildir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/59-ai-image-edits/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Extend the Canvas](tickets/01-extend-the-canvas.md)
- [02 — Change the Lighting](tickets/02-change-the-lighting.md)
- [03 — Edit Text in an Image](tickets/03-edit-text-in-an-image.md)
- [04 — Upscale an Image with AI](tickets/04-upscale-an-image-with-ai.md)
- [05 — Restore and Denoise an Image](tickets/05-restore-and-denoise-an-image.md)
