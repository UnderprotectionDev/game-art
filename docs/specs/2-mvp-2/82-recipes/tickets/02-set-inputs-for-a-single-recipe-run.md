# 02 — Set Inputs for a Single Recipe Run

**What to build:** Kısa formda ikinci karakter ve işe gönderilecek bağlam seçildiğinde seçim tek Recipe Run'a aittir; kayıtlı reçete veya şövalye teslimi değiştirilmez.

**Blocked by:**

- [82.01 Save a Generation Sequence as a Recipe](01-save-a-generation-sequence-as-a-recipe.md) — kaydedilip yeniden çalıştırılabilen adım zinciri.
- [74.01 Review the Context Sent to a Job](../../74-generation-context/tickets/01-review-the-context-sent-to-a-job.md) — çalıştırmaya özel seçilen bağlam.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Formdaki seçimler o işe aittir ve kayıtlı reçeteye yazılmaz.
- [ ] 82.01’de kaydedilen üretim ve temizleme reçetesi ikinci karakterle kısa formdan yürütülür; iş kaydındaki girdiler ve Codex’e sağlanan bağlam formdaki seçimle aynıdır.
- [ ] Yeni teslim ayrı dosyaya yazılır; kayıtlı reçete ve önceki teslim değişmez.

[Phase Specification](../spec.md)
