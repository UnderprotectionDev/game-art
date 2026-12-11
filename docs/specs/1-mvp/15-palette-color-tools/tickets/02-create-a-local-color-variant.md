# 02 — Create a Local Color Variant

**What to build:** Kırmızı iksirin üç tonu hedef mavi tonlara bağlanır; aynı tonu kullanan tıpa seçimi de görünür ve kullanıcı eşlemeyi değiştirebilir.

**Blocked by:**

- [13.03 Approve an Independent Variant as a Separate Asset](../../13-candidate-approval/tickets/03-approve-an-independent-variant-as-a-separate-asset.md) — kaynakla soy ilişkisi korunan ayrı Asset.
- [07.01 Single PNG Import](../../07-png-import/tickets/01-single-png-import.md) — yerel düzenlemeye alınmış PNG ve korunmuş kaynak.

**Status:** completed — local technical acceptance verified (11 Dec 2026)

- [x] Eşleşen bütün pikseller önizlenir, diğer renk ve saydamlık korunarak bağımsız varyant adayı hazırlanır.
- [x] Kırmızı iksirin üç rengi mavi tonlara eşlenir; aynı renkli tıpa pikselleri önizlemeye dahil olur, eşlemeyen renkler ve saydamlık PNG'de değişmez. Eski iksir korunur, yeni ayrı varlık için aday hazırdır.
- [x] Mavi iksir adayı onaylandığında kırmızı iksirden türetilmiş ayrı bir Asset oluşur. Kırmızı iksirin onaylı Revision’ı korunur.
- [x] Tıpadaki eşleşen pikselleri gören kullanıcı eşlemeyi değiştirir. Yenilenen önizleme ve çıktı son renk seçimini gösterir.
- [x] Aynı kaynak, seçim, renk/yerel seed ve algoritma sürümüyle ayrı çalıştırmada RGBA eşitliği ve maske dışı/alfa exact; yeni AI isteği sıfır. Farklı seed örneği yeni varyant olarak değerlendirilir.
- [x] Yerel seed malzeme bazında aynı seçim ve tarif sürümüne bağlanır; değerin uint64 üst sınırında TS/JSON/Rust roundtrip kayıpsız olduğu, hatalı seed reddi ve maskenin değişmediği sınanır. Seed alanı AI isteğine gönderilmez.
- [x] Basit iksir renk eşleme seed’siz çalışır; isteğe bağlı malzeme varyasyonu açıkça seçilirse seed gösterilir. Her iki yolda kaynak, alfa ve seçim dışı pikseller korunur, AI isteği sıfırdır.

## Teslim ve kabul kanıtı — 11 Aralık 2026

- Library'de içe alınmış Candidate'ın Palette & color aracı ve etkin Revision'ın **Color variant** aracı, kaynak ve hedef RGB hex çiftlerini (en fazla 256 benzersiz kaynak rengi) düzenletir. Eşleşen görünür pikseller magenta overlay'de, ayrı PNG önizlemesinde değişen renkler görünür. İsteğe bağlı piksel koordinatlı dikdörtgen maske tıpayı seçim dışında bırakır; geçersiz veya eski önizleme uygulanamaz. Apply yeni kalıcı Candidate üretir; onay ayrı eylemdir. Revision'dan başlayan varyantın **Approve separate Asset** yolu aynı Asset'e yeni Revision eklemez.
- Rust `editing::color_variant` seçilen gerçek girdiyi, RGBA eşlemesini, seed ve sürümlü tarifi yönetir; mevcut Project lease, SHA-256, doğrulanmış PNG encoder ve atomik proje dosyası yayıncısını kullanır. Source ve onaylı Revision'lar değişmez. Yerel Generation Record, girdi sonucu ve SHA-256, kaynak soy bağı, sıralı açık renk eşlemeleri, seçim kimliği ve SHA-256 (sıralı kaynak RGB'ler + ölçüler + varsa maske koordinatları), algoritma sürümü `1`, varsa malzeme kimliği ve kanonik ondalık Local Seed, çıktı SHA-256 içerir; AI kimliği veya Attempt içermez. Basit eşleme seed'sizdir. İsteğe bağlı malzeme dönüşümü v1, malzeme kimliği ve u64 seed'in sürümlü SHA-256 değerinden hedef palette döngüsel bir permütasyon seçer. Tarifteki eşleme sırası sonucu değiştirmez. Her seed için farklı sonuç vaat edilmez. Kayıtlı PNG önizlemesi özgün kaydedilmiş dosyayı tekrar kullanır.
- Rust `color_variant` entegrasyon testleri (3/3), literal üç kırmızı→mavi iksir fixture'ının bütün eşleşmelerini (tıpa dahil), tıpanın maskeyle korunmasını, son hedef renginin yenilenmiş önizleme/PNG'de kullanılmasını, saydam/yarı saydam/eşleme dışı RGBA'yı ve 16-bit seçim dışı örnekleri decode ederek doğrular. Ayrı Asset ve önceki Revision'ın değişmeyen PNG/Record byte'ları ile yeniden açılışta iki etkin Revision doğrulandı. Aynı tarif ve ters eşleme sırasıyla aynı RGBA/PNG hash; başka seed ile başka Candidate, değişmeyen seçim kimliği/hash/maske, eski hash'in reddi ve byte-exact kayıtlı PNG okuma doğrulandı.
- Ortak TS/Rust sözleşme örneği uint64 üst sınırı `18446744073709551615` metnini lossless JSON roundtrip'ten geçirir; taşan, sayısal ve kanonik olmayan girdiler reddedilir. oRPC testleri aynı örnek, typed hata kodları ve worker'a ulaşmadan hatalı seed reddini sınar. RTL sahte oRPC istemcisinde çevrimdışı güncel eşleme/maske, seed alanının yalnız Material variation seçimiyle açılması, üst sınır, invalid seed, kayıt hatası ve klavye ile tekrar Apply sınandı.
- Gizli unsigned macOS arm64 paketinde gerçek Main → preload → utility process → Rust addon üzerinden import, kırmızı iksirin onayı, 4 eşleşmede magenta tıpa ve maskeden sonra 3 eşleşmede değişmeyen tıpa, değişen hedef ve gösterilen PNG'nin byte-exact Candidate olarak kaydı, ayrı Asset onayı, seed'siz ve üst sınır seed'li ikinci Candidate kayıtları, iki etkin Revision, önceki kaynak/Revision dosyalarının korunması ve boş Job listesi sınandı. Yalnız native seçici taklit edildi; Chromium offline ve sahte Codex çağrı işaretçisi yoktu. Gerçek AI çağrısı yapılmadı.

**Doğrulama:** macOS arm64, `bun install --frozen-lockfile`, `bun run verify` (212 Vitest + 25 report testi, Rust fmt/Clippy/workspace), `bun run package:smoke`, `bun run test:packaged apps/desktop/tests/color-variant.e2e.test.ts apps/desktop/tests/palette-remap.e2e.test.ts apps/desktop/tests/smoke.e2e.test.ts` (3 geçti, 1 dev-only atlandı), `bun run knip`, `bun run workflow:lint` geçti. 15.01 entegrasyon ucu dalda birleştirildi. Hosted CI, imzalı dağıtım, diğer OS'ler ve fiziksel ekran/sistem ağ kesintisi denenmedi. Yerel teknik kabul, gerçek AI veya ürün sahibinin görsel kabulü değildir.

[Phase Specification](../spec.md)
