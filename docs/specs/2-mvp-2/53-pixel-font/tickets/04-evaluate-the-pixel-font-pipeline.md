# 04 — Evaluate the Pixel Font Pipeline

**What to build:** Rust çekirdeğinde AI metin-bitmap glifleri, yerel doğrulama, atlas ve kerning varsayılan yöntemdir. “Görev eşyaları” metni ve Türkçe glifler üzerinde seçenekler denenip yazılı olarak karara bağlanır.

**Blocked by:**

- [21.03 Verify the Packaged MVP in a Game](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] “Görev eşyaları” metni için glifler seçeneklerle hazırlanır; harf başına genişlik ve aralık kaydedilir.
- [ ] Eksik Türkçe gliflerin mevcut çizgi kalınlığında tamamlanabildiği her seçenek için değerlendirilir.
- [ ] Yazılı karar seçilen yöntemi ve hangi adımın yerel, hangisinin AI ile yapıldığını içerir.
- [ ] AI bitmap satırlarını yerel hazırlama seçeneğiyle karşılaştır; gerekli codepoint, yakın/aynı şekil, baseline, advance ve güvenli kerning doğrula.
- [ ] Şemada eksik/tekrarlanan glif ve geçersiz 0/1 satırı reddedilir; alfanumerik gliflerin küçük yatay kaymalarla yakın benzerliği raporlanır ve kullanıcı yalnız şüpheli glifi düzenler. Diğer glifler birebir korunur.
- [ ] Gerçek izinli App-server metin turn’ü outputSchema ile küçük glif grubu döndürür; JSON schema ve glif doğrulaması yerelde yapılır. Destek yok/invalid schema/timeout/kota durumunda AI fonksiyonunun kullanılamaz veya başarısız olduğu gösterilir, manuel glif akışı çalışır, otomatik yeniden gönderim yoktur.

[Phase Specification](../spec.md)
