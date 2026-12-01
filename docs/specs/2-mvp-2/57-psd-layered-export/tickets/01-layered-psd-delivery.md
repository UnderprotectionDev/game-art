# 01 — Layered PSD Delivery

**What to build:** Ayrı katmanlar düzenlenebilir PSD dosyasında korunur; seçilecek PSD yazıcısı gerçek dosyalarla doğrulanır.

**Blocked by:**

- [54.01 Layer Separation](../../54-layer-separation/tickets/01-layer-separation.md) — bağımsız kullanılabilen görsel katmanları.
- [57.02 Evaluate PSD Writers for Layer Preservation](02-evaluate-psd-writers-for-layer-preservation.md) — seçilen PSD yazıcısı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

**Scope condition:** [57.02 kararı](02-evaluate-psd-writers-for-layer-preservation.md) yazıcıyı seçer; hiçbir aday katmanları korumazsa PSD teslimi kabul edilmez. Başarısız örnek karar kaydına alınır ve başka yazıcı veya yazım yöntemi aynı örnekle denenir. Gerekli çıktı doğrulanana kadar teslim ve MVP 2 kabulü açık kalır.

- [ ] Katmanlara ayrılmış görsel PSD olarak açıldığında katmanlar bağımsız görünür ve düzenlenebilir.
- [ ] Gerçek çıktı yazıcısının bunları koruduğu doğrulanır.

- [ ] 57.02’de seçilen yazıcı kullanılır.

[Phase Specification](../spec.md)
