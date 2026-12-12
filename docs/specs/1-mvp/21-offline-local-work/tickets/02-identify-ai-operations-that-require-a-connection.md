# 02 — Identify AI Operations That Require a Connection

**What to build:** AI üretimi veya prompt düzenleme gibi bağlantı gerektiren işlemler açıkça kullanılamaz görünür; galeri ve yerel düzenleme bundan etkilenmez.

**Blocked by:**

- [17.02 Browse the Project Gallery](../../17-library/tickets/02-browse-the-project-gallery.md) — yeniden açılabilen proje galerisi.
- [19.01 Prompt-Based Image Editing](../../19-ai-prompt-edit/tickets/01-prompt-based-image-editing.md) — prompt düzenlemesinden doğan yeni aday.
- [03.03 Verify Image Tool Availability](../../03-codex-connection/tickets/03-verify-image-tool-availability.md) — oturumdaki görsel aracının doğrulama durumu.

**Status:** ready-for-agent

- [ ] AI gerektiren işlemler bağlantı yokken kullanılamaz olarak bildirilir.
- [ ] Bağlantı yokken AI işlemi denendiğinde iş günlüğüne gönderim yazılmaz; galeri ve yerel araçlar etkin kalır.

**Paper 02 entegrasyon kanıtı (11 Aralık 2026):** Paketlenmiş Electron'da connection offline ve araç yok durumunda Generate disabled; Library erişilebilir, AI Connection'dan geri dönüş çalışır. Job gate açık Continue dışında yeni Job başlatmaz. Bu kanıt 19.01 AI Edit ve tüm 21.02 kabulünün yerine geçmez; bloke bağımlılık ve kabul kutuları korunur.

**Paper 04 entegrasyon kanıtı (12 Aralık 2026):** Paketlenmiş Electron'da Generate taslağı, bağlantı kesildiğinde veya araç kullanılamadığında korunur ve yeniden bağlantı otomatik gönderim yapmaz. AI Edit taslağı ve onaylı Revision önizlemesi açılır. 19.01'in üretim ve onay hattı eksik olduğundan 21.02 kabulü açık kalır.

[Phase Specification](../spec.md)
