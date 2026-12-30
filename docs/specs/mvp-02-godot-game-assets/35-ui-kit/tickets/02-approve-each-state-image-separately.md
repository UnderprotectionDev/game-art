# 02 — Approve Each State Image Separately

**What to build:** Hazır, beklemede ve kullanılamaz görselleri ayrı durumlar olarak ele alınır. İki onay diğer durumun tamamlanmış sayılmasına yol açmaz.

**Blocked by:**

- [35.01 Generate a Text-Free UI Kit](01-generate-a-text-free-ui-kit.md) — yazısız panel ve düğme görselleri.
- [13.01 Approve a New Asset](../../../mvp-01-single-image-production/13-candidate-approval/tickets/01-approve-a-new-asset.md) — ilk onaylı Asset ve Revision.

**Status:** ready-for-agent

**Start condition:** Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [34.02 Verify Character Consistency Across Views and Motion](../../34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md)

**Spec 35 için başlangıç istisnası (30 Aralık 2026).** Ürün sahibi 34.02 kabulünü bekleme koşulunu bu spec için kaldırdı. Spec 34 paralel ilerliyor ve 34.02 kabulü açık.

- [ ] Her durum ayrı onaylanır; eksik durum görünür ve yalnız o üretilir.
- [ ] Envanter paneli yazısız üretilir; büyü düğmesinin hazır ve beklemede onayından sonra kullanılamaz durumu eksik görünür ve sadece bu görsel tamamlanır.

[Phase Specification](../spec.md)
