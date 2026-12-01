# 69 — External Archive Folder Linking

## Problem Statement

Arşiv diskinde aynı adla birden çok klip var ve tamamını projeye kopyalamak istemiyorum.

## Solution

Arşiv yerinde taranır, aynı adlı klipler yolları ve oynatılan önizlemeleriyle ayırt edilir. Yalnız seçilen sürüm projeye alınır, disk çıkarıldığında oynar ve erişilemeyen adayın kaynak yolu görünür.

## User Stories

1. Oyun geliştiricisi olarak arşivi yerinde taramak istiyorum. Böylece adayları yol ve önizlemeyle ayırabilirim.
2. Oyun geliştiricisi olarak seçtiğim sürümü içe almak istiyorum. Böylece disk çıkarıldığında da oynatabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

### Catalog an Archive in Place

Örnek harici disk arşivindeki yüzlerce çizim ve klip kaynağında taranır; aynı isim taşıyan farklı yollar ayrı gösterilir.

Bağlanan klasördeki dosyalar taşınmadan taranır; benzer adlar yollarıyla ayırt edilir.

### Import the Selected Archive Version

Kullanıcı oynatıp seçtiği arşiv sürümünü proje dosyalarına alır; kaynak diskin yokluğunda alınan klip oynarken alınmayan dosya ilişkisinin erişilemezliği anlaşılır.

Sadece seçilen sürüm proje içinde korunur; disk çıkarıldığında oynar, alınmayan adayın kaynağına erişilemediği gösterilir.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- 600 çizimlik harici disk yerinde kataloglanır; aynı adlı klipler yollarıyla ayrılır, yalnız seçilen sürüm içe alınır. Disk çıkarılıp proje yeniden açıldığında alınan klip oynar ve diğer kaynak erişilemez görünür.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `library` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: macOS’ta harici diskin çıkarılması. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- CI: SQLite/JSON şeması veya kayıt kodu değiştiğinde `ci.yml / migrations` çalışır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Arşivin tamamı projeye kopyalanmaz; harici özgün dosyalar değiştirilmez. Bulut senkronizasyonu ve otomatik ihtiyaç onayı yoktur.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/69-archive-folder-linking/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Catalog an Archive in Place](tickets/01-catalog-an-archive-in-place.md)
- [02 — Import the Selected Archive Version](tickets/02-import-the-selected-archive-version.md)
