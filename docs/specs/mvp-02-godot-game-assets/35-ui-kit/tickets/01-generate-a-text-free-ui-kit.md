# 01 — Generate a Text-Free UI Kit

**What to build:** Panelde yazı ve harf kalıntısı olmadan görsel hazırlanır ki motor aynı PNG üzerinde farklı başlık kullanabilsin.

**Blocked by:**

- [06.02 Generate Multiple Candidates from Text](../../../mvp-01-single-image-production/06-generation/tickets/02-generate-multiple-candidates-from-text.md) — tariften üretilen adaylar ve gerçek üretim girdileri.

**Status:** completed — yerel kabul doğrulandı

**Start condition:** 06.02 kabulü.

**Spec 35 için başlangıç istisnası (30 Aralık 2026).** Ürün sahibi bu spec için [34.02 Verify Character Consistency Across Views and Motion](../../34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md) kabulünü bekleme koşulunu kaldırdı. Spec 34 paralel ilerliyor ve 34.02 kabulü açık.

- [x] Panel yazı kalıntısı olmadan hazırlanır; düğme, çerçeve ve diğer arayüz görselleri üretilir.
- [x] Manuel kanıt: Seçilen Codex yoluyla üretilen panelde yazı veya harf kalıntısı olup olmadığı incelenir ve sonuç kaydedilir.


**Kabul kanıtı (30 Aralık 2026).** Paketlenmiş macOS uygulamasındaki `ui-kit.verify.ts` koşusu Panel, Frame, Ready ve Other adaylarını çizdirdi. Gerçek yerel Codex oturumu (0.179.0) güncel prompt ve uygulamanın piksel sanatı ayarlarıyla 96 × 96 hedef için 1254 × 1254 kaynak PNG üretti. Turn tamamlandı. Kaynakta ve koyu tonları açılmış kopyasında görünür harf ve harf kalıntısı bulunmadı. PNG, açılmış kopya ve gönderilen prompt, teslim çalışma ağacında `test-results/ui-kit-real-2026-12-30/` altındadır (Git dışında).

[Phase Specification](../spec.md)
