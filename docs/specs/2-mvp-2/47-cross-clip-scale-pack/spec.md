# 47 — Cross-Clip Alignment and Motion Packs

## Problem Statement

Ayrı hazırlanan yürüyüş ve saldırı arasında gövde boyu veya ayak konumu sıçrayabilir.

## Solution

Aynı karakterin klipleri karşılaştırılıp kasıtlı poz farkları korunarak ölçek ve ayak hizası düzeltilebilir; klipler ortak hücre ölçüsünde adlandırılmış hareket paketine toplanır.

## User Stories

1. Oyun geliştiricisi olarak klipleri art arda karşılaştırmak istiyorum. Böylece kasıtlı pozu koruyarak hizayı düzeltebilirim.
2. Oyun geliştiricisi olarak ortak hücreli hareket paketi almak istiyorum. Böylece aynı geçişi Godot’ta oynatabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

### Align Character Scale and Feet Across Clips

Yürüyüş ve saldırı klibi art arda oynatılır; kasıtlı eğilme veya sıçrama korunarak gövde boyu ve ayak hizası tutarlılaştırılır.

Saldırı klibinin ölçeği ve ayak hizası yürüyüşle karşılaştırılarak düzeltilir.

### Build a Motion Pack

Karakterin klipleri adlandırılmış ortak hücreli pakete alınır; yürüyüş ve saldırı ayrı hareketler olarak sürelerini korur.

Klipler ortak hücre ölçüsüyle karaktere bağlı pakette toplanır.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Yürüyüş ile saldırı art arda oynatılır; kasıtlı eğilme/sıçrama korunurken ölçek ve ayak hizası düzeltilir, ortak hücreli adlandırılmış paket hazırlanır.
- İki klip Godot 4’e teslim edilir. Yürüyüşten saldırıya geçildiğinde gövde boyu ve yere basan ayağın konumu uygulamadaki önizlemeyle eşleşir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `animations` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; çıkan PNG yeniden decode edilip RGBA değerleri karşılaştırılır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: teslim edilen dosyaların gerçek bir Godot 4 projesine içe aktarılması. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- CI: Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değiştiğinde `ci.yml / pixel-regression` çalışır.
- Önceki altyapı: Faz 10’un RGBA fixture’ları; Faz 25’in örnek Godot 4 projesi.

## Out of Scope

- Bu klipler arası tutarlılık ve paketlemedir; motor çarpışma gövdesi veya animasyon reskin modeli değildir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/47-cross-clip-scale-pack/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Align Character Scale and Feet Across Clips](tickets/01-align-character-scale-and-feet-across-clips.md)
- [02 — Build a Motion Pack](tickets/02-build-a-motion-pack.md)
