# 02 — Generate with Character and Pose References

**What to build:** Onaylı şövalye ile saldırı pozu ayrı görseller olarak destekleniyorsa birlikte seçilir. Tek görsel desteğinde gönderilecek görsel açıkça gösterilir ve değiştirilebilir.

**Blocked by:**

- [30.01 Save Style and Content Reference Sets](01-save-style-and-content-reference-sets.md) — amaçlarıyla saklanmış referans görselleri.
- [02.01 Character and Pose Reference Experiment](../../../0-ai-access/02-multi-reference-experiment/tickets/01-character-and-pose-reference-experiment.md) — ayrı girdilerin kabulü ile kimlik ve pozun korunmasına ilişkin deney kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [29.02 Verify the Terrain Delivery Slice](../../29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md)

**Scope condition:** [02.01 Character and Pose Reference Experiment](../../../0-ai-access/02-multi-reference-experiment/tickets/01-character-and-pose-reference-experiment.md) deney kaydı esas alınır. Birlikte kullanım deneyde doğrulanmışsa iki girdi gösterilir. Tek görsel yolunda karakter varsayılandır, kullanıcı görseli değiştirebilir ve pozu metinle tarif edebilir.

- [ ] Gönderilecek görsel üretimden önce görünür; tek görsel desteğinde onaylı karakter varsayılandır ve poz metinle tarif edilir.
- [ ] Stil ve poz referansları saklanır; aynı tarz goblin ve şövalye saldırı pozu adayları üretilir. Gönderilecek görseller önceden görülür, tek girişte karakter varsayılanı değiştirilebilir ve poz metinle tarif edilebilir.

[Phase Specification](../spec.md)
