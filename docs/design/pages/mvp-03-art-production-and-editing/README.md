# MVP 3 · Art Production & Editing

Karakter ve oyun görseli üretim seçenekleri, yerel düzenleme ve teslimden önce kalite denetimi. Onaylı Knight, Ormancı Platformer ve Ember 16 örnekleri MVP 2’den devam eder.

[MVP 3 PRD](../../../prd/mvp-03-art-production-and-editing.md) · [Spec 40–66](../../../specs/mvp-03-art-production-and-editing) · [Ortak tasarım haritası](../../README.md) · [Design System](../design-system.md)

**Durum.** Paper sayfaları ve ortak token’lar hazır. Artboard checklist’leri çizim kapsamını gösterir. Ürün çalışması [önceki paket kabulü (39.04)](../../../specs/mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) olumlu sonuçlandığında başlar. Ticket’lardaki önkoşullar iş sırasını belirler. Bu MVP’nin paketli sonuçları [kabul kaydında (66.02)](../../../specs/mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) toplanır. [Paper klasörü](https://app.paper.design/files/01MABXVS8997EE8DPSBFXNC872) · [Kullanım izni](../../../references/ai-access-validation.md#kullanım-izni)

## Paper sayfaları

| Sayfa | Ekran grupları | Grup | Planlanan artboard | Paper |
| --- | --- | ---: | ---: | --- |
| [18 · Character Art](18-character-art.md) | Portraits and expressions · Equipment layers · Item composition and variants | 3 | 6 | [Paper](https://app.paper.design/file/01MABXW9V2MJJ9MTJSMKX13SYC/Pa1) |
| [19 · Production Composer](19-production-composer.md) | Sketch and presets · Prompt and quality controls · Staged generation · Asset pack | 4 | 10 | [Paper](https://app.paper.design/file/01MABXWAMCH2PGPS6VV09XZR22/Pa1) |
| [20 · Motion Tools](20-motion-tools.md) | Equipment and UI playback · Cross-clip alignment and motion packs · Video to sprite sheet | 3 | 7 | [Paper](https://app.paper.design/file/01MABXWC6D5TW1ZSKYR15RK3MT/Pa1) |
| [21 · World & Game Art](21-world-and-game-art.md) | Concept and environment · Modular pieces and first-person view | 2 | 4 | [Paper](https://app.paper.design/file/01MABXWDT30F9NH1KA7JX2M02G/Pa1) |
| [22 · Pixel Fonts](22-pixel-fonts.md) | Glyph set and text preview · BMFont delivery | 2 | 5 | [Paper](https://app.paper.design/file/01MABXWFAEK5DFCBXGKF703Q8X/Pa1) |
| [23 · Layered Art & Parallax](23-layered-art-and-parallax.md) | Layer separation · Parallax preview and replacement · Layered delivery | 3 | 7 | [Paper](https://app.paper.design/file/01MABXWGV866FDBTHB4N7FQ0TE/Pa1) |
| [24 · Image Transformations](24-image-transformations.md) | Local masked edit · AI prompt transformations · Upscale and local comparison | 3 | 10 | [Paper](https://app.paper.design/file/01MABXWJDRJ6AGM36B3S16MGBV/Pa1) |
| [25 · Sheet Slicing & Pixel Finishing](25-sheet-slicing-and-pixel-finishing.md) | Irregular sprite sheet slicing · Outlines, shadows and dithering | 2 | 5 | [Paper](https://app.paper.design/file/01MABXWN6MGVFTBPWNS76HPRWM/Pa1) |
| [26 · Quality Control](26-quality-control.md) | Pre-delivery checks | 1 | 3 | [Paper](https://app.paper.design/file/01MABXWPRDTW5GECZ2P4H2GK62/Pa1) |

Toplam 23 ekran grubu ve 57 planlanan artboard. Adlandırma `NN.M · Surface · Variant · Width` biçimini izler. 1440 px masaüstü çizim tabanı ve dar pencere uyarlaması [ortak çalışma düzeniyle](../../README.md#paper-çalışma-düzeni) ele alınır.

## Çizim sırası

| Yolculuk | Çizim sırası | Kullanıcı yolu |
| --- | --- | --- |
| Karakter ve hareket | 18 → 19 → 20 | Knight portre/ifade → pelerin ve kılıç → kış varyantı → eskiz/preset → UI klibi, hareket paketi ve video sheet’i. |
| Dünya ve teslim | 21 → 22 → 23 | Konsept, çevre, oda kiti ve birinci şahıs görsel → Türkçe glif/BMFont → ayrılan ağaç, dağ ve gökyüzü → parallax ve PSD. |
| Düzenleme ve üretim kontrolü | 24 ve 19 | Yerel maske → tuval, ışık, metin, büyütme/onarım → prompt ve native kapalı durumlar → gerçek Job ilerlemesi. |
| Paket ve kalite | 19.4 → 25 → 26 | Tek brief paket → iksir ve kopuk parıltıyı grupla → yerel görünüm → teslim kontrolleri ve çevrimdışı tekrar. |

## Paper’da açık konular ve kabul sınırları

- [41.03](../../../specs/mvp-03-art-production-and-editing/41-layered-equipment/tickets/03-evaluate-the-equipment-layer-method.md) ekipman hizalaması, [53.04](../../../specs/mvp-03-art-production-and-editing/53-pixel-font/tickets/04-evaluate-the-pixel-font-pipeline.md) font yöntemi, [54.02](../../../specs/mvp-03-art-production-and-editing/54-layer-separation/tickets/02-evaluate-layer-separation-methods.md) katman ayırma, [57.02](../../../specs/mvp-03-art-production-and-editing/57-psd-layered-export/tickets/02-evaluate-psd-writers-for-layer-preservation.md) PSD yazıcısı ve [60.02](../../../specs/mvp-03-art-production-and-editing/60-prompt-enhancement/tickets/02-decide-how-unwanted-elements-become-prompt-text.md) prompt dönüşümü kendi deney ticket’larında çözülür. Kaçan sınır, bozuk çıktı ve uyumsuz format durumları ilgili artboard’larda gösterilir.
- Yerel SR için [59.04](../../../specs/mvp-03-art-production-and-editing/59-ai-image-edits/tickets/04-upscale-an-image-with-ai.md) bağlantı engeli ile aynı ticket’ın yerel inference ölçütü ayrıştırılmalı. Model seçimi, edinim ve lisans kararı Tech Stack ve gerçek örnek doğrulamasına bağlıdır. Paper yalnız mevcut AI yolu ve koşullu yerel karşılaştırmayı çizer.
- Katman ayırma ve düzensiz sheet, işaretle düzeltme desenini paylaşır. Yerel maskede aynı seçim araçları incelenir; maskenin RGBA birleştirme davranışı ayrıdır. Set inceleme deseni UI kit, ifade, modül ve eşya paketlerinde yeniden kullanılır.
- Paketli kabul; gerçek FFmpeg/ffprobe codec ve lisans kaydı, gerçek Godot oynatma/Parallax2D/BMFont, gerçek PSD açma ve çevrimdışı yerel işlemleri kanıtlar. [66.02](../../../specs/mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) için ayrı ekran açılmaz.

[Ürün kararları](../../../prd/decisions.md) · [Açık kararlar](../../../prd/open-decisions.md) · [Kapsam dışı](../../../prd/out-of-scope.md) · [Teknoloji yığını](../../../tech-stack.md)

## Ortak çizim verileri

32 px Knight miğferi, 64 px RGB-only iksir, onaylı Knight walk/attack ve pelerin katmanı; orman sahnesi ve dağ boşluğu; “Görev eşyaları” glif önizlemesi; iksir-parıltı-anahtar sheet’i.

Artboard çizimi tamamlandıkça checklist güncellenir. Kullanıcı yolu, erişilebilir klavye rotası, görünür işlem uygunluğu ve kaynak/sonuç kimliği ilgili ticket ile kontrol edilir. Ürün kabulü paketli uygulama ve ilgili gerçek çıktı kanıtlarıyla kaydedilir.
