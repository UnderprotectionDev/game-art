# 01 — Animation Reskinning

**What to build:** Kullanıcı kaynak klibin görsel kareleri ve hareket tarifiyle başka bir karakter için yeni klip üretip oynatarak değerlendirir. Tek görsel desteğinde gönderilecek referansı seçer. İskelet veya uzman hareket aktarımı modeli kullanılmaz.

**Blocked by:**

- [23.04 Align Pivots and Feet](../../23-clip-editing/tickets/04-align-pivots-and-feet.md) — onaylı klibin görünür kareleri, süreleri ve pivotları.
- [02.01 Character and Pose Reference Experiment](../../../0-ai-access/02-multi-reference-experiment/tickets/01-character-and-pose-reference-experiment.md) — ayrı girdilerin kabulü ile kimlik ve pozun korunmasına ilişkin deney kaydı.
- [22.01 Generate Motion from a Preset or Description](../../22-animation-generation/tickets/01-generate-motion-from-a-preset-or-description.md) — karakterden üretilen hareket kareleri ve klip adayı.
- [30.02 Generate with Character and Pose References](../../30-reference-sets/tickets/02-generate-with-character-and-pose-references.md) — aynı stilde üretilen goblin ve deneyde doğrulanan referans davranışı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [29.02 Verify the Terrain Delivery Slice](../../29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md)

**Scope condition:** [02.01 Character and Pose Reference Experiment](../../../0-ai-access/02-multi-reference-experiment/tickets/01-character-and-pose-reference-experiment.md) deney kaydı esas alınır. Tek görsel yolunda kullanıcı gönderilecek referansı seçer. Çoklu görsel gönderimi yalnız doğrulanmış kapasitede kullanılır.

- [ ] Onaylı şövalye yürüyüşünün kareleri ve hareket tarifiyle goblin klibi üretilir ve oynatılarak değerlendirilir.
- [ ] Tek görsel destekleniyorsa kullanıcı gönderilecek kareyi seçebilir.

- [ ] Yeni klip, hareket tarifi ve görsel karelerle üretilir. Çoklu referans deneyinin tek girdiye işaret ettiği durumda gönderilecek kare kullanıcıya seçtirilir.

[Phase Specification](../spec.md)
