# 01 — Layered PSD Delivery

**What to build:** Ayrı katmanlar düzenlenebilir PSD dosyasında korunur; seçilecek PSD yazıcısı gerçek dosyalarla doğrulanır.

**Blocked by:**

- [54.01 Layer Separation](../../54-layer-separation/tickets/01-layer-separation.md) — bağımsız kullanılabilen görsel katmanları.
- [57.02 Evaluate PSD Writers for Layer Preservation](02-evaluate-psd-writers-for-layer-preservation.md) — seçilen PSD yazıcısı.

**Status:** ready-for-agent

**Start condition:** [MVP 2 paket kabulü (39.04)](../../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) olumlu sonuçlanır.

**Scope condition:** [57.02 kararı](02-evaluate-psd-writers-for-layer-preservation.md) yazıcıyı seçer; hiçbir aday katmanları korumazsa PSD teslimi kabul edilmez. Başarısız örnek karar kaydına alınır ve başka yazıcı veya yazım yöntemi aynı örnekle denenir. Gerekli çıktı doğrulanana kadar teslim ve MVP 3 kabulü açık kalır.

- [ ] Katmanlara ayrılmış görsel PSD olarak açıldığında katmanlar bağımsız görünür ve düzenlenebilir.
- [ ] Gerçek çıktı yazıcısının bunları koruduğu doğrulanır.

- [ ] 57.02’de seçilen yazıcı kullanılır.

[Phase Specification](../spec.md)
