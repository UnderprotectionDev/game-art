# 02 — Scale by an Integer Factor

**What to build:** Tam sayı büyütme yeni detay üretmez; her kaynak pikselin rengi ve alpha değeri çoğaltılır, ölçeklenmiş yerel PNG yeniden okunarak ölçüsü ve RGBA blokları doğrulanır. Aynı kontrol PNG dışa aktarımı hazır olduğunda teslim dosyasında tekrarlanır.

**Blocked by:**

- [10.01 Correct the Pixel Grid](01-correct-the-pixel-grid.md) — hedef grid’e oturtulmuş pikseller.

**Status:** completed — yerel ölçekleme ve PNG Export blok doğrulaması tamam

- [x] 32×32 sprite 64×64'e büyütüldüğünde her kaynak piksel aynı renk ve saydamlıkta 2×2 blok olur.
- [x] 32×32 temizlenmiş sprite 64×64'e çıkarılır ve tekrar açılan PNG'de her kaynak pikselin aynı RGBA değerli 2×2 blok olduğu doğrulanır; grid ve ölçek işlemleri AI isteği oluşturmaz.

**Yerel doğrulama (9 Aralık 2026, macOS arm64):** Grid düzeltmesinin kaydedilmiş Candidate PNG'si girdi olarak alınır; immutable Source ve grid Candidate PNG/kayıtları değişmez. Tam sayı çarpanı (en az 2) için Rust çekirdeği RGBA8/RGBA16 kanallarını nearest blok tekrarıyla korur; ölçü/işleme bütçesini aşan veya bozuk girdiyi yeni sonuç oluşturmadan reddeder. Encoder PNG'yi yeniden decode edip ölçü, renk tipi ve bütün kanalları doğrular; staging dosyası da decode ve hash kontrolünden geçer. Yeni Candidate, özgün Source kimliği/yolu/hash'i, grid Candidate lineage'ı, girdi ölçüsü, çarpan ve sürümlü yerel tarif ile taşınabilir Generation Record'a kaydedilir. AI Job/Attempt oluşturulmaz.

- Rust `integer_scale` entegrasyon testi: 32×32 grid → 64×64 PNG'yi yeniden açıp her 2×2 RGBA bloğunu karşılaştırır; 3×2 → 9×6 örneğinde opak, kısmi alfa ve tam saydam pikselleri, deterministik tekrarı, bozuk girdi, geçersiz çarpan, işleme limiti, kapalı Project, değişmez Source/grid ve yeniden açılışı sınar. `pixel_grid` testi 16-bit kanalları 3×3 blokta birebir doğrular. Ortak TS/Rust sözleşme ve oRPC hata kodları sınanır. CI `pixel-regression` iki çekirdek test takımını çalıştırır.
- RTL ve gizli paketlenmiş Electron: çevrimdışı klavye etkileşimi, geçersiz çarpan, hata/tekrar, doğru Candidate kimliği, 64×64 doğrulanmış sonuç ve yeniden açılış; disk PNG'sinin Canvas decode'unda 4096 eşleşen görüntü pikseli. Canvas premultiply eder; ham RGBA kanalları için Rust PNG decode kanıtı kullanılır. Sahte sağlayıcı çalıştırılmadı ve AI Job listesi boş kaldı.
- Düzeltme turu: `integer_scale` artık 4/4 entegrasyon testi içerir. Tech Stack kapsamındaki 32 vakalık sınırlı `proptest` rastgele RGBA8 değerleri, 1–8 piksel W/H ve 2–5 tam sayı çarpanlarıyla public import → grid Apply → scale Apply → PNG yeniden decode yolunda her bloğun renk/alfa eşitliğini kontrol eder; ayrı literal RGBA16 testi korunur. Scale preview aynı doğrulanmış PNG’yi ikinci kez decode etmez.
- **Açık (sonraki faz):** PNG Export hazır olduğunda teslim edilen PNG'nin yeniden decode edilip blokların aynı biçimde doğrulanması. Bu dilimde gerçek AI çağrısı veya dağıtım yapılmadı.

**Güncel durum (24 Aralık 2026):**

- Yukarıdaki açık madde kapandı. [18.01](../../18-png-export/tickets/01-validate-the-exported-png.md) teslim dosyasını yeniden decode eder ve tam sayı blokları doğrular.
- Onaylı Revision doğrudan ölçeklenmez. Kullanıcı Revision’dan Grid ile yeni bir Candidate hazırlar ve bu Candidate’ı ölçekler. Scale aracı Revision açıkken bunu söyler. Bu sınır bilinçlidir. [Electron testi](../../../../../apps/desktop/tests/background.e2e.test.ts)
- Grid artık yalnız saydam veya opak piksel üretir. %50’nin altındaki alfa tamamen saydam, kalanı tamamen opak olur. Bu yüzden yukarıdaki 3×2 → 9×6 örneğindeki kısmi alfa artık Grid’den geçmez. [`integer_scale.rs`](../../../../../crates/core/tests/integer_scale.rs) bunu `rectangular_grid_enlarges_binary_alpha_pixels_and_rejects_corruption` testiyle sınar.

**Nihai entegrasyon doğrulaması (9 Aralık 2026, macOS arm64, `ff0d1d5` ürün kodu):** `bun run verify` (146 Vitest, 25 rapor testi, Rust workspace ve Clippy), `bun run knip`, `bun run workflow:lint`, yerel `pixel-regression` kapsamı (12 grid, 4 integer scale, 4 palette lock, 6 reference generation), `bun run package:smoke`, gizli `bun run test:packaged` (15 geçti, 1 dev-only atlandı) ve gizli `bun run test:electron` (16/16) geçti. Hosted CI veya imzalı dağıtım yapılmadı. Ticket kutuları yalnız yerel doğrulanan davranışlar için kapalıdır.

**Silgi sonrası ölçekleme doğrulaması:** Grid'den sonra kaydedilen silgi sonucu tam sayı ölçeklemenin girdisidir. PNG teslim testi kilitli paletle hazırlanmış 32×32 görseli siler, 2× büyütür ve onaylar. Proje yeniden açılınca teslim PNG'sindeki saydam piksel dahil her 2×2 RGBA bloğu, silgi sonucuyla eşleşir. [Rust teslim testi](../../../../../crates/core/tests/png_export.rs) · [Paketli düzenleme testi](../../../../../apps/desktop/tests/correction-approval.e2e.test.ts)

**Kanıt güncellemesi (17 Aralık 2026):** `020faac3` editörü birleşik çalışma alanına taşırken integer scale RTL kapsamını taşıyan `apps/desktop/tests/pixel-grid.test.tsx` dosyasını sildi. Yukarıdaki RTL kanıtı (geçersiz çarpan, hata/tekrar) artık bir testle desteklenmiyor. Kriterleri şimdi [`pixel-grid.e2e.test.ts`](../../../../../apps/desktop/tests/pixel-grid.e2e.test.ts) (offline grid düzeltmesi ve integer scale), [`correction-approval.e2e.test.ts`](../../../../../apps/desktop/tests/correction-approval.e2e.test.ts) (cleanup sonrası ölçekleme ve Revision onayı) ve [`integer_scale.rs`](../../../../../crates/core/tests/integer_scale.rs) kanıtlar.

[Phase Specification](../spec.md)
