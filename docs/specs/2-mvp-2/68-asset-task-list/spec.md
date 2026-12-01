# 68 — Asset Task List

## Problem Statement

Yapılacak bir çizim ile onu üretmek için başlatılan işin durumları karışabilir.

## Solution

Design Document veya kullanıcının ihtiyaçlarından ayrı Asset Task List oluşur; yapılacak, üretildi ve onaylandı durumları Generation Job ve Asset kimliğinden ayrıdır.

## User Stories

1. Oyun geliştiricisi olarak ihtiyaç listesi çıkarmak istiyorum. Böylece açık içerikleri izleyebilirim.
2. Oyun geliştiricisi olarak açık ihtiyaçtan iş başlatmak istiyorum. Böylece üretimi ilgili ihtiyaca bağlayabilirim.
3. Oyun geliştiricisi olarak onaylı görseli eşlemek istiyorum. Böylece hazır içeriği tekrar üretmekten kaçınabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

### Create an Asset Task List

Dokümandan goblin yürüyüş ve saldırı gereksinimleri gibi ayrı Asset Task kayıtları çıkarılır; kullanıcı ihtiyacın durumunu iş kuyruğundan bağımsız izler.

Tasarım dokümanından veya kullanıcı girdisinden kalıcı durum takipli Asset Task oluşur.

### Start Generation from an Asset Task

Henüz karşılanmayan ihtiyaç için üretim işi başlatılır; Generation Job kimliği Asset Task kimliğinin yerini almaz.

Açık ihtiyaç için yeni Generation Job başlatılabilir.

### Fulfill an Asset Task with an Approved Revision

Kullanıcı mevcut uygun görselin onaylı Revision'ını ihtiyaca bağlayarak yeni üretim gereksinimini ortadan kaldırabilir.

Uygun onaylı Revision ihtiyaca bağlanır ve yeniden üretim gerekmez.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Dokümandan goblin yürüyüş ve saldırı ihtiyaçları çıkarılır; üretim ve onay durumları ayrı takip edilir, mevcut uygun revizyon bağlanabilir. Kullanıcı açık saldırı ihtiyacından üretim işi başlatır.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `asset_tasks` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Asset Task bir Generation Job veya mevcut Asset değildir. Klasör adaylarını önerme ve eşleştirme ayrı akışta onay gerektirir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/68-asset-task-list/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Create an Asset Task List](tickets/01-create-an-asset-task-list.md)
- [02 — Start Generation from an Asset Task](tickets/02-start-generation-from-an-asset-task.md)
- [03 — Fulfill an Asset Task with an Approved Revision](tickets/03-fulfill-an-asset-task-with-an-approved-revision.md)
