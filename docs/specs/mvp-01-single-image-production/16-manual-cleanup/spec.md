# 16 — Manual Cleanup

## Problem Statement

Arka plan temizliğinden sonra kenarda küçük kalıntılar kalabiliyor.

## Solution

Kullanıcı silgiyle kalıntıları temizler ve adımlarını geri alabilir.

## User Stories

1. Oyun geliştiricisi olarak tek bir kalıntıyı silmek istiyorum. Böylece harici araç açmadan adayı temizleyebilirim.
2. Oyun geliştiricisi olarak son silme hareketini geri almak istiyorum. Böylece özgün kaynağı koruyarak düzeltme yapabilirim.

## Implementation Decisions

Silgi ve geri alma açık düzenleme üzerinde çalışır. Kaynak ve onaylı revizyon korunur.

Grid → Integer Scale → Alpha zinciri hazırlanmış bir silgi girdisidir. Silgi, Alpha sonucu olan PNG'yi büyütülmüş ölçüsünde açar. Tamamlanmamış Target Size hazırlığı için mevcut uygunluk kuralı geçerlidir. Hedef boyutu hazırlanmamış sağlam bir görsel hasarlı sayılmaz: Silgi **Set the size first** der ve **Open Grid** sunar (`PREPARATION_REQUIRED`).

Fırça ölçüsü sprite pikselidir. Integer Scale sonrasında fırça katsayı kadar büyür ve blok sınırlarına oturur; bir sprite pikseli kısmen silinmez. 128 pikselden büyük görselde en küçük fırça uzun kenarın yaklaşık 1/256'sıdır.

Açık silgi taslağında Undo ve Redo (⌘Z, ⇧⌘Z) önce hareketleri, taslak yokken kayıtlı adımları gezer. Metin alanı odaktayken kısayol alana aittir.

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

- Tam katmanlı çizim editörü veya genel piksel çizim yardımcıları dahil değildir. Kontur, gölge ve dithering MVP 3’e aittir.

## Further Notes

- [Product Requirements](../../../prd/mvp-01-single-image-production.md)

### Local Tickets

- [01 — Manual Cleanup](tickets/01-manual-cleanup.md)
