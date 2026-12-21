# 02 — Reopen an Exported PNG at Its Actual Size

**What to build:** Son PNG tekrar decode edilerek dosyadaki gerçek ölçü okunur; yalnız arayüzde seçilen hedef değerin gösterilmesi yeterli değildir.

**Blocked by:**

- [11.01 View at 1:1 While Editing](01-view-at-1-1-while-editing.md) — gerçek piksel ölçüsünde önizleme.

**Status:** partial — fixture ve uygulama üretimi teslim kabulü tamamlandı; fiziksel ekran kabulü (11.01) açık

- [x] Kabul örnekleri olarak kullanılan 32×32 ve 64×64 PNG dosyaları yeniden açılır ve gerçek ölçüleri gösterilir.
- [x] Yakınlaştırmadan 1:1’e dönen kullanıcı kaynak ve hedef ölçüleri ayrı görür.

**Yerel uygulama ve doğrulama (9 Aralık 2026, macOS arm64):** Library içindeki Export file inspection, ayrı native PNG seçicisiyle açılan dosyayı salt okunur inceler; Import, Candidate, Revision, Job veya Export receipt oluşturmaz. Renderer yalnız Project kimliğini gönderir; worker seçimi tek kullanımlık ve açık projeye bağlı tutar. Rust `exports` mevcut sınırlı PNG okuyucusuyla dosyanın bütün piksel verisini decode eder; gerçek ölçü ve aynı okunan PNG byte'ları birlikte, ince native AsyncTask ve oRPC sınırından taşınır. Kaynak ve Revision Target bilgisi bağlı kayıt olmadığı için ayrı ayrı Unknown; Actual Size dosyadan okunur. Ortak 06.1 viewer 1:1 açılır, 4× ve ardından 1:1 klavye geçişi yalnız görüntüyü değiştirir. Yeniden seçim aynı yoldaki yeni dosyayı okur; iptal ve hata eski görüntüyü güncel sonuç olarak göstermez.

Rust entegrasyon testi ve ortak TS/Rust sözleşme örnekleri 32×32/64×64 RGBA fixture'larını, aynı yolun değişmesini, eksik/bozuk dosyayı (eksik piksel akışı dahil), encoded ölçü sınırını, geçersiz Project girdisini ve Candidate üretilmemesini sınadı. Gizli imzasız Electron paketinde iki fixture için 1:1 canvas tamponu, CSS ölçüsü × DPR ve bütün RGBA değerleri eşleşti; 4× → 1:1 ve Source/Target/Actual ayrımı doğrulandı (grid Source 128×128, Target/Result 32×32). Dosya ve proje manifesti değişmedi, Axe geçti. `bun run verify` (153 Vitest + 25 report testi, Rust workspace ve Clippy), `bun run knip`, `bun run package:smoke`, `bun run test:packaged` (16 geçti, 1 dev-only atlandı), son iki hedefli paket testi, actionlint ve çevrimdışı zizmor başarılı. Pixel-regression CI kapsamına export inspection testi eklendi; hosted çalışma yapılmadı.

**Açık (9 Aralık 2026 itibarıyla; uygulama teslimleri aşağıda kapandı):** 18.01'de gerçek onaylı Revision'dan uygulamanın ürettiği 32×32 ve 64×64 teslimler aynı yolla tekrar sınanacak; export yazımı, receipt ve bağıntıları bu ticket'ta uygulanmadı. Fiziksel Retina/farklı ölçekli ekran değişimi ve yeniden açılan PNG için manuel ekran görüntüsü/not kanıtı 11.01'de açık kalır. Gerçek AI, imza ve dağıtım yapılmadı.

**Entegrasyon doğrulaması (9 Aralık 2026, macOS arm64, `309d0f3a4156c29288f5d6492b07bc8e8303e192`):** İlk birleşik paket koşusunda 64×64 PNG'nin 1:1 dönüşü bir kez zaman aşımına uğradı; hedefli 8 tekrar geçti, 30 tekrarın 29'u geçti ve birinde proje açma sırasında hazır olmayan düğmeye klavye eylemi uygulandı. Test artık etkin/odaklanmış düğmeyi bekler, seçili zoomu ve canvas ölçüsünü RGBA'dan ayrı sınar. İlk zoom zaman aşımının kesin kök nedeni tekrar üretilemedi; ürün davranışına varsayımsal düzeltme eklenmedi. Son tekrarlı paketli koşu 30/30, tam paket koşusu 16 geçti/1 dev-only atlandı ve geliştirme Electron koşusu 17/17. `bun run verify`, `bun run knip`, `bun run package:smoke`, actionlint ve çevrimdışı zizmor geçti. Review bulguları kapatıldı; fiziksel kabul 11.01'de açık.

**Tech Stack inceleme düzeltmesi (9 Aralık 2026):** Native PNG incelemesi mevcut Project lease'ini alıp dosyayı global Projects mutex'i dışında okur ve decode eder; kapanışta mevcut iptal işareti işlem adımları arasında kontrol edilir. Rust entegrasyon testi, kapanmış Project'in hazırlanmış incelemesinin `PROJECT_REQUIRED` ile durduğunu ve yeniden açılışta yeni incelemenin başarılı olduğunu doğruladı. `bun run verify` (154 Vitest + 25 report testi, Rust workspace ve Clippy), Knip, actionlint, çevrimdışı zizmor ve paketleme geçti. İlk paketli koşuda Palette Lock testi zaman aşımına uğradı; hedefli üç tekrar ve sonraki tam koşu (16 geçti, 1 dev-only atlandı) başarılı. Teslim dosyası ve fiziksel ekran kabul durumları değişmedi.

**Uygulama teslimleri (12 Aralık 2026):** 18.01'in paketli testi, onaylı Revision'lardan uygulamanın yazdığı 32×32 ve 64×64 PNG'leri yeniden açıp gerçek ölçülerini 1:1 görünümde doğruladı.

[Phase Specification](../spec.md)
