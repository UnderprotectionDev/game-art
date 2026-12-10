# 03 — Decide the Background Removal Method

**What to build:** Arka planın GPT Image ile mi yerel bir araçla mı ayrılacağı (EDIT-005) ve seçilen yolun ince ayrıntıyı koruyan eşik öncesi görsel sağlayıp sağlamadığı (EDIT-026) örnek görsellerle karşılaştırılıp yazılı olarak karara bağlanır.

**Blocked by:**

- [07.01 Single PNG Import](../../07-png-import/tickets/01-single-png-import.md) — örnek görselleri projeye alan yerel içe aktarma.

**Status:** partially verified — local method/threshold calibration; fresh App-server paired acceptance pending (10 Dec 2026)

- [ ] Kılıçlı şövalye (32×32’de kılıç ucu 1–2 piksel), degrade zeminli bir görsel ve yumuşak kenarlı bir iksir her iki yolla işlenir ve çıktılar kaydedilir.
- [ ] Her yolun eşik öncesi görselinde eşik yükseltilip geri çekilir; 32×32 önizleme ve 64×64 teslimde kılıç ucunun geri gelip gelmediği her yol için yazılır.
- [ ] Her yol için AI istek sayısı, bağlantı gereksinimi ve kenarda kalan zemin rengi karşılaştırılır.
- [x] Yazılı karar seçilen yolu, eşik öncesi kaynağın ne olduğunu ve işlemin çevrimiçi gerekip gerekmediğini içerir; open-decisions belgesindeki EDIT-005 ve EDIT-026 maddeleri karara göre güncellenmek üzere işaretlenir.
- [ ] Karşılaştırma App-server native alfa çıktısı ile yerel arka plan temizleme yöntemi arasında yapılır. İstek sayısı ürün çekirdeği iş günlüğünden kaydedilir. 64×64 ürün çıktısı yazılıp yeniden decode edilir; kaynak ve eşik öncesi görsel korunur.
- [x] Native alfa decode ve yerel tek nesne temizleme yöntemini opak, saydam ve ayrık ayrıntılı örneklerle karşılaştır; görünür çekirdek ve kılıç ucu korunmasını sınamadan yöntemi kesinleştirme.

## Yerel karar ve kanıt — 10 Aralık 2026

**14.01/14.02 için sınırlandırılmış yöntem:** Yeni AI işi açmadan yerel işleme. Gerçek alfa varsa kaynak decode edilir ve özgün eşik öncesi RGBA değerleri (16-bit dahil) korunur. Alfa tamamen opaksa yalnız tek nesne, kenarları bilinen zeminle ayrılan örneklerde border-connected chroma-key kullanılır. Otomatik renk yalnız tüm dış kenar aynı RGB ise seçilir; degrade için açık renk/tolerans ve tüm dış kenarda eşleşme gerekir. Belirsizlikte veya anlamlı ayrık öğede otomatik silme yapılmaz. Eşik öncesi görsel chroma-key'de yerel ayrılmış PNG, native alfada değişmemiş Source RGBA'dır. Source ve korunmuş görsel eşik sonucundan ayrı tutulur.

**Tek nesne profili v1:** 4-komşulu RGB zemin flood-fill (en büyük kanal farkı ≤ tolerans); görünür RGBA çekirdeği ve 8-komşulu pozitif alfa bileşenleri. Tek çekirdeğin en yüksek alfa değeri en az 128/255 olmalı. Ayrık, en çok dört piksel ve en yüksek alfa ≤32/255 gürültüsü yalnız SingleObject profilinde önizlemeden temizlenebilir; daha kuvvetli/büyük ayrık bileşen veya çekirdeksizlik manual review. Kılıç gibi çapraz bağlı düşük alfa ayrıntı korunur. Eşik yokken kalan alfalar korunur; eşik 0–255 dahilî cutoff, sıfır alfa her zaman sıfır, kalanlar opak; her defasında aynı korunmuş eşik öncesi PNG'den hesaplanır. HD/VFX/soft-edge PreserveGradients profilinde anlamlı ayrık parıltı ve kademeli alfa korunur, otomatik chroma-key ve binary cutoff reddedilir. Görünür opak RGB değiştirilmez. Bütçe 8.388.608 piksel, mevcut PNG boyut sınırı, iptal denetimi. Bunlar konservatif yerel v1 karar değerleridir, genel semantik ayırma güveni değildir.

