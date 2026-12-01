# 82 — Generation Recipes and Short Forms

## Problem Statement

Aynı üretim zincirini başka karakterle çalıştırırken ilk teslimi korumam gerekiyor.

## Solution

Kullanıcı üretim zincirini reçete olarak kaydeder, hazır reçeteleri ayrı sihirbaz olmadan kısa formdan çalıştırır ve işe gidecek girdileri yalnız o çalıştırma için değiştirir.

## User Stories

1. Oyun geliştiricisi olarak zinciri reçete olarak saklamak istiyorum. Böylece adımları tekrar kullanabilirim.
2. Oyun geliştiricisi olarak çalıştırmaya özel girdiler seçmek istiyorum. Böylece kayıtlı tarifi koruyabilirim.
3. Oyun geliştiricisi olarak hazır reçeteyi kısa formdan başlatmak istiyorum. Böylece ayrı sihirbaz açmadan teslim alabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

### Save a Generation Sequence as a Recipe

Çalışan üretim ve düzeltme adımları değiştirilebilir girdileri ve seçilen teslimiyle tanımlanır; daha sonra aynı Recipe tekrar çalıştırılabilir.

"Karakter üret, arka planı kaldır, sheet yap" zinciri reçete olur.

### Set Inputs for a Single Recipe Run

Kısa formda ikinci karakter ve işe gönderilecek bağlam seçildiğinde seçim tek Recipe Run'a aittir; kayıtlı reçete veya şövalye teslimi değiştirilmez.

Formdaki seçimler o işe aittir ve kayıtlı reçeteye yazılmaz.

### Run a Built-In Recipe from Its Short Form

Kullanıcı uygulamayla gelen karakter–yürüyüş–sheet reçetesini ayrı bir sihirbaz açmadan kısa formda seçip başlatabilir.

Uygulamayla gelen reçete kısa formdan çalışır ve iş normal iş kaydına düşer.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Hazır karakter–yürüyüş–sheet reçetesi formdan çalışır; bu fazda kaydedilen üretim ve temizleme zinciri ikinci karakterle çalıştırılınca ayrı teslim oluşur, önceki teslim ve kayıtlı Recipe değişmez.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `recipes` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: SQLite/JSON şeması veya kayıt kodu değiştiğinde `ci.yml / migrations` çalışır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Ayrı sihirbaz ekranı yoktur. Recipe Run ile Recipe tanımı ayrıdır; bağımlılıklar, ara onay, devam ve koşullu toplu çalışma ayrı özelliklerdir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/82-recipes/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Save a Generation Sequence as a Recipe](tickets/01-save-a-generation-sequence-as-a-recipe.md)
- [02 — Set Inputs for a Single Recipe Run](tickets/02-set-inputs-for-a-single-recipe-run.md)
- [03 — Run a Built-In Recipe from Its Short Form](tickets/03-run-a-built-in-recipe-from-its-short-form.md)
