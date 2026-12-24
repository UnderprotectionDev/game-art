# 01 — Remove the Background

**What to build:** Bir görselin arka planı 14.03’te seçilen yöntemle ayrılır ve ince ayrıntıyı koruyan eşik öncesi görsel saklanır.

**Blocked by:**

- [07.01 Single PNG Import](../../07-png-import/tickets/01-single-png-import.md) — yerel düzenlemeye alınmış PNG ve korunmuş kaynak.
- [14.03 Decide the Background Removal Method](03-decide-the-background-removal-method.md) — seçilen arka plan kaldırma yöntemi ve eşik öncesi kaynak.

**Status:** yerel düz zemin kabulü doğrulandı. 14.03’ün gerçek sağlayıcı ve belirsiz kenar örnekleri açık.

**Scope condition:** [14.03 kararı](03-decide-the-background-removal-method.md) otomatik ayırma yöntemini ve eşik öncesi görselin kaynağını belirler. AI ile otomatik ayırma seçilirse yalnız bu adım bağlantı gerektirir. Düz renkli zeminin chroma-key temizliği ve korunmuş yerel görselden eşik hesabı her iki durumda da çevrimdışı çalışır.

- [x] Düz renk zeminli şövalye adayında zemin pikselleri tamamen saydam olur; şövalyenin opak pikselleri RGB değerlerini korur ve kenarda zemin rengi bulaşmış opak piksel kalmaz.
- [x] Sonuç yeni bir düzenleme adayıdır; Source değişmez ve eşik öncesi görsel 14.02 için korunur.
- [x] Seçilen yöntem AI ise bağlantı yokken işlem kullanılamaz bildirilir; yerel ise işlem çevrimdışı tamamlanır.
- [x] İnternet ve Codex oturumu olmadan içe alınmış düz renk zeminli PNG’de chroma-key uygulanır. Yeniden okunan PNG’de seçilen zemin saydamdır ve iş günlüğünde AI gönderimi yoktur.

**Kenar temizliği v2.** Tek renkli zeminle karışmış kompozit şövalye fixture’ında Rust, komşu ön plan örnekleriyle tutarlı iki uç pikselin rengini ve yaklaşık kapsamasını hesaplar. Sağlam opak piksellerin bütün RGBA değerleri korunur. 32 ve 64 piksel teslimlerde düşük eşik ucu korur, yüksek eşik kaldırır ve tekrar düşük eşik ucu geri getirir. Source ve eşik öncesi PNG ayrı kalır. V1 kayıtları kendi PNG’leriyle okunur. Belirsiz kompozitler ve sağlayıcı kaynağında bulunmayan ayrıntılar 14.03’te açık. [Rust regresyonu](../../../../../crates/core/tests/background_transparency.rs)

## Uygulama ve doğrulama — 10 Aralık 2026

