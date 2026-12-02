# 02 — Create a Local Color Variant

**What to build:** Kırmızı iksirin üç tonu hedef mavi tonlara bağlanır; aynı tonu kullanan tıpa seçimi de görünür ve kullanıcı eşlemeyi değiştirebilir.

**Blocked by:**

- [13.03 Approve an Independent Variant as a Separate Asset](../../13-candidate-approval/tickets/03-approve-an-independent-variant-as-a-separate-asset.md) — kaynakla soy ilişkisi korunan ayrı Asset.
- [07.01 Single PNG Import](../../07-png-import/tickets/01-single-png-import.md) — yerel düzenlemeye alınmış PNG ve korunmuş kaynak.

**Status:** ready-for-agent

- [ ] Eşleşen bütün pikseller önizlenir, diğer renk ve saydamlık korunarak bağımsız varyant adayı hazırlanır.
- [ ] Kırmızı iksirin üç rengi mavi tonlara eşlenir; aynı renkli tıpa pikselleri önizlemeye dahil olur, eşlemeyen renkler ve saydamlık PNG'de değişmez. Eski iksir korunur, yeni ayrı varlık için aday hazırdır.
- [ ] Mavi iksir adayı onaylandığında kırmızı iksirden türetilmiş ayrı bir Asset oluşur. Kırmızı iksirin onaylı Revision’ı korunur.
- [ ] Tıpadaki eşleşen pikselleri gören kullanıcı eşlemeyi değiştirir. Yenilenen önizleme ve çıktı son renk seçimini gösterir.
- [ ] Aynı kaynak, seçim, renk/yerel seed ve algoritma sürümüyle ayrı çalıştırmada RGBA eşitliği ve maske dışı/alfa exact; yeni AI isteği sıfır. Farklı seed örneği yeni varyant olarak değerlendirilir.
- [ ] Yerel seed malzeme bazında aynı seçim ve tarif sürümüne bağlanır; değerin uint64 üst sınırında TS/JSON/Rust roundtrip kayıpsız olduğu, hatalı seed reddi ve maskenin değişmediği sınanır. Seed alanı AI isteğine gönderilmez.
- [ ] Basit iksir renk eşleme seed’siz çalışır; isteğe bağlı malzeme varyasyonu açıkça seçilirse seed gösterilir. Her iki yolda kaynak, alfa ve seçim dışı pikseller korunur, AI isteği sıfırdır.

[Phase Specification](../spec.md)
