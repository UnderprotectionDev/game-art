# 22 — Animation Clip Generation

## Problem Statement

Onaylı karakterim için hem hazır hem özel hareketleri deneyebilmem gerekiyor.

## Solution

Kullanıcı hazır hareketi seçer veya kendi hareketini tarif ederek onaylı karakterden animasyon kareleri üretir; anahtar kareleri belirler ve tek kareyi yeniden üretir.

## User Stories

1. Oyun geliştiricisi olarak bir hareket seçmek veya tarif etmek istiyorum. Böylece klip adayı oluşturabilirim.
2. Oyun geliştiricisi olarak tek kareyi yenilemek istiyorum. Böylece diğer kareleri koruyabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 1. teslim diliminin ürün yolculuğuna katkı verir.

İlk MVP 2 diliminde klip üretimi, düzenlenmiş oynatma ve hizalama, sprite sheet ve gerçek Godot 4 oynatma birlikte uçtan uca değerlendirilecektir.

### Generate Motion from a Preset or Description

Kullanıcı yürüyüş presetini seçebilir veya özel hareketi metinle anlatabilir; oluşan karelerin düzeni ve hareket tutarlılığı değerlendirilebilir.

Hareket presetinden ya da serbest tariften karakter klibi üretilir.

### Set Keyframes and Regenerate a Single Frame

Başlangıç, orta veya bitiş gibi anahtar kareler hareket için seçilir; kareye özgü tarifle sadece sorunlu kare yenilenebilir.

Anahtar kareler belirlenir ve klipteki tek bir kare yeniden üretilir.

### Decide the Frame Generation Strategy

Varsayılan strateji sheet-first ve hedefli tek kare yenilemedir. 22.03 bu stratejiyi ürün girdilerinde doğrular, gerekirse istisna profili belirler; 22.01 bu kabul kaydına bağlıdır.

### Uygulama kuralları

İlk teslimde onaylı karakter referansından tek hareket sheet’i; daha sonra yön referansları mevcutsa bunlar kullanılır. Eşit hücre ve boşluk tarif edilir; alfa ve hücre sınırları kontrol edilir, kesilen/karışan poz reddedilir. Hareket fazları ayrı sıralanır, ortak Target Size, ölçek, palet, pivot/ayak baseline ve root hareketi korunur. Bozuk kare veya yön yalnız o hücre için ayrı referanslı üretimle yenilenir; kalan kareler RGBA birebir. Sabit görüşte canonical head-core maskesi integer translation ile, uyumluysa nearest ölçekli veya daha küçük miğfer çekirdeğiyle kilitlenebilir; tam/ölçekli/kısmi/red ayrı durum, uyuşmazlık elle inceleme. Onaylı neutral tekrar kullanılabilir; bu yeni AI karesi değildir. Hareket ve kimlik kullanıcı onayı, özel iskelet/video yok.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Onaylı şövalyeden yürüyüş preseti ve özel hareket tarifiyle ayrı klip adayları elde edilir; anahtar kare ve tek kare yenileme ile hareket değerlendirilebilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `animations` ve `generation` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: fazın karar ticket’ındaki örnek girdiler, karşılaştırma çıktıları ve yazılı karar saklanır; sonraki ticket’lar bu örnekleri test fixture’ı olarak kullanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Özel iskelet veya video üretimi yoktur; sheet-first varsayımı ve hedefli kare yenileme uygulanır; istisnalar ürün deneyiyle doğrulanır.

## Further Notes

- [Phase Context](../../../workflow/2-mvp-2/22-animation-generation/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Generate Motion from a Preset or Description](tickets/01-generate-motion-from-a-preset-or-description.md)
- [02 — Set Keyframes and Regenerate a Single Frame](tickets/02-set-keyframes-and-regenerate-a-single-frame.md)
- [03 — Decide the Frame Generation Strategy](tickets/03-decide-the-frame-generation-strategy.md)
