# 02 — Change the Lighting

**What to build:** Orman sahnesi akşam ışığı gibi istenen yeni aydınlatmaya dönüştürülür; önceki onaylı görsel kullanıcı onayı olmadan değiştirilmez.

**Blocked by:**

- [19.01 Prompt-Based Image Editing](../../../1-mvp/19-ai-prompt-edit/tickets/01-prompt-based-image-editing.md) — prompt düzenlemesinden doğan yeni aday.
- [21.03 Verify the Packaged MVP in a Game](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Orman sahnesi “akşam ışığı” tarifiyle yeniden aydınlatılmış yeni aday olarak üretilir.
- [ ] Sonuç yeni Candidate olarak gelir ve özgün görselin yanında incelenir; Source ve önceki onaylı Revision kullanıcı onayı olmadan değişmez.
- [ ] Bağlantı veya Codex oturumu yokken işlem AI gerektirdiğini bildirerek başlatılamaz.
- [ ] Gerçek Codex oturumunda bu düzenleme için kullanılan kaynak, kullanıcı tarifi ve elde edilen yeni aday karşılaştırılır. Sonuç ve gözlenen görsel değişiklik kabul kaydına işlenir.

[Phase Specification](../spec.md)
