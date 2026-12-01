# 01 — Batch and Conditional Workflows

**What to build:** Reçete bir liste/koşula göre işleri yürütür: on eşyalık pakette ilk örnek onaylanana kadar diğer dokuz iş bekler; onaylanan ayarlarla kalan dokuz başlar ve ilk örnek pakete yalnız bir kez girer.

**Blocked by:**

- [84.01 Intermediate Step Approval](../../84-step-approval/tickets/01-intermediate-step-approval.md) — onaya kadar bekleyen bağlı işler.
- [11.01 View at 1:1 While Editing](../../../1-mvp/11-real-size-view/tickets/01-view-at-1-1-while-editing.md) — gerçek piksel ölçüsünde önizleme.
- [12.01 Preview Candidates at Target Size](../../../1-mvp/12-target-size-candidate-review/tickets/01-preview-candidates-at-target-size.md) — adayların hedef ölçüdeki karşılaştırması.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] On eşyadan önce yalnız sandık üretilir.
- [ ] 1:1 inceleme ve 32×32 kontrolü sonrası ret ve ayar değişikliği yalnız sandığı yeniler.
- [ ] Onay sonrasında dokuz iş başlar, tamamlanmış pakette sandık bir kez bulunur.
- [ ] İş kayıtları, örnek reddedilip yeniden denenirken diğer dokuz eşya için Codex’e istek gönderilmediğini ve onaydan sonra yalnız kalan dokuz işin başlatıldığını gösterir.

[Phase Specification](../spec.md)
