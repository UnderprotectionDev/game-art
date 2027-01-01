# 02 — Approve Each State Image Separately

**What to build:** Hazır, beklemede ve kullanılamaz görselleri ayrı durumlar olarak ele alınır. İki onay diğer durumun tamamlanmış sayılmasına yol açmaz.

**Blocked by:**

- [35.01 Generate a Text-Free UI Kit](01-generate-a-text-free-ui-kit.md) — yazısız panel ve düğme görselleri.
- [13.01 Approve a New Asset](../../../mvp-01-single-image-production/13-candidate-approval/tickets/01-approve-a-new-asset.md) — ilk onaylı Asset ve Revision.

**Status:** completed — yerel kabul doğrulandı

**Start condition:** 35.01 ve 13.01 kabulü.

**Spec 35 için başlangıç istisnası (30 Aralık 2026).** Ürün sahibi bu spec için [34.02 Verify Character Consistency Across Views and Motion](../../34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md) kabulünü bekleme koşulunu kaldırdı. Spec 34 paralel ilerliyor ve 34.02 kabulü açık.

- [x] Her durum ayrı onaylanır; eksik durum görünür ve yalnız o üretilir.
- [x] Envanter paneli yazısız üretilir; büyü düğmesinin hazır ve beklemede onayından sonra kullanılamaz durumu eksik görünür ve sadece bu görsel tamamlanır.


**Kabul kanıtı (30 Aralık 2026).** Paketlenmiş macOS uygulamasındaki `ui-kit.verify.ts` koşusunda Ready ve Waiting onayları ayrı kaydedildi. Library, Unavailable durumunu eksik gösterdi. Generate yalnız o durum için dört aday istedi ve seçilen PNG beşinci onay olarak kaydedildi. Önceki dört onayın PNG baytları korundu. Rust entegrasyon kanıtı aynı akışı proje yeniden açıldıktan sonra tek sağlayıcı isteğiyle sınadı.

**Windows inceleme kanıtı (1 Ocak 2027).** Aynı onaylı 120 × 40 Ready ile beş Waiting ve beş Unavailable isteği yerel Codex üzerinden ayrı ayrı çalıştırıldı. Deneme metinlerinde renk ve boyut oranları belirtildi. On PNG doğrulandı. İki istekte PNG geldikten sonra turn tamamlanmadı. Paketli incelemede on adayın her birinde bağımsız PNG ölçümü ile ekrandaki taşan ve eksik piksel sayıları eşleşti. Alfa eşiği 128/255. Karşılaştırmayı klavyeyle açıp kapatmak aday PNG’sini değiştirmedi. Silüetler 224–524 piksel farklıydı. Bu denemelerde adaylar onaylanmadı. Yerel kanıtlar `../audit-b8bcb64c/s35x10` içindeki `codex.log`, `results.csv`, `case-0.log` ve `case-6.log` dosyalarındadır.

[Phase Specification](../spec.md)
