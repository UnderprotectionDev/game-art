# 01 — Remove the Background

**What to build:** Bir görselin arka planı 14.03’te seçilen yöntemle ayrılır ve ince ayrıntıyı koruyan eşik öncesi görsel saklanır.

**Blocked by:**

- [07.01 Single PNG Import](../../07-png-import/tickets/01-single-png-import.md) — yerel düzenlemeye alınmış PNG ve korunmuş kaynak.
- [14.03 Decide the Background Removal Method](03-decide-the-background-removal-method.md) — seçilen arka plan kaldırma yöntemi ve eşik öncesi kaynak.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

**Scope condition:** [14.03 kararı](03-decide-the-background-removal-method.md) otomatik ayırma yöntemini ve eşik öncesi görselin kaynağını belirler. AI ile otomatik ayırma seçilirse yalnız bu adım bağlantı gerektirir. Düz renkli zeminin chroma-key temizliği ve korunmuş yerel görselden eşik hesabı her iki durumda da çevrimdışı çalışır.

- [ ] Düz renk zeminli şövalye adayında zemin pikselleri tamamen saydam olur; şövalyenin opak pikselleri RGB değerlerini korur ve kenarda zemin rengi bulaşmış opak piksel kalmaz.
- [ ] Sonuç yeni bir düzenleme adayıdır; Source değişmez ve eşik öncesi görsel 14.02 için korunur.
- [ ] Seçilen yöntem AI ise bağlantı yokken işlem kullanılamaz bildirilir; yerel ise işlem çevrimdışı tamamlanır.
- [ ] İnternet ve Codex oturumu olmadan içe alınmış düz renk zeminli PNG’de chroma-key uygulanır. Yeniden okunan PNG’de seçilen zemin saydamdır ve iş günlüğünde AI gönderimi yoktur.

[Phase Specification](../spec.md)
