# MVP 4 · Project Memory & Library

Proje dokümanı, görsel ihtiyaçlar, dış arşiv ve sürümlü üretim girdileri. Ormancı Platformer’ın kayıtlı karakteri, klipleri ve Alevli profili başlangıç verisidir.

[MVP 4 PRD](../../../prd/mvp-04-project-memory-and-library.md) · [Spec 67–80](../../../specs/mvp-04-project-memory-and-library) · [Ortak tasarım haritası](../../README.md) · [Design System](../design-system.md)

**Durum.** Paper sayfaları ve ortak token’lar hazır. Artboard checklist’leri çizim kapsamını gösterir. Ürün çalışması [önceki paket kabulü (66.02)](../../../specs/mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) olumlu sonuçlandığında başlar. Ticket’lardaki önkoşullar iş sırasını belirler. Bu MVP’nin paketli sonuçları [kabul kaydında (80.02)](../../../specs/mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) toplanır. [Paper klasörü](https://app.paper.design/files/01MABXVTK7EXNF2EMK39FY4SZQ) · [Kullanım izni](../../../references/ai-access-validation.md#kullanım-izni)

## Paper sayfaları

| Sayfa | Ekran grupları | Grup | Planlanan artboard | Paper |
| --- | --- | ---: | ---: | --- |
| [27 · Design Document & Asset Tasks](27-design-document-and-asset-tasks.md) | Design document · Asset task progress and fulfillment | 2 | 5 | [Paper](https://app.paper.design/file/01MABXWRCQZ3B2GR3KCDWF4QZB/Pa1) |
| [28 · External Archive](28-external-archive.md) | Link and browse an archive · Compare and import a selected version | 2 | 6 | [Paper](https://app.paper.design/file/01MABXWSWE0SPN370TP5DVZF0F/Pa1) |
| [29 · Project Canvas & Memory](29-project-canvas-and-memory.md) | Project canvas · Project memory and rules | 2 | 4 | [Paper](https://app.paper.design/file/01MABXWVCS8NVKZE601GFS8K1H/Pa1) |
| [30 · Style & Generation Context](30-style-and-generation-context.md) | Profiles and theme defaults · Review and pin input versions · Reuse generation settings | 3 | 8 | [Paper](https://app.paper.design/file/01MABXWXF7702PYJ4KFD4YP98G/Pa1) |
| [31 · Library History & Reuse](31-library-history-and-reuse.md) | Version history · Trash and restore · Use across projects | 3 | 6 | [Paper](https://app.paper.design/file/01MABXWYZZ9ZAV6301V1H9PBM8/Pa1) |
| [32 · Delivery Status & Retention](32-delivery-status-and-retention.md) | Manual delivery status · Retention and cleanup | 2 | 4 | [Paper](https://app.paper.design/file/01MABXX0FM1XE39JH632HJXCX2/Pa1) |

Toplam 14 ekran grubu ve 33 planlanan artboard. Adlandırma `NN.M · Surface · Variant · Width` biçimini izler. 1440 px masaüstü çizim tabanı ve dar pencere uyarlaması [ortak çalışma düzeniyle](../../README.md#paper-çalışma-düzeni) ele alınır.

## Çizim sırası

| Yolculuk | Çizim sırası | Kullanıcı yolu |
| --- | --- | --- |
| İhtiyaç ve arşiv | 27 → 28 → 27.2 | Doküman → iki Goblin ihtiyacı → aynı adlı arşiv kliplerini oynat → seçili yürüyüşü bağla → disk çıkar ve saldırı işini açık tut. |
| Bağlam | 29 → 30 | Canvas ilişkileri ve proje kuralı → Alevli/Buz temaları → gönderilecek referansı sürümle seç → Generation Record’dan ayar yükle. |
| Kütüphane yaşam döngüsü | 31 → 32 | Revision geçmişi → çöp kutusu → proje başına seçilen sürüm → elle teslim durumu → bakım ve çevrimdışı yeniden açma. |

## Paper’da açık konular ve kabul sınırları

- [68.01](../../../specs/mvp-04-project-memory-and-library/68-asset-task-list/tickets/01-create-an-asset-task-list.md) dokümandan ihtiyaç çıkarma yöntemini seçmiyor. Yerel veya AI akışının uygunluk ve hata durumları yöntem netleşirken çizilir. [71.01](../../../specs/mvp-04-project-memory-and-library/71-project-canvas/tickets/01-project-canvas.md) React Flow seçimini kaydeder; Project Canvas’ın navigasyon yeri Paper’da seçilir.
- Sürüm seçme kalıbı arşiv, ihtiyaç, iş girdisi, sürüm geçmişi ve proje bağlantısında yeniden kullanılır. Onaylı Revision, kaynak sürümü ve etkin proje seçimi ilgili bağlamda açıkça adlandırılır.
- [80.01](../../../specs/mvp-04-project-memory-and-library/80-retention-cleanup/tickets/01-retention-and-cleanup.md) temizliğinde sabitlenmiş iş girdileri, başka projeye bağlı varlıklar ve korunması gereken arşiv sürümlerinin yaşam döngüsü doğrulanır. Çöp kutusu mevcut ayrı geri yükleme akışındadır. Sonraki MVP’nin Recipe Run artifact’ları bu aşamada eklenmez.
- [80.02](../../../specs/mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) aynı projede yeniden açma, dış disk yokluğu, sürüm izlenebilirliği ve çevrimdışı yerel işleri kanıtlar. Gerçek inputImages/hash eşleşmesi [74.02](../../../specs/mvp-04-project-memory-and-library/74-generation-context/tickets/02-pin-the-input-versions-used-by-a-job.md)’nin kabulünde sınanır.

[Ürün kararları](../../../prd/decisions.md) · [Açık kararlar](../../../prd/open-decisions.md) · [Kapsam dışı](../../../prd/out-of-scope.md) · [Teknoloji yığını](../../../tech-stack.md)

## Ortak çizim verileri

600 çizimlik kurgusal dış disk; farklı iki klasörde goblin_walk, açık goblin_attack ihtiyacı; Alevli ve Buz koleksiyonları; değişen zırh kaynak sürümü, 3/4 açı kuralı ve iki projeye bağlı ayrı Red Potion Revision seçimi.

Artboard çizimi tamamlandıkça checklist güncellenir. Kullanıcı yolu, erişilebilir klavye rotası, görünür işlem uygunluğu ve kaynak/sonuç kimliği ilgili ticket ile kontrol edilir. Ürün kabulü paketli uygulama ve ilgili gerçek çıktı kanıtlarıyla kaydedilir.
