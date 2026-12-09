# 02 — Select or Disable a Style Profile

**What to build:** Üretim başlatılmadan önce stil seçilir veya devre dışı bırakılır. Profilin kapalı olması kayıtlı profili silmez.

**Blocked by:**

- [09.01 Create a Style Profile](01-create-a-style-profile.md) — kaydedilmiş stil kuralları ve referanslar.
- [06.02 Generate Multiple Candidates from Text](../../06-generation/tickets/02-generate-multiple-candidates-from-text.md) — tariften üretilen adaylar ve gerçek üretim girdileri.

**Status:** completed — local fake-provider acceptance verified

- [x] Profil kapalıyken hiçbir profil kuralı veya paleti işe uygulanmaz.
- [x] Alevli profilinin kuralları, referansı ve paletiyle bir iş; profil kapalıyken aynı projede başka bir iş yürütülür. Kapalı işte profilin hiçbir içeriği kullanılmaz.

## Yerel uygulama ve doğrulama (9 Aralık 2026, macOS arm64)

- Generation Composer, her iş için **Off** (varsayılan) veya kaydedilmiş tek Style Profile'ı açıkça seçtirir. Alevli seçildiğinde kurallar, Art Type, sabit onaylı Revision ve Palette/Palette Lock özeti ve fiili Reference önizlemesi görünür. Profil açıkken bağımsız Reference veya Palette ile çakışma varsa gönderim durur; bağımsız seçimi kaldırmak veya Off'a geçmek açık kullanıcı kararıdır. İki Reference gönderilmez. Off, bağımsız Art Type/Target Size/grid taslağını geri getirir; bağımsız Reference ve Palette Lock ayrıca seçilebilir. Profil kaydı değiştirilmez.
- TanStack Form bağımsız ve profille uyumlu ayar taslaklarını tutar; Query mevcut `styles.getStyleProfile`, `listPalettes` ve `jobs.referencePreview` komutlarından okur. `jobs.start` Zod/oRPC üzerinden değişmeyen worker/napi-rs sınırından Rust sahibine ulaşır. Rust `jobs`, geçerli seçimi proje sahibi `styles` ve doğrulanmış Revision üzerinden çözer; Job journal'ında profil kuralları, Palette renk kümesi, kilit, Art Type ve Reference kimliği/hash'i sabitlenir. Aynı Request ID aynı girdiyi döndürür, değişen seçim reddedilir. Retry yalnız bu snapshot'ı kullanır; Reference yeniden okunurken kimlik/hash doğrulanır. Eski job'lar eksik seçim alanlarıyla okunur; profil otomatik uygulanmaz.
- Sağlayıcıya tek text ve varsa tek doğrulanmış Reference iletilir. Profil kuralları ve palet renkleri prompt niyetidir; Palette Lock gerçek yerel teknik kısıttır. `editing` sahibinin mevcut v1 RGB eşleme, RGBA koruma, bütçe ve PNG doğrulaması yeniden kullanılır; `storage/project_files` özgün `source.png`, kilitli `result.png` ve versiyonlu Generation Record'u aynı Attempt dizininde atomik yayınlar. Kayıt, Source ve Candidate hash/path kimliklerini ayırır; kilit algoritma sürümü ve seçilen palet saklanır. Off/kilitsiz işte özgün PNG aynen kalır. Sağlayıcı tarafından doğrulanmayan ayarlar uydurulmaz. [Tech Stack sahiplikleri](../../../../tech-stack.md#yerel-veri-ve-arka-plan-işleri) ve [piksel çekirdeği](../../../../tech-stack.md#editör-durum-ve-görüntü-işleme) korunur; yeni bağımlılık yoktur.
- Rust entegrasyonları aynı Project'te Alevli, Off/HD ve bağımsız Palette Lock/Reference işleriyle gönderilen prompt, Revision byte/hash, 16 renkli Palette snapshot ve tam RGBA (kısmi/şeffaf alfa dahil) sınadı. Geçersiz profil, çakışan Reference/Palette, Art Type uyumsuzluğu, Request ID yeniden gönderimi ve profil/palet dosyaları geçici olarak kaldırılıp Project yeniden açıldıktan sonra Retry sınandı. Çökme testi atomik kilitli Candidate yayınlandıktan ancak journal yazılmadan önce worker'ı durdurup Source ve hazırlanmış Candidate'ı yeniden açılışta kurtardı; yeni sağlayıcı isteği yok. Ortak TS/Rust sözleşme fixture'ları ve RTL form davranışı doğrulandı.
- Paketli macOS Electron'da sahte App-server ve gerçek Rust addon ile Alevli 16 renkli kilitli işi ve Off/HD işini tek Project'te çalıştırdık. Wire girdisinde seçili iş için tek gerçek PNG Reference ve kurallar/palet niyeti; Off işinde yalnız bağımsız HD promptu, profil içeriği yok. Tam RGBA piksel eşleşmesi, özgün Source, Palette/Profile ve onaylı Revision byte'ları, kayıtlar ve yeniden açılan job'lar doğrulandı.

`bun run verify` (114 Vitest, 25 report testi, bütün Rust workspace ve Clippy), `bun run package:smoke`, `bun run test:packaged` (14 geçti, 1 dev-only atlandı), `bun run knip` (mevcut yapılandırma önerileri), `bun run workflow:lint` ve migration testleri geçti. Gerçek AI hesabına çağrı yapılmadı; stilin görsel olarak sağlayıcı tarafından ne ölçüde takip edildiği, gerçek izinli AI kabulü, fiziksel native seçici, hosted CI ve imzalı dağıtım bu yerel kanıtın dışında kalır.

[Phase Specification](../spec.md)
