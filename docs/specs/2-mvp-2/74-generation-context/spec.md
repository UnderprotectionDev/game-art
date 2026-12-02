# 74 — Generation Context and Versioned Inputs

## Problem Statement

Bir görsel değiştiğinde önceki üretime gerçekte hangi sürümün gittiği belirsizleşebilir.

## Solution

Kullanıcı üretimden önce işe gidecek referansları, sürümlerini ve kuralları görür ve yalnız o iş için değiştirir; kullanılan sürümler kaydedilir ve sonraki işte eski ya da güncel sürüm seçilir.

## User Stories

1. Oyun geliştiricisi olarak gönderilecek bağlamı incelemek istiyorum. Böylece yalnız bu işin girdilerini değiştirebilirim.
2. Oyun geliştiricisi olarak girdi sürümünü sabitlemek istiyorum. Böylece sonraki işte eski veya güncel sürümü seçebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

### Review the Context Sent to a Job

İşin öncesinde hangi referans sürümü ve hangi kuralın gerçekten gönderileceği görünür; kullanıcı açıyı yalnız bu üretimden çıkarabilir.

Yalnız seçilen girdiler kullanılır; çıkarılan kural ve bağlanmayan not işe girmez.

### Pin the Input Versions Used by a Job

Dosya aynı yolda yeni içerikle değişse bile önceki işin görsel ve metin sürümleri kayıtla ilişkili kalır; kullanıcı yeni iş için eski ya da güncel sürümü seçer.

Kaynak aynı yolda değişse de kayıtta o günkü sürüm görünür ve yeni işte eski veya güncel sürüm seçilebilir.

### Uygulama kuralları

App-server imageGeneration gerçek inputImages hash’leri varsa gönderilen sabitlenmiş referans hash’iyle karşılaştırılır; bulunmayan metadata doğrulanmış sayılmaz.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Seçili referans sürümleri ve kurallar gerçek Codex girdisi ve kaydıyla karşılaştırılır. Çıkarılan kural ve bağlanmayan hikâye notu gönderilmez; aynı yolda değişen görselden eski veya güncel sürüm sonradan seçilebilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `generation`, `project_memory` ve `references` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: ticket’larda gerçek sistemde yapılması istenen denemeler. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Yalnız seçilen girdiler kullanılır. İşe özgü değişiklik kalıcı proje kuralını veya kayıtlı reçeteyi kendiliğinden değiştirmez.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/74-generation-context/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Review the Context Sent to a Job](tickets/01-review-the-context-sent-to-a-job.md)
- [02 — Pin the Input Versions Used by a Job](tickets/02-pin-the-input-versions-used-by-a-job.md)