- **Yerel yöntem:** 14.03'ün v1 public Rust piksel fonksiyonları gerçek decode ile çalışır. RGBA container tek başına native saydamlık sayılmaz. Auto yalnız doğrulanmış yöntemle ayırır; açık Chroma-key RGB/tolerans alır. Tek nesne belirsizliğinde manuel inceleme hatası döner ve sonuç yayınlanmaz. Native alfa PreserveGradients profilinde değişmez; SingleObject yalnız 14.03'te belirlenen çok küçük ayrık alfa gürültüsünü temizler. HD'de SingleObject reddedilir. Özgün alfa kaybı veya kompozit kenar decontamination garantisi verilmez.
- **Candidate ve Lineage:** `editing::background_candidate` açık Project lease'i ile seçili doğrulanmış Candidate/Revision PNG'sini işler; Source kimliği, yolu, SHA-256 ve önceki sonuç bağı değişmez. `storage/project_files` aynı staging dizininde doğrulanmış `result.png`, `pre-threshold.png` ve `result.generation.json` dosyalarını sync + rename ile atomik yayınlar. `local.operation = "removeBackground"`, `algorithmVersion = "1"`, `parameters` içinde `inputResultId`, `method`, `profile`, göreli `preservedPath`, `preservedSha256` saklanır. Recovery parent/Source/PNG yol ve hash'lerini, ölçü/alpha ve lineage'i doğrular. Yarım staging görünmez; hasarlı korunmuş PNG yeniden açılışı engeller. **Güncel kural (17 Aralık 2026):** Hasarlı korunmuş PNG açılışı engellemez. Project açılır, yalnız o sonuç ve ona dayanan kayıtlar hasarlı listelenir. [Hasarlı kayıtlarla açılış](../../../../tech-stack.md#hasarli-kayitlarla-acilis)
- **14.02 için seam:** `editing::background_preserved_png(&Projects, ImportedSourceInput)` ve `prepare_background_read(...).preserved()` kaydedilmiş background Candidate kimliğiyle tam, doğrulanmış eşik öncesi PNG byte'larını verir; `BackgroundRecipe` yöntem/profil ve referansı içerir. Grid hazırlama arka plan sonucu üzerinden çalışır, Generation Record yine özgün Source'u gösterir; onay ve yeniden açılış mevcut ownership yolunu kullanır. Background-derived grid'de eski binary threshold alanı kapalıdır; aynı korunmuş PNG'den yeniden hesap, eşik UI ve lifecycle 14.02'ye aittir.
- **Tech Stack izleme:** PNG/recipe davranışı Rust editing + image/png; kalıcı kayıt Rust project_files ve mevcut Project lease. Approval assets sahibinde kalır; grid etkili girdi ile özgün Source'u ayırır. Napi AsyncTask, worker native adapter ve oRPC/Zod MessagePort yalnız doğrulanmış domain komut/sonuçlarını taşır (`inspectBackground`, `applyBackground`, `listBackgroundResults`, `backgroundPreview`). Renderer TanStack Form + Query (`networkMode: "always"`) ile taslak ve çağrı durumunu yönetir; domain piksel mantığı eklenmedi. 06.4'te Local label, gerçek alfa durumu, hex/renk seçimi, tolerans, işlemin pending/hata durumu ve checkerboard önizlemesi kullanılır. AI Job journal'a yeni iş gönderilmez; yeni dependency yok.
- **Kabul kanıtı:** Gerçek geçici Project'te 14.03 knight-opaque fixture'ının tüm zemin pikselleri alfa 0, tüm özgün opak foreground RGBA değerleri aynı; Source byte'ları ve pre-threshold PNG korunur. Reopen, eksik staging, bozuk preserved PNG, native kılıç ucu alfası 64, potion gradual RGBA, anlamlı ayrık öğe reddi, grid/approval round trip ve boş Job journal sınandı. Rust/TS aynı contract fixture; oRPC hata eşleme ve RTL çevrimdışı yerel akış doğrulandı. macOS arm64 imzasız **hidden/non-activating packaged Electron**: Chromium offline, çağrıyı yakalayan Codex fixture ve ayrı user data ile Chroma-key, decode, Source/record byte eşitliği, reopen ve boş Jobs görünümü geçti. Fiziksel ağ kesintisi ve imzalı dağıtım çalıştırılmadı; 14.01 için yeni AI isteği yapılmadı. 14.03 eşleşen deneyinin kalan fidelity/cutoff kabulleri ve 14.02 yaşam döngüsü bu ticket dışında kaldı.

**Güncel durum (24 Aralık 2026, #160):** Cutout ve Alpha ayarlarını artık TanStack Form değil editör Store’u tutar.

**Kontroller:** `bun run verify` (187 Vitest + 25 report testi, Rust workspace/Clippy); `bun run package:smoke`; hedefli packaged Chroma-key ve grid, correction approval, palette, PNG import, smoke regresyonu (6 geçti, yalnız development-origin smoke pakette atlandı).

### İki eksenli inceleme düzeltmesi — 10 Aralık 2026

- Background lineage bulunan bir sonuçtan tekrar Remove Background, kesilmiş Revision piksellerini yeni eşik öncesi kaynak olarak kaydetmez. Rust editing işlemi reddeder; renderer doğrulanmış background durumunda hazırlama formunu göstermez. PreserveGradients → SingleObject dönüşümü de reddedilmeye devam eder.
- Grid inspection/preview artık özgün Source için gerçek yol, SHA-256, ölçü ve alfa kanıtını; background hazırlamasından gelen etkili PNG için ayrı `preparationInput` Candidate kimliğini taşır. `gridInputPreview` ve `inputPng` etkili girdiyi temsil eder. Grid ölçümü ve canvas etkili girdiyi, Immutable Source etiketi özgün kanıtı kullanır. Approval özgün Source yol/hash eşitliğini atlamaz. Hazırlama, approval ve project snapshot doğrulamaları etkin Project cancellation token'ını taşır.
- Lineage çözümü kayıt yollarını bir kez indeksleyen, döngü/çift kimlik ve Source tutarsızlığını reddeden iptal edilebilir yürüyüş kullanır; renderer background descendant listesi parent–child indeksiyle hesaplanır. Yeni bağımlılık veya ürün state'i yok.
- Core regresyonu: background grid önizlemesi özgün Source kanıtı ve ayrı etkili Candidate byte'larını eşleştirir; approval/reopen sonrası Source byte'ları değişmez. Yüksek eşikli onaylı Revision'da tekrar Remove Background reddedilir ve düşük cutoff ile kılıç ucu geri gelir. Paketli offline Chroma-key, threshold ve grid/scale akışları geçti.

### Kullanıcı akışı düzeltmesi — 11 Aralık 2026

Library, import sonrasında tüm Candidate editörlerini listelemek yerine yalnız yeni Candidate editor'ünü açar. Candidates / Revisions / Inspect PNG gerçek sekmelerdir; galeri kartları yalnız thumbnail, ölçü, durum ve kısa kimlik taşır. Original Source solda; Background & alpha varsayılan araç, Pixel grid ile Palette & color ayrı sekmelerdir. Source details tam kimlikleri ve yolları saklar. Chroma-key renk ve tolerans alanları yan yana; özgün PNG onayı Review original, düzenlenmiş sonuç Review approval ile ayrılır. PNG ve Lineage kuralları Rust'ta değişmedi.

Project X'te Computer Use ile eski ImageGen Source'u seçme, native dosya seçiciyle 32×32 opak kabul fixture'ını içe alma, tek editörün açılması ve yeniden açılan Project'te aynı test adayını seçme gözlendi. Kullanıcının ilk Chroma-key denemesi için renk #1ed250 ve tolerans 0 hazırlanarak bırakıldı; sonuç üretmek için kullanıcıya bırakılan bu canlı düğme ayrı kabul kanıtı olarak sayılmadı. Paketli test aynı fixture'ı işledi ve RGBA/Source/reopen kontrollerini doğruladı. Birden çok import ve Inspect PNG'den import sonrası yalnız yeni editör; galeride iki kayıt ve hiçbir düzenleme kontrolü olmaması ayrıca sınandı.

**Kanıt güncellemesi (17 Aralık 2026):** `020faac3` editörü birleşik çalışma alanına taşırken `apps/desktop/tests/background.test.tsx` RTL testini sildi. Yukarıdaki RTL çevrimdışı akış kanıtını şimdi [`background.e2e.test.ts`](../../../../../apps/desktop/tests/background.e2e.test.ts) (`offline chroma-key publishes an immutable local Candidate and reloads its preserved PNG`) ile [`background_transparency.rs`](../../../../../crates/core/tests/background_transparency.rs) ve [`background_transparency_real.rs`](../../../../../crates/core/tests/background_transparency_real.rs) taşır.

[Phase Specification](../spec.md)
