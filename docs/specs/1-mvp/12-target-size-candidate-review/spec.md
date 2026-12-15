# 12 — Candidate Comparison at Target Size

## Problem Statement

Büyük kaynakta iyi görünen bir aday hedef grid’de okunaksız olabilir.

## Solution

Pixel art adayları onaydan önce özgün görselin yanında otomatik grid düzeltmeli hedef ölçü hâliyle karşılaştırılır; belirsiz tespit işaretlenir ve elle ayarlanır.

## User Stories

1. Oyun geliştiricisi olarak adayları hedef ölçüde yan yana incelemek istiyorum. Böylece oyunda okunacak çizimi seçebilirim.
2. Oyun geliştiricisi olarak belirsiz grid’i elle düzeltmek istiyorum. Böylece yalnız seçtiğim adayın önizlemesini değiştirebilirim.

## Implementation Decisions

### Preview Candidates at Target Size

Dört adayın büyük özgün görseli yanında hedef ölçüdeki otomatik düzeltme gösterilir. Kılıç ucu gibi ayrıntılar seçime esas olur.

Her aday özgün, hedef ölçülü 1:1 ve büyütülmüş hâliyle yeni AI işi açmadan gösterilir.

### Adjust an Uncertain Grid Manually

Belirsiz adayda piksel ölçüsü ve kayma elle değiştirilir; sadece ilgili adayın yerel önizlemesi yenilenir ve diğerleri korunur.

Grid belirsiz aday işaretlenir ve kullanıcı o adayın piksel ölçüsü ile kaymasını değiştirince önizleme yenilenir.

### Evaluate Grid Detection on Sample Candidates

Otomatik grid tespitinin Codex adaylarındaki doğruluğu ve belirsiz tespit ölçütü açık karardır (EDIT-008, GEN-026). 12.03 bunu örnek adaylarla karara bağlar; 12.01 ve 12.02 bu karara bağlıdır.

### Uygulama kuralları

Her aday özgün Source yanında, seçilen 16/32/64/128 px hedefinde hazırlanıp 1:1 ve gerektiğinde nearest büyütülmüş önizleme ile gösterilir. Grid pitch/phase, palet, alfa ve ölçü denetlenir; yanlış grid veya siluet belirsizliğinde manuel düzeltilir. Özgün kaynak yeniden kullanılabilir, önizleme değişikliği yeni AI işine dönüşmez. Aday seçimi hedef oyundaki okunabilirlikten yapılır; native quality seçimi veya otomatik estetik skor vaat edilmez.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Dört adayın özgün ve düzeltilmiş 32×32 görüntüleri incelenir; bulanık aday belirsiz işaretlenip yalnız o adayın grid parametresi değiştirilir. Seçim yeni AI işi oluşturmadan doğru görsel durumu onaya taşır.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `editing` ve `generation` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: ticket’larda gerçek sistemde yapılması istenen denemeler. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- Manuel kanıt (karar): fazın karar ticket’ındaki örnek girdiler, karşılaştırma çıktıları ve yazılı karar saklanır; sonraki ticket’lar bu örnekleri test fixture’ı olarak kullanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Adayın özgün Source'u saklanır; onay, ayrı özellik olarak verilir. MVP belirsiz grid ölçütü [12.03 kararındadır](tickets/03-evaluate-grid-detection-on-sample-candidates.md); yeni örneklerle yeniden kalibre edilebilir.

## Further Notes

- [Phase Context](../../../workflow/1-mvp/12-target-size-candidate-review/phase-context.md)
- [Product Requirements](../../../prd/1-mvp.md)

### Local Tickets

- [01 — Preview Candidates at Target Size](tickets/01-preview-candidates-at-target-size.md)
- [02 — Adjust an Uncertain Grid Manually](tickets/02-adjust-an-uncertain-grid-manually.md)
- [03 — Evaluate Grid Detection on Sample Candidates](tickets/03-evaluate-grid-detection-on-sample-candidates.md)
