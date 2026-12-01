# 03 — Deliver a BMFont

**What to build:** Bitmap font ile harf kodları, farklı harf genişlikleri ve boşluk bilgisi motorun okuyacağı biçimde taşınır; i ve m aynı genişliğe zorlanmaz.

**Blocked by:**

- [53.02 Complete Missing Glyphs](02-complete-missing-glyphs.md) — eksik karakterleri tamamlanmış atlas.
- [26.01 Godot 4 Animation Delivery](../../26-godot-clip/tickets/01-godot-4-animation-delivery.md) — motor kabulünde kullanılacak doğrulanmış Godot 4 sürümü.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Godot 4’te harf kodu, hücre, genişlik ve aralıklar doğru görünür; i ve m farklı genişliktedir, satır uzunluğu önizlemeyle aynıdır.
- [ ] Görev eşyaları metnindeki eksik Türkçe glifler tamamlanır. BMFont motor import'unda harf kodu, hücre ve aralık doğru okunur; satır uzunluğu yerel önizlemeyle eşleşir.

[Phase Specification](../spec.md)
