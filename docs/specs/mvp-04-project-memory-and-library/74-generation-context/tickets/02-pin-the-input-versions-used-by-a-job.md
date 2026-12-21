# 02 — Pin the Input Versions Used by a Job

**What to build:** Dosya aynı yolda yeni içerikle değişse bile önceki işin görsel ve metin sürümleri kayıtla ilişkili kalır; kullanıcı yeni iş için eski ya da güncel sürümü seçer.

**Blocked by:**

- [74.01 Review the Context Sent to a Job](01-review-the-context-sent-to-a-job.md) — işe gönderilecek bağlamın görülebilir seçimleri.
- [17.01 Store the Image and Generation Record in the Project Folder](../../../mvp-01-single-image-production/17-library/tickets/01-store-the-image-and-generation-record-in-the-project-folder.md) — taşınabilir sürümlü Generation Record.

**Status:** ready-for-agent

**Start condition:** [MVP 3 paket kabulü (66.02)](../../../mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) olumlu sonuçlanır.

- [ ] Kaynak aynı yolda değişse de kayıtta o günkü sürüm görünür ve yeni işte eski veya güncel sürüm seçilebilir.
- [ ] Seçili referans sürümleri ve kurallar gerçek Codex girdisi ve kaydıyla karşılaştırılır. Çıkarılan kural ve bağlanmayan hikâye notu gönderilmez; aynı yolda değişen görselden eski veya güncel sürüm sonradan seçilebilir.
- [ ] Kullanılan referansların hash’leri ve gerçek araç bildirimleri eşleşir; eksik/gönderilmemiş girdi açıkça ayrılır.

[Phase Specification](../spec.md)
