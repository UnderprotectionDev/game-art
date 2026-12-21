# MVP 5 · Automation & Delivery

Reçete, iş bağımlılığı, ara adım onayı, yeniden başlatma ve çoklu teslim. MVP 1–4’teki yerel çalışma ve teslim yüzeyleri aynı paketli projede regresyon kapsamına girer.

[MVP 5 PRD](../../../prd/mvp-05-automation-and-delivery.md) · [Spec 81–95](../../../specs/mvp-05-automation-and-delivery) · [Ortak tasarım haritası](../../README.md) · [Design System](../design-system.md)

**Durum.** Paper sayfaları ve ortak token’lar hazır. Artboard checklist’leri çizim kapsamını gösterir. Ürün çalışması [önceki paket kabulü (80.02)](../../../specs/mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) olumlu sonuçlandığında başlar. Ticket’lardaki önkoşullar iş sırasını belirler. Bu MVP’nin paketli sonuçları [kabul kaydında (95.02)](../../../specs/mvp-05-automation-and-delivery/95-offline-and-integrated-acceptance/tickets/02-verify-the-integrated-packaged-scenario.md) toplanır. [Paper klasörü](https://app.paper.design/files/01MABXVVXH617JKQSM91N9V6BY) · [Kullanım izni](../../../references/ai-access-validation.md#kullanım-izni)

## Paper sayfaları

| Sayfa | Ekran grupları | Grup | Planlanan artboard | Paper |
| --- | --- | ---: | ---: | --- |
| [33 · Recipes & Short Forms](33-recipes-and-short-forms.md) | Saved and built-in recipes · Short form for one recipe run | 2 | 4 | [Paper](https://app.paper.design/file/01MABXX213T5E3QADYVT1A91BY/Pa1) |
| [34 · Workflow Editor](34-workflow-editor.md) | Build and run a workflow · Publish short-form inputs and deliverable | 2 | 4 | [Paper](https://app.paper.design/file/01MABXX3G2K0QJNJJP4P71S4E7/Pa1) |
| [35 · Workflow Runs & Approvals](35-workflow-runs-and-approvals.md) | Dependencies and intermediate approval · First sample in a conditional batch · Resume from existing artifacts | 3 | 10 | [Paper](https://app.paper.design/file/01MABXX51VYW8D1FY93NCN348E/Pa1) |
| [36 · AI Assistant](36-ai-assistant.md) | Fill a recipe form · Fill the generation form | 2 | 5 | [Paper](https://app.paper.design/file/01MABXX6HV0YGTSJA7ZJTQVYPY/Pa1) |
| [37 · Export Formats](37-export-formats.md) | Animation media · Atlas, JSON and frame sequence · Aseprite delivery | 3 | 6 | [Paper](https://app.paper.design/file/01MABXX828K0SPEBWBQBM6PGJK/Pa1) |
| [38 · Batch Export & Naming](38-batch-export-and-naming.md) | Filename templates · Batch export | 2 | 5 | [Paper](https://app.paper.design/file/01MABXX9HKB9E09MBWNQ3V70BX/Pa1) |
| [39 · External Access States](39-external-access-states.md) | External request ownership | 1 | 2 | [Paper](https://app.paper.design/file/01MABXXB17Y6KYJ65HY36KXXMV/Pa1) |

Toplam 15 ekran grubu ve 36 planlanan artboard. Adlandırma `NN.M · Surface · Variant · Width` biçimini izler. 1440 px masaüstü çizim tabanı ve dar pencere uyarlaması [ortak çalışma düzeniyle](../../README.md#paper-çalışma-düzeni) ele alınır.

## Çizim sırası

| Yolculuk | Çizim sırası | Kullanıcı yolu |
| --- | --- | --- |
| Otomasyon | 33 → 34 → 35 → 36 | Hazır/kayıtlı Recipe kısa formu → node düzenleme → ara onay ve ilk sandık → paketleme hatasından devam → asistan formu. |
| Teslim | 37 → 38 | Klip formatlarını ve gerçek çıktılarını incele → adlandırma şablonu → seçili onaylı Revision’lardan toplu teslim. |
| Dış istemciler ve bütünleşik kabul | 39 → mevcut yüzeyler | Dört istemcide aynı çekirdek komutları → ikinci yazma ve yinelenen istek engeli → çevrimdışı yerel araçlar → 95.02. |

## Paper’da açık konular ve kabul sınırları

- [81.01](../../../specs/mvp-05-automation-and-delivery/81-job-dependencies/tickets/01-job-dependencies.md) reçeteye bağımlı olmadığı için yeni işte önkoşul seçiminin yeri Composer/Jobs üzerinde çizim kararıdır. [85.01](../../../specs/mvp-05-automation-and-delivery/85-batch-flow/tickets/01-batch-and-conditional-workflows.md) ilk örnek kapısının davranışını tanımlar; daha genel koşulların kapsamı spec kararı gerektirir.
- Preset, önceki iş ayarı, Recipe kısa formu ve asistan doldurması ortak form desenidir. Form dolumu kendi başına görsel üretim isteği oluşturmaz. [87.02](../../../specs/mvp-05-automation-and-delivery/87-assistant/tickets/02-fill-in-the-generation-form.md)’de sandık animasyonu için normal Composer’ın giriş varyantı çizimde belirlenir.
- [91.02](../../../specs/mvp-05-automation-and-delivery/91-aseprite-export/tickets/02-decide-the-aseprite-writer.md) gerçek Aseprite yazıcısını, [94.04](../../../specs/mvp-05-automation-and-delivery/94-external-access/tickets/04-decide-external-access-ownership-and-host-boundaries.md) tek yazma sahipliği ve dış host sınırını belirler. 39 yalnız mevcut yüzeylerdeki görünür iş/engel durumlarını planlar. Bir ayar yüzeyi ancak seçilen host sözleşmesi gerektirirse ürün tasarımına eklenir.
- Format bazında alfa ve kalite denetiminin teslim davranışı, ad çakışması ve kısmi toplu sonuç görünümü Paper’da tartışılır. [66.01](../../../specs/mvp-03-art-production-and-editing/66-quality-control/tickets/01-pre-delivery-quality-control.md) kontrol bileşimi yeniden kullanılır; formatların engel koşulu ilgili spec’e bağlanır.
- Kayıtlı girdilerle grid, timeline, dikiş, atlas, 9-slice, VFX, parallax, yerel maske ve teslimler mevcut yüzeylerde tekrar edilir. Çevrimdışı koşuda AI gönderim sayısı sıfırdır. [Spec 95](../../../specs/mvp-05-automation-and-delivery/95-offline-and-integrated-acceptance/spec.md) · [95.01 çevrimdışı regresyon](../../../specs/mvp-05-automation-and-delivery/95-offline-and-integrated-acceptance/tickets/01-verify-offline-local-tools.md) · [95.02 bütünleşik paket kabulü](../../../specs/mvp-05-automation-and-delivery/95-offline-and-integrated-acceptance/tickets/02-verify-the-integrated-packaged-scenario.md)

[Ürün kararları](../../../prd/decisions.md) · [Açık kararlar](../../../prd/open-decisions.md) · [Kapsam dışı](../../../prd/out-of-scope.md) · [Teknoloji yığını](../../../tech-stack.md)

## Ortak çizim verileri

Goblin saldırı Recipe Run’ı ve hazırlanan goblin_attack.png; ilk örnek 32 × 32 px sandık ve bekleyen dokuz eşya; Knight walk/attack ve knight_walk_01.png; aynı projede masaüstü ve dış istemci etkileşimi.

Artboard çizimi tamamlandıkça checklist güncellenir. Kullanıcı yolu, erişilebilir klavye rotası, görünür işlem uygunluğu ve kaynak/sonuç kimliği ilgili ticket ile kontrol edilir. Ürün kabulü paketli uygulama ve ilgili gerçek çıktı kanıtlarıyla kaydedilir.
