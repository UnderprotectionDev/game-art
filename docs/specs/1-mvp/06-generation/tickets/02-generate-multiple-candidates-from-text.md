# 02 — Generate Multiple Candidates from Text

**What to build:** Ayşe şövalye, sandık veya iksir tarif eder; pixel art/HD seçimi, hedef ölçü ve aday sayısı Generation Job girdilerine ayrıştırılır.

**Blocked by:**

- [06.01 List Supported Generation Controls](01-list-supported-generation-controls.md) — oturum için sunulabilen üretim kontrolleri.
- [05.01 Track Queue and Candidate Slot Progress](../../05-generation-jobs/tickets/01-track-queue-and-candidate-slot-progress.md) — iş, aday sırası ve gönderim günlüğü.

**Status:** ready-for-agent

- [ ] Tarif, hedef ölçü, grid ve sanat türüyle istenen aday sayısı karşılanır; dört aday ayrı sağlayıcı istekleriyle üretilebilir.
- [ ] Her adayın Source’u ve üretimi açıklayan sürümlü Generation Record proje klasöründe saklanır. Kayıttan prompt, ayarlar, kullanılan referans ve Generation Attempt bulunabilir.
- [ ] Yaratık ve NPC tarifleri de bağımsız Candidate üretir. Gerçek Codex çıktısının Source ve Generation Record kimlikleri aynı iş günlüğündeki aday sırası ve denemeyle eşleşir.
- [ ] Araç önceden sorgulanamıyorsa gerçek Codex yolunda sabit bir tarifle ilk iş çalıştırılır. Gözlenen sonuç bağlantı ekranındaki araç durumuna yansır.
- [ ] Dört aday ayrı App-server turn’leriyle izlenir; gerçek PNG ve turn durumu ayrı kaydedilir.

[Phase Specification](../spec.md)
