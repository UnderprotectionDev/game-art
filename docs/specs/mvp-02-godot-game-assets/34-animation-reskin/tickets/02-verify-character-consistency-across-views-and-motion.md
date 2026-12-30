# 02 — Verify Character Consistency Across Views and Motion

**What to build:** MVP 2’nin 3. teslim dilimi için aynı örnek proje üzerinden uçtan uca kabul kaydı hazırla.

**Blocked by:**

- [34.01 Animation Reskinning](01-animation-reskinning.md)
- [33.02 Deliver Direction-Named Clips in SpriteFrames](../../33-multi-direction/tickets/02-deliver-direction-named-clips-in-spriteframes.md)

**Status:** implemented — verified locally on compiled and packaged macOS Electron with fake Codex and Godot 4.8 (30 Dec 2026)

**Start condition:** Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [29.02 Verify the Terrain Delivery Slice](../../29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md)

- [x] Aynı stilde üretilen goblini, onaylı şövalyenin yürüyüş karelerini ve hareket tarifini kullanarak yeniden hareketlendir. Karakter kartında yönleri, kamera açısını ve klipleri birlikte incele.
- [x] Yalnız reddedilen kuzeybatı yönü yenilenir. Godot tesliminde diğer yönler korunur. Goblin klibi, doğrulanan referans kapasitesine göre gönderilen girdilerle birlikte değerlendirilir.
- [x] Kullanılan girdiler, çıktı ve gözlenen sonuç kaydedilir. Başarısız kabulde sonraki dilim bekler.

[Kabul kaydı](../evidence/34-02-acceptance.md), aynı projede gönderilen girdileri, onaylanan Goblin klibini ve Godot'un sekiz yönü yeniden açıp oynattığını kaydeder.

[Phase Specification](../spec.md)
