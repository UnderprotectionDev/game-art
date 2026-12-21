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

Bu yetenek MVP 4 kapsamındadır.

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

Aşağıdaki kullanıcı işlemlerini ilgili ticket’ların kabul ölçütleri ve MVP senaryosu üzerinden doğrula.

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

- [Product Requirements](../../../prd/mvp-04-project-memory-and-library.md)
- [MVP 3 paket kabulü (66.02)](../../mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) olumlu sonuçlandığında MVP 4 çalışması başlar.

### Local Tickets

- [01 — Create an Asset Task List](tickets/01-create-an-asset-task-list.md)
- [02 — Start Generation from an Asset Task](tickets/02-start-generation-from-an-asset-task.md)
- [03 — Fulfill an Asset Task with an Approved Revision](tickets/03-fulfill-an-asset-task-with-an-approved-revision.md)
