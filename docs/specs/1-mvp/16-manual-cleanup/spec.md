# 16 — Manual Cleanup

## Problem Statement

Arka plan temizliğinden sonra kenarda küçük kalıntılar kalabiliyor.

## Solution

Kullanıcı silgiyle kalıntıları temizler ve adımlarını geri alabilir.

## User Stories

1. Oyun geliştiricisi olarak tek bir kalıntıyı silmek istiyorum. Böylece harici araç açmadan adayı temizleyebilirim.
2. Oyun geliştiricisi olarak son silme hareketini geri almak istiyorum. Böylece özgün kaynağı koruyarak düzeltme yapabilirim.

## Implementation Decisions

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

Silgi ve geri alma açık düzenleme üzerinde çalışır. Kaynak ve onaylı revizyon korunur.

## Testing Decisions

Aynı kenar pikseli silmeden önce, silme sonrasında ve geri alındığında incelenir. İş günlüğünde AI gönderimi aranır.

- Kullanıcı bir PNG'deki istenmeyen kenar kalıntısını siler, son hareketi geri alır ve yeni AI işi oluşmadığını, Source ile onaylı Revision'ın değişmediğini görür.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `editing` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; çıkan PNG yeniden decode edilip RGBA değerleri karşılaştırılır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değiştiğinde `ci.yml / pixel-regression` çalışır.
- Önceki altyapı: Faz 10’un RGBA fixture’ları.

## Out of Scope

- Tam katmanlı çizim editörü veya genel piksel çizim yardımcıları dahil değildir. Kontur, gölge ve dithering MVP 2'ye aittir.

## Further Notes

- [Phase Context](../../../workflow/1-mvp/16-manual-cleanup/phase-context.md)
- [Product Requirements](../../../prd/1-mvp.md)
- MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Stage Decision](../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

### Local Tickets

- [01 — Manual Cleanup](tickets/01-manual-cleanup.md)
