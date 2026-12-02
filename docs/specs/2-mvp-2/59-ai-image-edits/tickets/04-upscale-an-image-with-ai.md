# 04 — Upscale an Image with AI

**What to build:** Eski çizim AI ile daha ayrıntılı/büyük yeni aday hâline gelir. Deterministik tam sayı ölçeklemeden farklıdır.

**Blocked by:**

- [19.01 Prompt-Based Image Editing](../../../1-mvp/19-ai-prompt-edit/tickets/01-prompt-based-image-editing.md) — prompt düzenlemesinden doğan yeni aday.
- [21.03 Verify the Packaged MVP in a Game](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Eski çizim AI ile seçilen büyük ölçüde yeni aday hâline gelir; işlem tam sayı ölçeklemeden ayrı bir eylem olarak sunulur.
- [ ] Sonuç yeni Candidate olarak gelir ve özgün görselin yanında incelenir; Source ve önceki onaylı Revision kullanıcı onayı olmadan değişmez.
- [ ] Bağlantı veya Codex oturumu yokken işlem AI gerektirdiğini bildirerek başlatılamaz.
- [ ] Gerçek Codex oturumunda bu düzenleme için kullanılan kaynak, kullanıcı tarifi ve elde edilen yeni aday karşılaştırılır. Sonuç ve gözlenen görsel değişiklik kabul kaydına işlenir.
- [ ] Kaynak ve teslim ölçüsünü, alfa ve en-boy oranını doğrula; yerel SR yeni AI sağlayıcı isteği değildir ve native çözünürlük gibi gösterilmez.
- [ ] Klasik örnekleme, saf SR, düşük güçlü hibrit ve kaynak-sadakati düzeltmesi bilinen küçültülmüş gerçek ikon ve sahne üzerinde karşılaştırılır; referans hata ölçüsü, süre, alfa ve kaynak roundtrip sadakati ayrı kaydedilir. Uygun olmayan SR sonucu otomatik onaylanmaz.

[Phase Specification](../spec.md)
