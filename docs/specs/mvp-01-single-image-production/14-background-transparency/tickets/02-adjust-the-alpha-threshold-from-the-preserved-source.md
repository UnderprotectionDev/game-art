# 02 — Adjust the Alpha Threshold from the Preserved Source

**What to build:** Eşik her değiştiğinde korunmuş eşik öncesi yerel görselden hesaplanır; kesilmiş ince kılıç ucunu geri görmek için AI'ya yeniden başvurulmaz.

**Blocked by:**

- [14.01 Remove the Background](01-remove-the-background.md) — yalnız opak fonun önce ayrılması gereken akış.
- [13.02 Approve a Correction as a Revision](../../13-candidate-approval/tickets/02-approve-a-correction-as-a-revision.md) — aynı Asset’e ait değişmez revizyonlar.
- [14.03 Decide the Background Removal Method](03-decide-the-background-removal-method.md) — eşik öncesi kaynağın ne olduğunu belirleyen karar.

**Status:** partially verified — kabul kriterleri sınanmıştır; engelleyen 14.01 ve 14.03 açık (11 Dec 2026)

**Scope condition:** [14.03 kararı](03-decide-the-background-removal-method.md) otomatik ayırma yöntemini ve eşik öncesi görselin kaynağını belirler. AI ile otomatik ayırma seçilirse yalnız bu adım bağlantı gerektirir. Düz renkli zeminin chroma-key temizliği ve korunmuş yerel görselden eşik hesabı her iki durumda da çevrimdışı çalışır.

- [x] Eşik geri çekildiğinde kaybolan ince ayrıntı yeni üretim işi açmadan geri gelir.
- [x] Şövalyenin ince kılıç ucu eşik artırıldığında kaybolur, azaltıldığında eşik öncesi kaynaktan geri gelir; önizleme kaydedilecek PNG’nin ölçüsünü ve piksellerini gösterir. İkinci AI işi oluşmaz.
- [x] Kılıç ucunu koruyan düzeltme onaylandığında aynı şövalye Asset’ine yeni Revision eklenir ve önceki Revision yeniden açılabilir.
- [x] Ağ ve oturum kapalıyken aynı yerel kaynak üzerinde eşiği yükseltip geri çekmek kılıç ucunu geri getirir. İş günlüğünde yeni AI gönderimi oluşmaz.

## Uygulama ve doğrulama — 10 Aralık 2026

