# 01 — Aseprite Delivery

**What to build:** Birden çok klip tek Aseprite dosyasında adlandırılmış kare aralıkları ve süreleriyle teslim edilir.

**Blocked by:**

- [23.04 Align Pivots and Feet](../../../mvp-02-godot-game-assets/23-clip-editing/tickets/04-align-pivots-and-feet.md) — onaylı klibin görünür kareleri, süreleri ve pivotları.
- [91.02 Decide the Aseprite Writer](02-decide-the-aseprite-writer.md) — seçilen Aseprite yazıcısı.

**Status:** ready-for-agent

**Start condition:** [MVP 4 paket kabulü (80.02)](../../../mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) olumlu sonuçlanır.

**Scope condition:** [91.02 kararı](02-decide-the-aseprite-writer.md) yazıcıyı seçer; hiçbir aday etiket ve süreleri korumazsa Aseprite teslimi kabul edilmez. Başarısız örnek karar kaydına alınır ve başka yazıcı veya yazım yöntemi aynı örnekle denenir. Gerekli çıktı doğrulanana kadar teslim ve MVP 5 kabulü açık kalır.

- [ ] Gerçek Aseprite uygulamasında tek dosyada walk ve attack etiketleri doğru kare aralıklarını açar.
- [ ] Süreler eşleşir ve bir saldırı karesi elle düzenlenip kaydedilebilir.

- [ ] Tek Aseprite dosyası adlandırılmış kare aralıklarını ve süreleri taşır. Yazıcı gerçek uygulamada doğrulanır.

[Phase Specification](../spec.md)