**Yerel ölçüm (yeni AI isteği: 0):** [Input PNG'ler, hash, tekrar çalıştırma](../../../../../crates/core/tests/fixtures/background-transparency/README.md) · [32/64 karşılaştırma](../../../../../crates/core/tests/fixtures/background-transparency/calibration/comparison.png). El ile oluşturulmuş analitik fixture'lar; gerçek sağlayıcı çıktısı olarak sunulmaz.

| Örnek/yöntem | 32×32 eşik öncesi / 128 / 32 geri | 64×64 yeniden decode | Kenar |
| --- | --- | --- | --- |
| Native RGBA şövalye | Uç 2 piksel alfa 96/64; yüksek eşik 0/0, geri 255/255; çekirdek aynı RGB | Uç her piksel 2×2 blok; yüksek yok, geri var | Bilinen uç RGB (209,226,235); ayrık alfa 12 gürültüsü temizlendi |
| Opak düz zemin şövalye | Zemin alfa 0, uç 255; her iki eşikte uç var | Aynı dört piksel blokları | Opak yeşil zemin kalmadı; çekirdek RGB aynı |
| Opak kompozit şövalye | Uçta özgün alfa yok, 255 kalır; eşik geri çekmek özgün yarı saydamlığı geri üretemez | Aynı kirli uç | (75,214,119) karışık RGB kalır; decontamination/semantik ayırma garantisi yok |
| Degrade zemin | Auto ve dar tolerans reddedildi; açık (40,120,160)/16 ile zemin alfa 0, nesne korunur; cutoff sonucu aynı | Aynı | Sınanan renk aralığında zemin kalmadı |
| Yumuşak iksir | PreserveGradients: 64/128/192 alfa ve ayrık parıltı korunur; binary eşik reddedildi; opak kompozit de otomatik reddedildi | Kademeli alfa birebir 2×2 | Yerel yöntem karışmış RGB/alfayı uydurmaz |
| Ayrık ayrıntı | SingleObject, anlamlı ayrık öğeyi silmeden manual review | Üretilmez | Source değişmez |

Yerel deney gerçek Rust Project import, grid ve integer-scale işlemlerini kullanır; 64×64 PNG'ler yazılıp mevcut delivery inspection decoder ile okunur. Ürün Job journal her iki Project oturumunda boş; bağlantı veya Codex oturumu gerektiren işlem yok. Ara görüntüler testte ayrı import edilmiştir; yeni Candidate lineage/kayıt ve 14.02 Revision kabulü sonraki ticket'lara aittir.

**Gerçek sağlayıcı sınırı:** 05.12 yerel geliştirme GO'su dağıtım veya OpenAI kullanım koşulu onayı değildir. Bu çalışmada PATH'te T3 tarafından sağlanan Codex 0.172.0 görüldü; yeni kota tüketen çalıştırma için açık opt-in ve ayrı doğrulanmış uygun oturum seçimi yapılmadı. Login, API anahtarı, token aktarımı veya gerçek turn yapılmadı. 12.03'ün [arşivlenmiş App-server Source'ları](../../../../../crates/core/tests/fixtures/real-grid/README.md) (clean-guided, uncertain-draft, character-a) ayrıca yeni decoder ile sınandı: üçü de gerçek partial alpha taşır, PreserveGradients RGBA'yı birebir korur; üçünde de SingleObject manual review ister. Bunlar yeni eşleşen native-alpha deneyi/iş günlüğü değildir. AI yolunun gerçek istek sayısı, kenar bulaşması ve 32/64 tip geri dönüşü henüz ölçülmedi; 1, 2, 3 ve 5 numaralı kabul kutuları açık. Gerçek karşılaştırma tamamlanana kadar yöntem yalnız yukarıdaki güvenli yerel profillerde seçilir; genel AI/yerel üstünlüğü kesinleşmedi.

**Bağımlı arayüz (Rust editing):** `inspect_background(&DynamicImage) -> AlphaInspection`; `prepare_background(&DynamicImage, BackgroundMethod, AlphaProfile, &CancellationToken) -> Result<DynamicImage, BackgroundError>` immutable pre-threshold PNG piksel girdisi; `apply_alpha_threshold(&DynamicImage, Option<u8>, AlphaProfile, &CancellationToken) -> Result<DynamicImage, BackgroundError>` önizleme. `BackgroundMethod::{Auto,NativeAlpha,ChromaKey{color:[u8;3],tolerance:u8}}`, `AlphaProfile::{SingleObject,PreserveGradients}`. `None` binary olmayan önizleme; `Some` cutoff. 14.01/02 ortak PNG encoder/decoder, Project lease, Source ve yerel kayıt sahipliğini kullanır; aynı girdi referansı ve yöntem sürümü (`BACKGROUND_ALGORITHM_VERSION = "1"`) saklanmalıdır. Yeni IPC/UI veya persistence sözleşmesi bu karar ticket'ında eklenmedi.

**Doğrulama:** `cargo test -p gameartcraft-core --locked --test background_transparency` (7/7; TDD red/green dahil; dar tolerans regresyonu eski haliyle yanlış başarılı, düzeltme sonrası reddedildi), `bun run verify` (175 Vitest + 25 report testi, Rust workspace/Clippy) ve `bun run workflow:lint` başarılı. CI `pixel-regression` job'ına yeni Rust entegrasyon testi bağlandı. Hosted CI, imzalı/paketli Electron ve fiziksel offline ağ kesintisi çalıştırılmadı; yeni UI, IPC ve native binding bu ticket kapsamında yok. Rust standard bütçeler/decoder/encoder sahibi ve immutable Source davranışı korundu; yeni bağımlılık yok.

[Phase Specification](../spec.md)
