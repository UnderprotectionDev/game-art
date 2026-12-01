# 01 — Aseprite Delivery

**What to build:** Birden çok klip tek Aseprite dosyasında adlandırılmış kare aralıkları ve süreleriyle teslim edilir.

**Blocked by:**

- [23.04 Align Pivots and Feet](../../23-clip-editing/tickets/04-align-pivots-and-feet.md) — onaylı klibin görünür kareleri, süreleri ve pivotları.
- [91.02 Decide the Aseprite Writer](02-decide-the-aseprite-writer.md) — seçilen Aseprite yazıcısı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

**Scope condition:** [91.02 kararı](02-decide-the-aseprite-writer.md) yazıcıyı seçer; hiçbir aday etiket ve süreleri korumazsa Aseprite teslimi kabul edilmez. Başarısız örnek karar kaydına alınır ve başka yazıcı veya yazım yöntemi aynı örnekle denenir. Gerekli çıktı doğrulanana kadar teslim ve MVP 2 kabulü açık kalır.

- [ ] Gerçek Aseprite uygulamasında tek dosyada walk ve attack etiketleri doğru kare aralıklarını açar.
- [ ] Süreler eşleşir ve bir saldırı karesi elle düzenlenip kaydedilebilir.

- [ ] Tek Aseprite dosyası adlandırılmış kare aralıklarını ve süreleri taşır. Yazıcı gerçek uygulamada doğrulanır.

[Phase Specification](../spec.md)
