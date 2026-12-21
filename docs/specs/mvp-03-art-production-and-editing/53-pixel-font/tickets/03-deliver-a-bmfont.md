# 03 — Deliver a BMFont

**What to build:** Bitmap font ile harf kodları, farklı harf genişlikleri ve boşluk bilgisi motorun okuyacağı biçimde taşınır; i ve m aynı genişliğe zorlanmaz.

**Blocked by:**

- [53.02 Complete Missing Glyphs](02-complete-missing-glyphs.md) — eksik karakterleri tamamlanmış atlas.
- [25.01 Deliver to a Fixed Location in the Godot Project](../../../mvp-02-godot-game-assets/25-godot-delivery/tickets/01-deliver-to-a-fixed-location-in-the-godot-project.md) — hedef Godot uyumluluk matrisi; ilgili format kendi gerçek import testinde doğrulanır.

**Status:** ready-for-agent

**Start condition:** [MVP 2 paket kabulü (39.04)](../../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) olumlu sonuçlanır.

- [ ] Godot 4’te harf kodu, hücre, genişlik ve aralıklar doğru görünür; i ve m farklı genişliktedir, satır uzunluğu önizlemeyle aynıdır.
- [ ] Görev eşyaları metnindeki eksik Türkçe glifler tamamlanır. BMFont motor import'unda harf kodu, hücre ve aralık doğru okunur; satır uzunluğu yerel önizlemeyle eşleşir.
- [ ] Godot’ta ASCII+Türkçe glif kapsamı ve örnek metinlerin ölçüsü yerel önizlemeyle aynı; eksik/çakışan harf görünür.

[Phase Specification](../spec.md)
