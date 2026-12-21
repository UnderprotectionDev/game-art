# 01 — Batch and Conditional Workflows

**What to build:** Reçete bir liste/koşula göre işleri yürütür: on eşyalık pakette ilk örnek onaylanana kadar diğer dokuz iş bekler; onaylanan ayarlarla kalan dokuz başlar ve ilk örnek pakete yalnız bir kez girer.

**Blocked by:**

- [84.01 Intermediate Step Approval](../../84-step-approval/tickets/01-intermediate-step-approval.md) — onaya kadar bekleyen bağlı işler.
- [11.01 View at 1:1 While Editing](../../../mvp-01-single-image-production/11-real-size-view/tickets/01-view-at-1-1-while-editing.md) — gerçek piksel ölçüsünde önizleme.
- [12.01 Preview Candidates at Target Size](../../../mvp-01-single-image-production/12-target-size-candidate-review/tickets/01-preview-candidates-at-target-size.md) — adayların hedef ölçüdeki karşılaştırması.

**Status:** ready-for-agent

**Start condition:** [MVP 4 paket kabulü (80.02)](../../../mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) olumlu sonuçlanır.

- [ ] On eşyadan önce yalnız sandık üretilir.
- [ ] 1:1 inceleme ve 32×32 kontrolü sonrası ret ve ayar değişikliği yalnız sandığı yeniler.
- [ ] Onay sonrasında dokuz iş başlar, tamamlanmış pakette sandık bir kez bulunur.
- [ ] İş kayıtları, örnek reddedilip yeniden denenirken diğer dokuz eşya için Codex’e istek gönderilmediğini ve onaydan sonra yalnız kalan dokuz işin başlatıldığını gösterir.

[Phase Specification](../spec.md)
