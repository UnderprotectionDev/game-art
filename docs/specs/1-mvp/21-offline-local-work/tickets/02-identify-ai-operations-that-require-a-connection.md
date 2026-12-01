# 02 — Identify AI Operations That Require a Connection

**What to build:** AI üretimi veya prompt düzenleme gibi bağlantı gerektiren işlemler açıkça kullanılamaz görünür; galeri ve yerel düzenleme bundan etkilenmez.

**Blocked by:**

- [17.02 Browse the Project Gallery](../../17-library/tickets/02-browse-the-project-gallery.md) — yeniden açılabilen proje galerisi.
- [19.01 Prompt-Based Image Editing](../../19-ai-prompt-edit/tickets/01-prompt-based-image-editing.md) — prompt düzenlemesinden doğan yeni aday.
- [03.03 Verify Image Tool Availability](../../03-codex-connection/tickets/03-verify-image-tool-availability.md) — oturumdaki görsel aracının doğrulama durumu.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] AI gerektiren işlemler bağlantı yokken kullanılamaz olarak bildirilir.
- [ ] Bağlantı yokken AI işlemi denendiğinde iş günlüğüne gönderim yazılmaz; galeri ve yerel araçlar etkin kalır.

[Phase Specification](../spec.md)
