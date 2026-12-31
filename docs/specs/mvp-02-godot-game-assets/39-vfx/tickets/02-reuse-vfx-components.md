# 02 — Reuse VFX Components

**What to build:** Daha önce projede saklanan bitmap efekt parçaları yeni efektin üretim girdisi olarak seçilip birlikte kullanılabilir.

**Blocked by:**

- [39.01 Generate VFX Clips](01-generate-vfx-clips.md) — üretilen efekt klibi ve kareleri.

**Status:** implemented — verified locally on compiled macOS Electron with fake Codex; packaged run and a real AI sheet open (31 Dec 2026)

**Start condition:** Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [34.02 Verify Character Consistency Across Views and Motion](../../34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md)

- [x] Projeye ait efekt parçalarından yeni efektler oluşturulur.

**Kabul kanıtı (31 Aralık 2026).** `vfx.verify.ts` koşusu Reference Set’e kaydedilmiş parlama, halka ve kıvılcım PNG’lerini seçip tek efekt isteğinde birleştirdi. Üretimden sonra parça dosyalarının hash’leri değişmedi. `vfx-generate.verify.ts` parça rolünün `reference-sets/` içinde saklandığını ve **What’s sent** penceresinin birleşik resmi gösterdiğini doğruladı. `crates/core/tests/vfx_generation.rs` sağlayıcıya giden resmi ve metni sınar.

[Phase Specification](../spec.md)
