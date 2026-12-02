# 02 — Pin the Input Versions Used by a Job

**What to build:** Dosya aynı yolda yeni içerikle değişse bile önceki işin görsel ve metin sürümleri kayıtla ilişkili kalır; kullanıcı yeni iş için eski ya da güncel sürümü seçer.

**Blocked by:**

- [74.01 Review the Context Sent to a Job](01-review-the-context-sent-to-a-job.md) — işe gönderilecek bağlamın görülebilir seçimleri.
- [17.01 Store the Image and Generation Record in the Project Folder](../../../1-mvp/17-library/tickets/01-store-the-image-and-generation-record-in-the-project-folder.md) — taşınabilir sürümlü Generation Record.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Kaynak aynı yolda değişse de kayıtta o günkü sürüm görünür ve yeni işte eski veya güncel sürüm seçilebilir.
- [ ] Seçili referans sürümleri ve kurallar gerçek Codex girdisi ve kaydıyla karşılaştırılır. Çıkarılan kural ve bağlanmayan hikâye notu gönderilmez; aynı yolda değişen görselden eski veya güncel sürüm sonradan seçilebilir.
- [ ] Kullanılan referansların hash’leri ve gerçek araç bildirimleri eşleşir; eksik/gönderilmemiş girdi açıkça ayrılır.

[Phase Specification](../spec.md)
