# 01 — Review the Context Sent to a Job

**What to build:** İşin öncesinde hangi referans sürümü ve hangi kuralın gerçekten gönderileceği görünür; kullanıcı açıyı yalnız bu üretimden çıkarabilir.

**Blocked by:**

- [30.01 Save Style and Content Reference Sets](../../../mvp-02-godot-game-assets/30-reference-sets/tickets/01-save-style-and-content-reference-sets.md) — amaçlarıyla saklanmış referans görselleri.
- [73.01 Project Memory and Rules](../../73-project-memory/tickets/01-project-memory-and-rules.md) — seçilebilir kalıcı proje kuralları.
- [06.03 Generate a Candidate from a Reference](../../../mvp-01-single-image-production/06-generation/tickets/03-generate-a-candidate-from-a-reference.md) — görsel referansla yeni aday üretimi.

**Status:** ready-for-agent

**Start condition:** [MVP 3 paket kabulü (66.02)](../../../mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) olumlu sonuçlanır.

- [ ] Yalnız seçilen girdiler kullanılır; çıkarılan kural ve bağlanmayan not işe girmez.
- [ ] Üretim ekranında seçilen çizimin sürümü ve “karakterler 3/4 açıdan çizilir” kuralı görünür; kural yalnız bu işten çıkarılabilir ve projede sonraki işler için kalır.
- [ ] İş öncesinde gösterilen dosya sürümleri ve metinler, seçilen programatik yola sağlanan gerçek girdiler ve üretim kaydıyla aynıdır.

[Phase Specification](../spec.md)
