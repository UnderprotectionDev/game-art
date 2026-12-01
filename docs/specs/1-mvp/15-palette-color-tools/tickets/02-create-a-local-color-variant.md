# 02 — Create a Local Color Variant

**What to build:** Kırmızı iksirin üç tonu hedef mavi tonlara bağlanır; aynı tonu kullanan tıpa seçimi de görünür ve kullanıcı eşlemeyi değiştirebilir.

**Blocked by:**

- [13.03 Approve an Independent Variant as a Separate Asset](../../13-candidate-approval/tickets/03-approve-an-independent-variant-as-a-separate-asset.md) — kaynakla soy ilişkisi korunan ayrı Asset.
- [07.01 Single PNG Import](../../07-png-import/tickets/01-single-png-import.md) — yerel düzenlemeye alınmış PNG ve korunmuş kaynak.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Eşleşen bütün pikseller önizlenir, diğer renk ve saydamlık korunarak bağımsız varyant adayı hazırlanır.
- [ ] Kırmızı iksirin üç rengi mavi tonlara eşlenir; aynı renkli tıpa pikselleri önizlemeye dahil olur, eşlemeyen renkler ve saydamlık PNG'de değişmez. Eski iksir korunur, yeni ayrı varlık için aday hazırdır.
- [ ] Mavi iksir adayı onaylandığında kırmızı iksirden türetilmiş ayrı bir Asset oluşur. Kırmızı iksirin onaylı Revision’ı korunur.
- [ ] Tıpadaki eşleşen pikselleri gören kullanıcı eşlemeyi değiştirir. Yenilenen önizleme ve çıktı son renk seçimini gösterir.

[Phase Specification](../spec.md)