- **Eşik ve Lineage:** `editing::preview_alpha_threshold` salt okunur, `apply_candidate_alpha_threshold` yeni immutable Candidate yayınlar. Seçili Background Candidate veya onaylı Revision kimliğinden doğrulanmış Background lineage çözümlenir. Her hesap aynı `pre-threshold.png` byte'larını sınırlı PNG decoder ile yeniden açar; (0–255) cutoff 14.03'ün v1 SingleObject kontrolünü ve iptal işaretini kullanır. `PreserveGradients` / HD binary cutoff ve belirsiz ayrık öğeler reddedilir; boş sonuç yayınlanmaz. Yalnız Apply kalıcı sonuç üretir; Source ve önceki Candidate/Revision byte'ları değişmez. `alphaThreshold` v1 kaydı parent result ID, cutoff, yöntem/profil, doğrulanmış göreli preserved path/hash ile aynı atomik staging/rename akışını kullanır. Recovery parent ve preserved PNG hash/ölçü/lineage doğrulamasını yapar; aynı korunmuş PNG byte'ları yeni Candidate'da saklanır.
- **Önizleme ve onay:** Local Alpha Threshold slider/sayı TanStack Form taslağıdır; geçerli değer değiştikçe Query'nin ağdan bağımsız salt okunur komutu core önizlemesini yeniler. `ImageViewer` target PNG'yi gerçek 1:1 ve Fit/2×/4×/8× Canvas 2D görünümüyle gösterir. Hedef kayıtlı Target Size'dan (import varsayılanı 32×32), önceki grid ölçüsü ve fit/palet varsa bunlardan çözülür. Büyük integer-scale teslimi için mantıksal grid hedefi kullanılır; büyütme ayrı mevcut işlemdir. Grid hazırlaması gerekirse eski Revision'ın grid/palet ayarları geri yüklenir ama eski PNG yeniden kullanılmaz; yeni hedef PNG review ve onaydan geçer. Core, gerekli grid hazırlaması atlanarak onayı reddeder. Doğrudan uygun düzeltme aynı Asset Revision olarak 13.02'nin mevcut approval sahibine gider.
- **Tech Stack izleme:** Piksel/lease/iptal/PNG doğrulama Rust editing, taşınabilir kayıt ve recovery Rust project_files, Asset/Revision onayı assets. Napi-rs AsyncTask, native worker ve oRPC/Zod MessagePort `previewAlphaThreshold` ve `applyAlphaThreshold` komutlarını ve tipli hataları taşır; yeni bağımlılık, renderer dosya yolu veya sağlayıcı çağrısı eklenmedi. TanStack Form + Query (networkMode: always) ve mevcut Store/Canvas görüntüleyicisi kullanıcı durumunu taşır; piksel dönüşümü renderer'da yapılmaz. Job journal değişmez.
- **Core kabul kanıtı:** 14.03'ün analitik `knight-native.png` fixture'ında (32×32) (30,6) RGBA `(209,226,235,64)` kaynak uç pikseli cutoff 128'de alfa 0, cutoff 32'de `(209,226,235,255)` olur; ayrık alfa gürültüsü geri gelmez. Yüksek eşik Candidate'ından yeniden önizleme ve ardından Revision'dan düzeltme aynı preserved PNG byte'larını kullanır. 32×32 grid ve 64×64 integer ölçek sonucu yeniden decode edildi; uç 2×2 blokta birebir RGB/alfa ile geri geldi. Önceki 64×64 grid+Palette Lock onayı üzerinden düzeltmede hedef önizleme ve yeni grid PNG'si byte eşit, paletli uç RGBA `(17,34,51,255)`; hazırlama atlanarak onay reddedilir. Yeni Revision aynı Asset ID, farklı Revision ID; önceki PNG ve Source yeniden açılışta değişmez. Bozuk preserved PNG recovery'de reddedildi; kapatılan Project lease'inde bekleyen işlem yayın yapmadı. PreserveGradients profili cutoff komutunu reddetti; Job journal boş.
- **Paketli kabul kanıtı:** macOS arm64 imzasız **hidden/non-activating packaged Electron** testinde Chromium offline ve çağrıyı işaretleyip başarısız olan sahte Codex binary ile native şövalye içe alındı. 32×32 1:1 Canvas backing store'da 128→32→128 değişiminde tip RGBA doğru; 4× görünüm 128×128; klavye ile Apply ve onay. Yeni Asset'in cutoff 128 Revision'ından cutoff 32 düzeltmesi onaylandı; önceki Revision yeniden açılışta aynı PNG, aktif Revision aynı Asset, Source/record byte'ları değişmez. Jobs boş ve provider marker yok. Alfa kontrolü Axe taramasında ihlal yok.
- **Sınır:** Fiziksel ağ kesintisi, gerçek Codex oturumunda oturum kapatma, imzalı dağıtım ve ekranlar arası fiziksel Retina 1:1 kabulü yapılmadı. Bu yerel ürün akışı yeni AI üretim isteği/kota tüketmedi. 14.03'teki gerçek sağlayıcı Source'larında AI tarafından kaybedilmiş ayrıntının geri getirilememesi, opak kompozit kenar decontamination ve genel soft-edge fidelity açık kalır; 14.03 kabulü tamamlandı olarak işaretlenmedi.

**Kontroller:** `bun run verify` (191 Vitest + 25 report testi, Rust workspace/Clippy; 13 background integration testi, gerçek kota tüketen testler ignore); `bun run knip` (mevcut yapılandırma uyarıları); `bun run package:smoke`; hedefli paketli background, grid/scale, correction approval, palette, PNG import, smoke regresyonu (7 geçti, development-only origin smoke pakette atlandı), threshold Axe kabulü geçti; mevcut correction-approval regresyon testinde klasör seçimi ile Create/Open etkinleşmesi arasındaki yarış, etkin düğmeyi bekleyerek düzeltildi ve gerçek oturum yerine yerel başarısız Codex fixture’ı ile izole edildi. Entegrasyon tipindeki captured replay CI değişikliğiyle `bun run workflow:lint` geçti.

### İki eksenli inceleme düzeltmesi — 10 Aralık 2026

- Rust project_files doğrulanmış lineage olgularını (pixel-art kökeni, mantıksal Target Size, önceki grid ayarı) verir; doğrudan approval uygunluğunun tek sahibi Rust assets'tir. Background result sözleşmesindeki `requiresGridPreparation` aynı kararı taşır; import, generation ve Revision arayüzleri bağımsız ölçü uygunluğu hesaplamaz.
- 48×48 import regresyonunda threshold önizlemesi 32×32, Apply sonucu kaynak ölçüsünde kalır. Doğrudan approval `PREPARATION_REQUIRED` döndürür; 32×32 grid önizlemesi threshold hedef pikselleriyle eşleşir ve onaylanan Revision tam olarak incelenen PNG'dir. Yeniden listelenen Candidate da grid gereksinimini bildirir.
- Onaylı threshold Revision için inspection, doğrulanmış lineage cutoff değerini taşır; slider 128'e dönmek yerine onaylanan 32 değerini geri yükler. Core, shared Rust/TS contract, RTL ve hidden packaged Electron regresyonu bunu sınar. Tekrar Remove Background engellenir; aynı pre-threshold PNG'den düşük cutoff restorasyonu mümkündür.

