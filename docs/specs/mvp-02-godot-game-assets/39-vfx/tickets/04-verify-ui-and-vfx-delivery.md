# 04 — Verify UI and VFX Delivery

**What to build:** Aynı örnek proje üzerinden [MVP 2 senaryosunun](../../../../prd/mvp-02-godot-game-assets.md#senaryo) paketli ve çevrimdışı kabul kaydını hazırla. İlk üç kontrolün kanıtlarını ilişkilendir.

**Blocked by:**

- [39.03 Check Color Fringing and Transparency on Two Backgrounds](03-check-color-fringing-and-transparency-on-two-backgrounds.md)
- [38.01 Godot 4 UI Theme Delivery](../../38-godot-theme/tickets/01-godot-4-ui-theme-delivery.md)

**Status:** implemented — verified on a locally packaged Windows Electron with fake Codex and Godot 4.8; packaged macOS run open, so MVP 2 acceptance stays open (31 Dec 2026)

**Start condition:** Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [34.02 Verify Character Consistency Across Views and Motion](../../34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md)

- [x] İki genişlikte yazısız paneli ve başlıklarını doğrula. Üç düğme durumunu onayla, manifest yollarını aç ve yalnız değişen durumu aynı Godot sahnesine yeniden teslim et.
- [x] Tek şeffaf büyü sheet’i kar ve mağara zemininde oynatılır. Dış halkanın rengi ve kademeli saydamlığı iki zeminde de korunur.
- [ ] Ağ ve Codex oturumu kapalıyken paketli uygulamada mevcut projeyi aç. Kayıtlı girdilerden timeline/onion skin, hizalama, sprite sheet, dikiş ve eski atlas önizlemesi, 9-slice, iki zeminde VFX kontrolü ve yerel Godot teslimini doğrula. İş günlüğünde AI gönderimi yoktur.
- [x] Yürüyüş, arazi, karakter, UI, VFX ve çevrimdışı sonuçları kullanılan girdiler ve kanıt konumlarıyla kaydet. Açık koşulsuz ölçüt varsa MVP 2 kabulü açık kalır.

**Kabul kanıtı (31 Aralık 2026).** [39.04 kaydı](../evidence/39-04-acceptance.md) sonuçları, girdileri ve dört dilimin kanıtlarını içerir. Üçüncü ölçütteki işlerin hepsi paketli Windows uygulamasında geçti. Yayımlanan platform macOS olduğu için ölçüt, aynı yolculuk paketli macOS uygulamasında geçene kadar açık kalır. Bilgisayarın ağı kesilmedi, uygulama çevrimdışı moda alındı. Bu yüzden MVP 2 kabulü de açıktır.

[Phase Specification](../spec.md)
