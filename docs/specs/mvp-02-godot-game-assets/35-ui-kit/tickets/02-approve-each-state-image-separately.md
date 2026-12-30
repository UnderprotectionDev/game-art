# 02 — Approve Each State Image Separately

**What to build:** Hazır, beklemede ve kullanılamaz görselleri ayrı durumlar olarak ele alınır. İki onay diğer durumun tamamlanmış sayılmasına yol açmaz.

**Blocked by:**

- [35.01 Generate a Text-Free UI Kit](01-generate-a-text-free-ui-kit.md) — yazısız panel ve düğme görselleri.
- [13.01 Approve a New Asset](../../../mvp-01-single-image-production/13-candidate-approval/tickets/01-approve-a-new-asset.md) — ilk onaylı Asset ve Revision.

**Status:** completed — yerel kabul doğrulandı

**Start condition:** Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [34.02 Verify Character Consistency Across Views and Motion](../../34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md)

**Spec 35 için başlangıç istisnası (30 Aralık 2026).** Ürün sahibi 34.02 kabulünü bekleme koşulunu bu spec için kaldırdı. Spec 34 paralel ilerliyor ve 34.02 kabulü açık.

- [x] Her durum ayrı onaylanır; eksik durum görünür ve yalnız o üretilir.
- [x] Envanter paneli yazısız üretilir; büyü düğmesinin hazır ve beklemede onayından sonra kullanılamaz durumu eksik görünür ve sadece bu görsel tamamlanır.


**Kabul kanıtı (30 Aralık 2026).** Paketlenmiş macOS uygulamasındaki `ui-kit.verify.ts` koşusunda Ready ve Waiting onayları ayrı kaydedildi. Library, Unavailable durumunu eksik gösterdi. Generate yalnız o durum için dört aday istedi ve seçilen PNG beşinci onay olarak kaydedildi. Önceki dört onayın PNG baytları korundu. Rust entegrasyon kanıtı aynı akışı proje yeniden açıldıktan sonra tek sağlayıcı isteğiyle sınadı.

[Phase Specification](../spec.md)