**Düzeltme kontrolleri:** `bun run verify` geçti (195 Vitest + 25 report testi, Rust workspace/Clippy; 14 background integration testi); son güçlendirilmiş tekrar-Remove Background regresyonu dahil hedefli Rust background suite 14/14. `bun run package:smoke` ve hidden/non-activating macOS arm64 paketli regresyon 7 geçti, development-only smoke 1 atlandı. `bun run knip` mevcut 6 yapılandırma ipucuyla ve `bun run workflow:lint` bulgusuz geçti. Mevcut Cargo rayon unused-dependency uyarısı devam ediyor. Yeni AI isteği yok; gerçek sağlayıcı/kota testleri çalıştırılmadı, 14.03 açık fidelity kabulleri değişmedi.

### Kullanıcı akışı düzeltmesi — 11 Aralık 2026

Seçili Candidate / Revision detayında yalnız bir background sonucu ve eşik kontrolü gösterilir; Saved background results önceki saklanan sonuçları açar. Yeni cutoff Candidate'ı kaydedilince seçilir. Kaynak hazırlama ayarları sonuçtan sonra açılır bölüme taşınır. 4× başlangıç önizlemesi seçili yerel editörde daha okunabilir; aynı editor Store'u cutoff önizlemeleri değişirken 1:1 veya kullanıcının seçtiği zoom'u korur. Eski Revision salt okunur ve View active Revision aynı Asset'in yeni aktif kaydını açar. Rust eşiği, Lineage, onay ve Job kuralları değişmedi.

Güncel macOS arm64 imzasız hidden/non-activating paketli koşuda 9 test geçti; development-only smoke atlandı. 128→32 kılıç ucu, Canvas 1:1 zoom'un korunması, saklanan cutoff sonuçları arasında seçim, aynı Asset'e yeni Revision, eski Revision reopen, boş Job journal, palette/grid/export ve import regresyonları geçti. `bun run verify` (197 Vitest + 25 rapor testi, Rust workspace/Clippy), `bun run package:smoke` ve `bun run knip` (mevcut ipuçları) geçti. 14.03'ün gerçek örnek fidelity kabulü değişmedi; yeni AI isteği yok.

**Kanıt güncellemesi (17 Aralık 2026):** `020faac3` editörü birleşik çalışma alanına taşırken `apps/desktop/tests/background.test.tsx` RTL testini sildi. Onaylı cutoff'un geri yüklenmesi ve threshold akışı şimdi [`background.e2e.test.ts`](../../../../../apps/desktop/tests/background.e2e.test.ts) (`offline threshold restores the knight tip and approves a new Revision without AI`) ve [`background_transparency.rs`](../../../../../crates/core/tests/background_transparency.rs) ile kanıtlanır. Slider'ın onaylı 32 değerini geri yüklemesi için renderer düzeyinde ayrı RTL kanıtı artık yok.

[Phase Specification](../spec.md)

### Düzeltme — 11 Aralık 2026

- Grid sınırının (128) üstünde onaylanmış ve daha küçük mantıksal hedefi olmayan Revision'ın eşik düzeltmesi kendi ölçüsünü korur ve doğrudan onaylanabilir. Bu tarihsel koşuda onaylanmamış import için 32×32 varsayımı kullanıldı. Güncel Alpha kuralı aşağıdadır.
- Background sonuçları ve import'lar en yeni yayın önce listelenir (Generation Record `createdAt`); yeniden açılışta etkin sonuç son kaydedilendir.


### Güncel Alpha kuralı — 25 Aralık 2026

- Gerçek saydamlığı olan kayıt doğrudan Alpha'ya açılır. Apply tek yeni Candidate kaydeder. Önceki iki adımlı kayıtlar açılabilir.
- Önizleme ile kaydedilen PNG aynıdır. Integer Scale sonrasında büyütülmüş ölçü korunur ve hazırlanmış sonuç doğrudan onaylanabilir.
- Kaydedilmiş eşik tekrar ayarlanırken kendi eşik öncesi PNG'si kullanılır. Saydam görseldeki soluk parçalar eşik uygulamasını engellemez.
