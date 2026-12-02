# 01 — Masked Region Editing

**What to build:** App-server native maske desteklemiyor; native kontrol kullanılamaz gösterilir. Tam görsel prompt edit ayrı sunulur; hizalanmış adayla seçim içini birleştiren yerel maske işlemi ve RGB-only gradyan düzeltmesi ayrı özellik olarak uygulanır. Seçim dışı RGBA birebir korunur; seçim içi semantik/hizalama onay ister.

**Blocked by:**

- [19.01 Prompt-Based Image Editing](../../../1-mvp/19-ai-prompt-edit/tickets/01-prompt-based-image-editing.md) — prompt düzenlemesinden doğan yeni aday.
- [21.03 Verify the Packaged MVP in a Game](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

**Scope condition:** Native mask şu an yok; ileride gerçek destek doğrulanırsa native yol ayrıca sınanır. Yerel yolun piksel koruma kabulü her durumda zorunlu.

- [ ] Native maske kontrolü kapalıdır; desteklenmeyen mask parametresi gönderilmez. Tam görsel prompt edit ile yerel maske ayrı görünür.
- [ ] 32×32 miğfer örneğinde tam AI edit adayını kaynak koordinatlarına hizala, yalnız seçili pikselleri birleştir ve dış RGBA değerlerini birebir karşılaştır.
- [ ] 64×64 RGB-only iksir örneğinde aday seçimi bütünüyle örtüyorsa gradyan sınır düzeltmesi uygulanır. Kaynak alfa ve seçim dışı RGBA birebir, seçili alan değişir; yetersiz örtü veya hizalama reddedilir.
- [ ] Düz birleştirme ve gradyan sonucu sınır renk farkı ve görsel onay ile karşılaştırılır. Yalnız kullanıcı onayı yeni Revision oluşturur; kaynak ve diğer adaylar korunur.
- [ ] Mevcut adaydan maskeli yerel işlem internetsiz, sıfır yeni AI isteğiyle tekrar edilebilir. Yeni AI edit gerekiyorsa ayrı açık kullanıcı isteği gerekir.

[Phase Specification](../spec.md)
