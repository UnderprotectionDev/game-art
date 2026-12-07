# GameArtCraft teknoloji yığını

**Mimari karar: Rust çekirdeği + ince TypeScript katmanı.** Kullanıcı tek bir masaüstü uygulaması kurar. React editörü gösterir, Electron işletim sistemiyle iletişimi ve işçi sürecinin ömrünü yönetir. Proje dosyalarının, piksel işlemlerinin, Codex işlerinin ve kurtarma kurallarının sahibi Rust’tır. Bu belge uygulanacak mimariyi kaydeder.

Masaüstü için **Electron**, yerel veri için **dosya sistemi ve SQLite** seçilmiştir. Bu seçimler ve varlık başına sürümlü JSON üretim kaydı PRD’de karara bağlanmıştır. Mevcut PRD tüm aşamalarda yalnız macOS’u taahhüt eder. Windows mimari taşınabilirlik ve test hedefidir. Windows kurucusunun yayımlanması, platform kapsamının ayrıca değiştirilmesine bağlıdır. ChatGPT oturumuyla gerçek görsel üretimi ve düzenleme teknik olarak doğrulandı; MVP ürün geliştirmesi [AI erişimi kullanım izninin olumlu doğrulanmasına](references/ai-access-validation.md#kullanım-izni) bağlıdır. [Ürün kararları](prd/decisions.md) · [Açık kararlar](prd/open-decisions.md) · [Tamamlanan teknik deneyler](references/ai-access-validation.md)

## Depo ve dağıtım birimleri

**Tek Git monorepo** kullanılır. JavaScript ve TypeScript paketlerini Bun workspaces, Rust paketlerini Cargo workspace yönetir. Kök dizindeki `bun.lock` ve `Cargo.lock` bağımlılık sürümlerini sabitler. Masaüstü bir **modüler monolit** olarak sürümlenir. Landing page ayrı derlenip yayımlanır. Sitenin güncellenmesi masaüstü sürümü çıkarmayı gerektirmez.

| Planlanan konum | Sorumluluk |
| --- | --- |
| `apps/desktop` | Electron main, preload, işçi giriş noktası ve Vite ile derlenen React editörü |
| `apps/web` | TanStack Start ürün sitesi, indirme sayfaları ve sürüm notları |
| `packages/ui` | Her iki uygulamanın kullandığı shadcn/ui bileşenleri, Base UI ve Tailwind tasarım değişkenleri |
| `packages/contracts` | oRPC komutları, Zod girdi/çıktı şemaları, hata türleri ve iş ilerleme olayları |
| `crates/core` | Proje, varlık, düzenleme, üretim işleri ve teslim modülleri. Çekirdek Electron veya Node tipi içermez. |
| `crates/node` | Rust çekirdeğini Node-API ile işçiye açan ince napi-rs bağlayıcısı; Cargo derleme girişi ve Bun workspace'inde tüketilen native JS paketi |

[structure.md](../structure.md), MVP ve kabul edilmiş MVP 2 kapsamının **hedef** depo ağacıdır; ilk kurulumda bütün ürün klasörleri oluşturulmaz. Onaylı bağımlılıklar [başlangıç envanterine](#başlangıç-kurulum-envanteri) göre önceden kurulur. Ürün geliştirmesi başladığında MVP’nin ürün modülleri projeler, AI bağlantısı, stil, üretim, adaylar, editör, kütüphane, işler ve PNG dışa aktarımıyla sınırlı tutulur; ortak altyapı başlangıçta hazırlanır; ürün davranışları ilgili geliştirme diliminde eklenir. Diğer modüller ve `crates/cli` ilgili MVP 2 teslim diliminde eklenir. Kararlaştırılmamış HTTP/SDK/MCP paket yerleşimleri ağaca eklenmez ([açık kararlar](prd/open-decisions.md#teknik)).

### JavaScript paket yöneticisi ve çalışma zamanı

**Bun 1.4.5 + Node.js 24 LTS** seçilir. Bun, workspace bağımlılıklarını kurar, script’leri çalıştırır ve lockfile denetimini yapar. Vite, TanStack Start, Vitest, electron-builder ve napi-rs CLI çalıştırılırken Node uyumluluğu korunur; `bun run --bun` ile çalışma zamanı zorla değiştirilmez. Electron uygulaması kendi gömülü Node/Chromium ortamını, Rust çekirdeği kendi native araç zincirini kullanır. **Vitest** frontend ve sözleşme test motoru olarak kalır.

Bun’un hoisted linker’ı `bunfig.toml` içinde açıkça seçilir. Kök manifestte `packageManager: "bun@1.4.5"` kullanılır. Masaüstü workspace’i `selfContained` olarak işaretlenir. Böylece üretim bağımlılıkları paketleyicinin taradığı uygulama dizininde bulunabilir. Paylaşılan UI, sözleşme ve native bağlayıcı paketleri yerel workspace bağımlılıkları olarak bağlanır. Bun workspace kapsamı `apps/*`, `packages/*` ve `crates/node` paketini içerir; Rust crate üyeliği ayrı Cargo workspace tarafından yönetilir. Native bağlayıcının `build.rs` girişi `napi-build` kurulumunu üstlenir. npm registry’deki tam sürüm pinleri korunur. Kök manifestte `trustedDependencies: []` ile başlanır. Bu alan yerleşik güven listesinin yerine geçer. Kurulum script’i gerektirdiği doğrulanan bağımlılıklar incelenerek tek tek eklenir. Electron 45 ikilisi geliştirmede ilk çalıştırmada, CI’da ise açık bir binary kurulum adımıyla edinilir; OS/CPU/Electron sürümüne göre indirme önbelleği kullanılır. Native Rust bağlayıcısı hedef OS/CPU için açık Cargo derlemesiyle üretilir.

**Neden Bun?** electron-builder 26.18.1 kaynak kodunda Bun lockfile tanıma ve bağımlılık ağacını dosya sistemi üzerinden toplama desteği var. Bun 1.4.1, Electron paketleyicileri için self-contained workspace yerleşimini getirdi. OhMyGame’in incelenen manifestinde Bun 1.4.2, Electron 43 ve electron-builder 26 birlikte kullanılıyor. GameArtCraft’ta Bun iş akışı aynı tasarım yönünü izler. İlk gerçek kurulumda frozen lockfile, optional native paketler, asar dışı addon, imzalı paket açılışı ve TanStack Start statik üretimi birlikte test edilir. [Bun workspaces](https://bun.com/docs/pm/workspaces) · [Bun 1.4.1](https://bun.com/blog/bun-v1.4.1) · [Bun install](https://bun.com/docs/pm/cli/install) · [Bun script çalışma zamanı](https://bun.com/docs/runtime) · [electron-builder 26.18.1 paket kaydı](https://registry.npmjs.org/app-builder-lib/26.18.1) · [OhMyGame manifesti](https://github.com/WhiteTowerAI/ohmygame/blob/d6eac6785658/package.json) · [Electron ikili kurulumu](https://www.electronjs.org/docs/latest/tutorial/installation)


## Başlangıç kurulum envanteri

Onaylı kurulum, MVP ürün davranışlarından bağımsız hazırlıktır. AI kullanım izni kapısı korunur: gerçek AI bağlantısı, ürün özellikleri ve dağıtım başlamaz. Kurulumda aşağıdaki bağımlılıklar ve araçlar hazırlanır; kullanılmayan ürün modülleri, HTTP/MCP host'u veya CLI crate'i oluşturulmaz. Mevcut sürüm tablolarındaki pinler başlangıç tabanıdır. Yeni onaylanan paketlerin tam kararlı sürümleri henüz doğrulanmadı; kurulum thread'i resmi registry/manifest kayıtlarından peer ve engine uyumunu doğrular, bu belgeye pinleri ekler, sonra kilitli kurulumu yapar. Uyumsuzluk varsa birlikte çalışan paket ailesi yeniden değerlendirilir; alpha/beta/RC veya sessiz sürüm değişikliği kullanılmaz.

| Alan | Başlangıçta kurulacaklar |
| --- | --- |
| Araç zinciri | Node.js, Bun, rustup, Rust/Cargo, rustfmt, Clippy; Bun ve Cargo workspaces; macOS native derleme araçları |
| Desktop | `electron`, `electron-vite`, `electron-builder`, `electron-updater`, `vite`, `@vitejs/plugin-react` |
| React/TS | `react`, `react-dom`, `typescript`, `@types/node`, `@types/react`, `@types/react-dom`, `@types/bun` |
| UI | `shadcn` CLI, Base UI registry'nin tüm bileşenleri ve gerçek registry bağımlılıkları, `@base-ui/react`, `tailwindcss`, `@tailwindcss/vite`, `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`, `sonner`, `react-resizable-panels` |
| TanStack | `@tanstack/react-start`, `@tanstack/react-router`, `@tanstack/react-store`, `@tanstack/store`, `@tanstack/react-query`, `@tanstack/react-form`, `@tanstack/react-table`, `@tanstack/react-virtual`, `@tanstack/react-hotkeys` (kararlı sürüm şartıyla) |
| IPC | `@orpc/client`, `@orpc/server`, `@orpc/contract`, `@orpc/tanstack-query`, `zod` |
| Native | `@napi-rs/cli`, `napi`, `napi-derive`, `napi-build` |
| Rust core | `rusqlite` (bundled), `rusqlite_migration`, `image` (gereken format özellikleri), `png`, `serde`, `serde_json`, `tokio`, `tokio-util`, `rayon`, `tracing`, `tracing-subscriber`, `tracing-appender`, `uuid`, `sha2`, `thiserror`, `time` |
| Storybook | `storybook`, `@storybook/react-vite`, `@storybook/addon-docs`, `@storybook/addon-a11y`, `@storybook/addon-vitest` (aynı kararlı sürüm ailesi) |
| JS kalite | `ultracite`, `oxlint`, `oxlint-tsgolint`, `oxfmt`, `knip`, `fallow`, `react-doctor`, `husky`, `lint-staged`, `size-limit`, `@size-limit/file`, `@lhci/cli`; Bun Audit |
| Test | `vitest`, `@vitest/coverage-v8`, `@vitest/browser-playwright`, `@testing-library/react`, `@testing-library/dom`, `jsdom`, `playwright`, `@playwright/test`, Chromium binary, `@axe-core/playwright`, `tempfile`, `proptest`, Cargo Test |
| Bağımsız CLI | `cargo-deny`, `cargo-llvm-cov`, `actionlint`, `zizmor`; coverage ortamında `llvm-tools-preview` |
| MVP 2 ön kurulumu | `@xyflow/react`, `@orpc/openapi`, `@orpc/zod`, FFmpeg ve ffprobe (geliştirme araçları; dağıtılan ürüne henüz gömülmez) |
| Repo ayarları | `.node-version`, `rust-toolchain.toml`, `.editorconfig`, `.husky/`, lint-staged, `deny.toml`, kalite/test/build yapılandırmaları, Bun/Cargo lockfile'ları |
| CI action'ları | `actions/checkout`, `actions/setup-node`, `oven-sh/setup-bun`, rustup ile sabit Rust toolchain kurulumu, `actions/cache`, `Swatinem/rust-cache`, `actions/upload-artifact`, `actions/download-artifact`, `dorny/paths-filter`, `taiki-e/install-action`, `actions/dependency-review-action`, `github/codeql-action`, Dependabot (Bun, Cargo, GitHub Actions) |

### Ek araçların sahipliği ve doğrulaması

- electron-vite main ve worker için ayrı ESM girdileri, renderer için Vite ve sandbox preload için tek CommonJS çıktı üretir. Vite 8/Electron uyumu gerçek build ile doğrulanır; uyumsuzsa mevcut Vite yaklaşımıyla devam etmek için karar kaydedilir.
- electron-updater masaüstü main sürecinin güncelleme altyapısıdır. Başlangıçta kurulur ancak ağ kontrolü, yayın kaynağı ve güncelleme davranışı yayın kararına kadar etkinleştirilmez. macOS DMG yanında imzalı ZIP ve latest-mac.yml üretimi yayın kabulünde doğrulanır.
- TanStack Query oRPC durum okumaları ve mutation sonuçlarının istemci cache'ini yönetir; Rust job journal kalıcı gerçek kaynaktır, Store editör durumunu taşır. Hotkeys klavye kısayollarını yönetir. Start/Router ürün sitesi içindir; masaüstü route kararı UX'e bağlıdır.
- Lucide ikonları, Sonner toast'ları, resizable-panels bölünebilir panelleri sağlar. Shadcn Base UI registry tüm bileşenleri başlangıçta alınır; üretilen bağımlılıklar tam sürümle kaydedilir. Form bileşeni TanStack Form/Field ile uyarlanır; React Hook Form ikinci ürün form altyapısı olmaz. Table v9 örnekleri uyarlanır; Paper tek koyu tema seçtiği için ortak CSS tema token’larını sağlar; kullanılmayan registry tema sağlayıcısı next-themes kaldırıldı. Registry bağımlılıkları ve Radix/Base UI karışımı denetlenir.
- Rust UUID ürün kimliklerini, SHA-256 içerik doğrulamasını, thiserror tipli hataları, time tarih/saat temsilini, tracing-appender yerel log yazımını sağlar. Tek iş motoru runtime'ı ve sınırlı CPU havuzu korunur.
- Storybook `packages/ui/.storybook` içinde bağımsız React/Vite bileşen kataloğudur; Docs, A11y ve Vitest eklentileri aynı sürüm ailesindedir. Yerel çalışır, ücretli servis gerekmez; üretim paketine girmez. jsdom birim/hook testleri, browser modu story ve gerçek DOM testleri, Playwright paketlenmiş uygulama testleri içindir. Coverage birleştirilirken çift sayım yapılmaz.
- Ortak UI tipografisi [DS.2](design/pages/design-system.md#ds2--typography--data) kararıyla Mitr ve Atkinson Hyperlegible Mono'dur. Değiştirilmemiş font dosyaları ve SIL OFL 1.1 lisansları `packages/ui/src/styles/fonts/` altında tutulur; ortak Tailwind CSS ve Vite ile yerel asset olarak yüklenir, font CDN'si veya yeni runtime bağımlılığı kullanılmaz. Dağıtım kabulünde font lisans bildirimlerinin paketle birlikte teslimi doğrulanır.
- Husky/lint-staged commit öncesi değişen dosyalarda hızlı biçim/lint çalıştırır; tam verify ve testler CI'dadır. CI'da HUSKY=0 kullanılır. Knip'e gerçek girişler ve önceden kurulmuş henüz kullanılmayan paketler için gerekçeli, ilgili ticket ile kaldırılacak istisnalar tanıtılır; genel unused denetimi kapatılmaz.
- GitHub action'ları değişmez commit SHA ile sabitlenir. CodeQL ve Dependency Review yapılandırılır, erişim ve Dependency Graph kapsamı doğrulanmadan zorunlu kabul edilmez. Rapor/performans/yayın işleri ilgili kod ve artefakt oluştuğunda etkinleştirilir. Bağımsız CLI'lar package.json veya Cargo.toml runtime bağımlılığı yapılmaz; sürüm pinli kurulum adımları ile sağlanır.

### Başlangıç dışında kalanlar

- **MVP 1:** Gerçek Codex App-server bağlantısı ve sürüm seçimi (03.01, izin kapısı); Godot 4 kabul ortamı (21.03); grid tespiti, arka plan ayırma ve tek yazma sahipliği mekanizması ilgili karar ticket'larında.
- **MVP 2:** PixiJS/WebGL2 yalnız performans ölçümü gerektirirse; MCP adaptörü ve SDK, ürün CLI argüman ayrıştırıcısı, HTTP host'u ve harici SDK, PSD/Aseprite/BMFont yazıcıları, katman ayırma, atlas paketleme ve animasyonlu WebP yöntemi ilgili dilimde. FFmpeg ürün paketleme/lisans kabulü de ilgili medya diliminde.
- **Kapsam dışı/koşullu bulut:** PostgreSQL, S3, Drizzle, Squawk, bulut entegrasyon CI'ı. Ayrı bulut hesabı, Codex SDK veya API-key fallback kurulmaz.

## Masaüstü, backend ve süreçler arası iletişim

| Sınır | Teknoloji ve görev |
| --- | --- |
| Pencere ve sistem işlemleri | **Electron + TypeScript + electron-vite** pencereyi, klasör seçiciyi, Finder/Explorer’da göstermeyi ve uzun ömürlü `utilityProcess` işçisini yönetir. Renderer sandbox ve context isolation ile çalışır. Preload yalnız izin verilen işlemleri sunar. |
| Ürün komutları | **oRPC + Zod + Electron MessagePort** ile `jobs.start`, `jobs.cancel`, `jobs.get`, `assets.approve` ve `exports.png` gibi komutlar taşınır. Main süreç portu yalnız beklenen yerel ana çerçeveden kabul eder, bağlantıyı açık proje oturumuyla ilişkilendirir ve oRPC işleyicisi üzerinden işi utilityProcess’e iletir. Uzun işlem, günlüğe kaydedildikten sonra UI’a bir iş kimliği döndürür. |
| Yerel backend | **Rust + napi-rs**, ayrı işçi sürecinde çalışır. İşçi yeniden başlatılabilir. CPU yoğun işler sınırlı bir arka plan havuzunda yürütülür. İşçi mesaj döngüsü iptali alır, Rust algoritması iptal işaretini işlem adımları arasında kontrol eder. Rust, native sınıra gelen girdileri doğrular. |
| AI sağlayıcısı | Rust sağlayıcı adaptörü iş günlüğünün ve iptal kararının sahibidir. Seçilen teknik yol yerel `codex app-server` stdio JSON-RPC; Rust süreci ve protokolü yönetir. Exec/SDK yalnız karşılaştırma; kurulu Codex CLI binary’si App-server süreç girişidir; TypeScript SDK ve WebSocket bağımlılığı gerekli değil. Ürün erişimi izin doğrulamasına bağlıdır. |
| Tanılama | Yerel yapılandırılmış loglar, Rust tarafında **tracing** ve katmanlar arasında ortak iş/adaya ait kimlikler. Loglara oturum anahtarları veya varsayılan olarak ham prompt ve görsel içeriği yazılmaz. Kullanıcının gördüğü hata ile iş günlüğündeki kayıt ilişkilendirilebilir. Form doğrulama hatası, iptal, kota sınırı ve sonucu belirsiz sağlayıcı isteği ayrı oRPC hata veya durum kodlarıyla eşlenir. Yeniden bağlanan pencere son durumu önce iş günlüğünden okur. |

**Süreç sınırları.** `apps/desktop/src/main/ipc` güvenilir pencereye port verme, oturum kapsamını bağlama ve yönlendirme; `main/workers` işçiyi başlatma, durdurma ve yeniden kurma; `preload` izinli port aktarımı ve aşağıdaki dar native sistem seçicileri; `renderer/ipc` oRPC istemcisi ve yeniden bağlantı; `worker/ipc` gelen ürün komutlarının taşıma/sonuç eşlemesi; `worker/native` napi-rs bağlayıcısı ile iletişim sorumluluğunu üstlenir. Bu sınırlar ayrı ürün mantığı veya ayrı sunucu değildir. `packages/contracts` yalnız taşıma sınırında gerçekten kullanılan komut, şema, hata ve olay sözleşmelerinin sahibidir; renderer feature’larının birebir kopyası olması gerekmez.

**Native Codex dosya seçicisi (03.01).** Main, beklenen pencerenin yerel ana frame’inden gelen parametresiz `codex:choose-executable` isteğinde native `dialog.showOpenDialog` açar. Seçim işleminin yol girdisi Main → utilityProcess → Rust yönünde kalır; preload bu sistem işlemi için yalnız `chooseCodexExecutable(): Promise<boolean>` sunar. Tanıda doğrulanan yürütülebilir dosya konumu oRPC sonucu olarak gösterilebilir. Renderer çalıştırılabilir yol, shell komutu veya genel IPC kanalı gönderemez. Core seçilen binary’yi doğrular. Bu sistem diyalogu, ürün komutlarının oRPC/MessagePort sınırını değiştirmez.

**Native proje klasörü seçicisi (04.01).** Main, beklenen pencerenin yerel ana frame’inden gelen parametresiz `project:choose-folder` isteğinde native `dialog.showOpenDialog` açar (`openDirectory`, `createDirectory`). Main seçilen yolu çalışan utilityProcess’e iletir ve onay alır; preload yalnız `chooseProjectFolder(): Promise<string | null>` ile gösterim yolunu veya iptali döndürür. Renderer yol gönderemez: `projects.create` sadece Project adını alır; seçili yol işçi sürecinin geçici sistem seçimidir. `projects.current` açık Project kimliğini Rust’tan okur. UI tanımı TanStack Form, oRPC/Zod ve Query ağdan bağımsız (`networkMode: "always"`) çalışır. İşçi yeniden başladığında eski klasör seçimi yeniden kullanılmaz.

**Yerel tanı logu (03.01–03.03).** Main OS’nin `app.getPath("userData")/logs` dizinini işçi başlatılırken verir; napi-rs yalnız yolu iletir. Rust `tracing-subscriber` ile core INFO olaylarını JSON Lines biçiminde, `tracing-appender` günlük rotasyon ve en fazla 7 dosya saklama ile yazar. Disk yazımı olay başına eşzamanlıdır; çöküşte bellek kuyruğu kaybı önlenir, yazılmamış terminal olayın garantisi yoktur. Log yolu kullanılamazsa sabit hata mesajı verilir, yerel çalışma engellenmez. Dosya sayısı sınırlıdır; günlük dosya için ayrı byte kotası yoktur. App-server stderr stdout’tan ayrı 8 KiB tamponla sürekli boşaltılır; ham içerik saklanmaz, yalnız toplam byte sayısı ve boşaltma durumu işlem kapanışında yazılır. Tanı UUID’si Rust → napi-rs → oRPC → AI Connection durum metninin title alanı ile taşınır; aynı kimlik stderr metadata’sı ve tanı sonucunda ilişkilidir. Login Attempt için ayrı core UUID’si kullanılır; sağlayıcı login ID, auth URL, hesap bilgisi, ham hata, prompt ve görsel loglanmaz.

**Effect kararı.** İşin başlaması, iptali, yeniden denenmesi ve kapanıştan sonra kurtarılması Rust’ta tek bir uygulamaya sahiptir. MVP bağımlılıkları arasında Effect bulunmaz. İlerideki CLI da bu davranışı doğrudan Rust çekirdeğinden çağırır. Arayüzden bağımsız bir TypeScript bulut orkestrasyon servisi ürün kapsamına girerse Effect o servisin ihtiyaçlarıyla değerlendirilebilir. [Electron utilityProcess](https://www.electronjs.org/docs/latest/api/utility-process) · [oRPC Electron adaptörü](https://v1.orpc.dev/docs/adapters/electron) · [napi-rs AsyncTask](https://napi.rs/docs/concepts/async-task)

## Editör, durum ve görüntü işleme

| İhtiyaç | Seçim |
| --- | --- |
| Arayüz | **React + TypeScript + Vite**, **shadcn/ui + Base UI + Tailwind CSS**. Paneller, diyaloglar, menüler ve klavye etkileşimleri burada yaşar. |
| Editör durumu | Her açık editör için **TanStack Store**. Bileşenler seçili aday, araç veya yakınlaştırma gibi ihtiyaç duydukları değeri seçiciyle okur. Basit menülerin geçici durumu Base UI’ya bırakılır. |
| Form | **TanStack Form + Zod** üretim, stil profili ve reçete taslaklarını yönetir. Gönderilmemiş alanlar formda kalır. |
| Tablo, galeri ve arama | **TanStack Table** sıralama, filtre ve satır seçimi gereken iş ve teslim listelerinde kullanılır. Aday karşılaştırması CSS Grid ile çizilir. **TanStack Virtual** başlangıçta kurulur; büyük kütüphanede görünür satırları sınırlamak gerektiğinde kullanılır. |
| Tuval | **Canvas 2D + Pointer Events**. React 19 callback ref’i denetleyiciyi bağlar. Temizleme fonksiyonu çizim döngüsünü, dinleyicileri ve abonelikleri kapatır. Kendi editör bileşenlerimizde doğrudan `useState` ve `useRef` kullanımı yerine bu sahiplik düzeni izlenir. |
| Piksel çekirdeği | Rust **image / png** ve ürüne özgü algoritmalar. Kaynak RGBA, grid düzeltmesi, palet eşlemesi, chroma-key, saydamlık, tam sayı ölçekleme, geri alma ve kesin PNG teslimi burada yönetilir. Serde sürümlü düzenleme tariflerini okur ve yazar. |

Örneğin silgi seçimi Store’a yazılır. Kullanıcı sürüklerken ara noktalar canvas denetleyicisinde birikir. Hareket bittiğinde çekirdek tek bir geri alınabilir düzenleme kaydeder. Saydamlık eşiği her değiştiğinde işlem korunmuş eşik öncesi kaynaktan hesaplanır. Tam boy RGBA tamponları her karede oRPC üzerinden taşınmaz. 1:1 önizleme, ekran ölçeği hesaba katılarak çizilir. Otomatik arka plan ayırma yöntemi ve belirsiz grid tespitinin ölçütü örnek görsellerle doğrulanacak ürün kararlarıdır. Renderer feature’ları kullanıcının iş akışlarını ve geçici UI durumunu taşır; route veya ekran kompozisyonu UX kararına göre eklenir. Ayrı `forms/` sınırı yalnız bağımsız form davranışı gerektiğinde açılır. [MVP senaryosu](prd/1-mvp.md) · [TanStack Store](https://tanstack.com/store/latest) · [React callback ref](https://react.dev/reference/react-dom/components/common)

## Yerel veri ve arka plan işleri

| Veri | Kalıcı kaynak ve kurtarma davranışı |
| --- | --- |
| Proje ve görseller | Kullanıcının seçtiği klasörde normal PNG dosyaları, küçük bir proje manifesti, varlık başına sürümlü JSON ve değişmez revizyonlar. Yeni içerik doğrulandığında onay bekleyen aday olarak saklanır; aktif revizyon yalnız kullanıcı onayından sonra güncellenir. Kaynak ve önceki onaylı revizyonlar değişmez. Geçici adaylar Godot teslim klasörünün dışında tutulur. |
| Galeri kataloğu | Uygulamaya gömülü **SQLite + rusqlite** dosya, etiket ve arama indeksini tutar. İndeks proje dosyalarından yeniden kurulabilir. Uzun prompt ve not araması büyüdüğünde SQLite FTS5 kullanılabilir. Katalog uygulamanın yerel veri dizininde proje kimliğiyle tutulur. |
| İş günlüğü | **Ayrı bir SQLite dosyası** ana işi, adayları, durum geçişlerini, deneme sayısını ve çıktı konumlarını saklar. İş günlüğü cihazdaki uygulama veri dizininde proje kimliğine göre tutulur. Taşınabilir üretim geçmişi ve tamamlanmış adayların kaynak bilgisi proje klasöründeki JSON kayıtlarında kalır. Proje başka cihaza taşındığında eski cihazdaki bekleyen işler yeniden başlatılmaz. Kullanıcı ayrı bir kuyruk servisi veya veritabanı kurmaz. |

Rust `storage/project_files` proje manifesti, JSON ve görsellerin kalıcı kayıt ve biçim geçişlerini; `storage/catalog` yeniden kurulabilir galeri indeksini; `storage/job_journal` kalıcı iş günlüğünü üstlenir. Katalog ve iş günlüğünün SQLite şema geçişleri kendi sahiplerinde kalır. Bunlar kalıcılık sınırlarıdır: asset onayı ve revizyon kuralları `assets`, durum geçişleri ve kurtarma kararları `jobs`, arama ve kütüphane davranışı `library` modülünde kalır.

Aynı proje için yazma ve iş yürütme sahipliği tek olmalıdır. Yeni sahip, eski süreç tamamlanmadan aynı adayı devralamaz. Yazma sahipliği alınamayan işlem mevcut veriyi değiştirmeden açık hata ile durur. MVP 2’de masaüstü ile CLI ve dış erişim yollarının aynı çekirdek üzerinde bu garantiyi nasıl sağlayacağı [açık karardır](prd/open-decisions.md#teknik).

**Proje sahipliği ve ilk manifest (04.01).** Rust `projects` seçili mevcut dizinin canonical yolunu doğrular ve dizin tanıtıcısında Rust 1.100.1 standart kütüphanesinin `File::try_lock` özel OS kilidini alır; kilit alınmadan proje dosyası oluşturulmaz. Kilit açık Project’in Rust sahibiyle birlikte tutulur; işlem bitiminde bırakılmaz. Kilit dosyası oluşturulmadığı için stale lock temizliği veya PID tahmini gerekmez. macOS arm64 yerel dosya sistemi deneyi (05.12.2026): bağımsız iki Rust sürecinde aynı boş dizin için sırasıyla `Ok`, `WouldBlock`, ilk süreç sona erdikten sonra `Ok`; dizin boş kaldı. Bu mekanizma deneyi, 04.02'nin üretim yolundaki güvenli bırakma/çökme kabulü yerine geçmez. Windows dizin kilidi doğrulanmadı, macOS ürün hedefidir; kilit alınamayan dosya sistemi/OS'ta işlem yazmadan hata ile durur. Harici yazan uygulamalar bu danışmalı kilide uymak zorundadır; destek kapsamı yerel dosya sistemidir ve açık dizini haricen taşıma/yeniden adlandırma sınanmadı.

**Tek yazma sahipliği deneyi (04.02, 05.12.2026).** Mevcut dizin tanıtıcısı kilidi korundu; yeni bağımlılık, kalıcı kilit dosyası veya PID tabanlı stale-lock kurtarma eklenmedi. macOS arm64 üzerinde iki ayrı Rust test sürecinin gerçek `Projects::create` çağrıları aynı klasöre (biri symlink yoluyla) yarıştı; yalnız bir süreç manifesti oluşturup sahip kaldı, diğeri `OWNERSHIP_BLOCKED` aldı. Sahip normal çıkış yaptığında ve ayrı deneyde SIGKILL ile sonlandırıldığında bekleyen ikinci süreç aynı çağrıdan `PROJECT_EXISTS` aldı: mevcut üretim yolunda bu hata ancak kilit alındıktan sonra döner, dolayısıyla kilit tekrar alınabildi ve mevcut manifest tekrar yazılmadı. Her iki deneyde manifest, önceden var olan görsel ve kayıt dosyasının byte'ları, klasör girdileri değişmedi. Aynı yarış, engel açıklaması/klavyeyle Retry, uygulama kapanışı ve utility process SIGKILL doğrulaması ayrıca iki bağımsız unsigned paketlenmiş Electron örneğinde gerçek Rust addon ile geçti (yalnız native klasör seçicisi ve Codex binary fixture). 04.03'ün review düzeltmesinde dolu proje fixture'ı ile deney genişletildi: normal çıkış ve SIGKILL sonrasında ikinci süreç Open ile aynı Project ve iki kaydedilmiş sonucu kurtarır; üçüncü bağımsız süreç, ikinci sahip Close yapana kadar engellenir, sonra Open ile sahipliği alır. Manifest, PNG ve kayıt byte'ları değişmez. Bu yol Rust süreçlerinde ve gerçek Electron utility process/addon ile doğrulandı. Job/Revision/Source yazma ve sağlayıcı işi henüz uygulanmadığından bunların yaşam döngüsü, çağrı sayısı, yarım yazma esnasında çöküş uzlaştırması veya harici sağlayıcı alt süreçleri hakkında bu deneyden garanti çıkarılmaz. Windows dizin kilidi, diğer dosya sistemleri ve harici dizin taşıma/yeniden adlandırma doğrulanmadı.

**Yazılabilir klasör kontrolü (04 review).** Create ve Open aynı owner edinme yolunu kullanır. OS dizin kilidi alındıktan sonra benzersiz, boş bir geçici dosya `create_new` ile oluşturulup silinir; bu kontrol efektif dosya sistemi izinlerini sınar, mevcut dosyayı değiştirmez. Başarısız kontrol `FOLDER_NOT_WRITABLE`, kilit çakışması `OWNERSHIP_BLOCKED` döndürür. Silme izni yoksa veya bu kısa aralıkta süreç çökerse boş geçici dosya kalabilir; sahiplik dosyası değildir. Native Create/Open/Current/Close işlemlerinin tamamı napi-rs AsyncTask ile çekirdeğin Project mutex'ini arka planda kullanır; uzun kayıt kurtarması utility process mesaj döngüsünde senkron mutex beklemesine yol açmaz.

**Manifest v1.** Seçilen klasör kökünde `gameartcraft.json`: `schemaVersion: 1`, UUID `id` ve `name`; mutlak klasör yolu kayıt edilmez. `storage/project_files` aynı klasörde benzersiz, yalnız yeni oluşturulan geçici dosyayı yazar ve diske senkronize eder; tam dosyayı hedefe yeni hard link ile yayınlar (mevcut isim asla değiştirilmez), sonra geçici ismi temizler. Hard link desteği olmayan dosya sisteminde işlem güvenli hata ile durur. İlk şema olduğundan eski biçim geçişi yoktur; `ci.yml / migrations` ilk yazma ve ortak sözleşme fixture’larını doğrular. 04.03 v1 açma yolunu doğrular; şema yükseltme ve katalog oluşturma ilgili depolama teslimlerinde genişletilir.

**Projeyi yeniden açma (04.03).** Rust `projects` aynı dizin kilidini edinip `storage/project_files` üzerinden manifest v1'i ve kaydedilmiş sonuçları okur; ancak başarılı doğrulamadan sonra Project etkinleşir. Kapatma etkin Project'i ve kilit tanıtıcısını bırakır. Manifest kimliği ve tüm kaydedilmiş göreli yollar klasör taşındığında değişmez; v1 öncesi desteklenen şema yoktur, bilinmeyen sürüm ve geçersiz kayıt yazmadan ayrı hatayla durur. Bu dilim sonuç geçmişini dosyalardan kurtarır; SQLite katalog ve iş günlüğü oluşturmaz veya okumaz. Sonraki iş motoru, taşınabilir geçmişi bekleyen cihaz işi olarak yürütmemelidir.

**Generation Record v1 okuma sınırı.** [17. faz ortak sözleşmesine](specs/1-mvp/17-library/spec.md#generation-record-sözleşmesi) göre uygulamaya ait `assets/` ağacında her sonuç PNG'sinin yanında aynı kök adla `*.generation.json` bulunur (örnek: `assets/knight/source.png` ve `source.generation.json`). Kaynak ve sonuç kimlikleri, göreli yolları ve SHA-256'ları, varsa Asset/Revision, bağlı kaynak ve lineage, gerçek genişlik/yükseklik/alfa ve ayrı Target Size taşınır. `kind` (`ai`, `local`, `import`) kayda özgü alanları ayırır. 04.03 kayıt yapısını, proje içi normal PNG dosyalarını, gerçek ölçü/alfa ve hash'i, yinelenen sonuç kimliklerini ve değişmez Source kimliği için çelişen hash'leri doğrular; kayıt dışı proje dosyalarını değiştirmez. IPC yalnız kurtarılan sonuç/kaynak kimliklerini ve dosya/kayıt yollarını aktarır; prompt ve ham görseller loglanmaz. Create manifesti yayınlamadan önce aynı okuyucuyla mevcut kayıtları doğrular: geçerli sonuçlar ilk Project'e alınır, geçersiz kayıt varsa manifest yayınlanmaz. JSON (manifest dahil) dosya başına 8 MiB, encoded PNG 128 MiB ile sınırlıdır; uzunluk metadata ve sınırlı okuma ile denetlenir. image/png decoder başlığı her eksende 16.384 piksel ve decoder iç ayırmaları 64 MiB ile sınırlar. Decode öncesi metadata'dan gerçek ölçü/alfa ve en fazla 128 MiB açılmış çıktı doğrulanır. Bu sınırlar dosya başına kurtarma bütçeleridir, yeni Target Size ürün kararı değildir. Bu ilk okuyucu ve dolu fixture sonraki üretim/kayıt dilimlerinin temelidir; iş uzlaştırması, katalog, onay/kayıt yazıcıları ve ayrıntı galerisi sonraki ticket'lara aittir.

Dört aday istendiğinde her aday ayrı izlenir. Üçü tamamlanıp biri hata verirse tekrar deneme yalnız hatalı adayı çalıştırır. Kullanım limiti dolduğunda yeni istekler durur. İptal, çalışan işe açıkça iletilir. Tam kapanışta işler durur; açılışta Rust günlüğü diskteki çıktılarla uzlaştırır. Sağlayıcıya ulaşmış fakat sonucu bilinmeyen istek kullanıcı adına otomatik tekrarlanmaz. [MVP yeniden deneme ölçütleri](prd/1-mvp.md) · [SQLite kullanım alanları](https://sqlite.org/whentouse.html)

**App-server yaşam döngüsü:** Belgelenmiş initialize, account/read, modelProvider/capabilities/read, thread/start, turn/start ve item olayları üzerinden çalışır. `imageGeneration` tamamlandığında bildirilen PNG yolu decode ve SHA ile doğrulanıp atomik saklanır; araç bitişi ile turn terminal durumu ayrıdır. Turn gecikirse sınırlı bekleme ve belgelenmiş interrupt; doğrulanmış PNG kaybolmaz, belirsiz istek yeniden gönderilmez. Yerel işleme aynı kaynak ve sürümlü ayarlardan tekrarlanabilir; native seed, kalite, maske ve partial parametresi gönderilmez. [Sağlayıcı sözleşmesi](references/ai-access-validation.md#sağlayıcı-sözleşmesi); [Generation Record](specs/1-mvp/17-library/spec.md#generation-record-sözleşmesi).

**05.01 Job yürütme ve kayıt sınırı.** Ek bağımlılık kullanılmadı: Rust `jobs` tek FIFO worker ile slot/attempt ve terminal durumunu yönetir, `storage/job_journal` bundled rusqlite + rusqlite_migration ile uygulama veri dizininde ayrı `jobs.sqlite3` dosyasını açar (v1: `jobs` tablosu; v2: `usage_limit` tablosu ve Job snapshot'ına project ID taşıyan migration). Project ID ve canonical klasör birlikte scope oluşturur (kopyalanmış aynı manifest başka klasörün pending işini devralmasın); request ID unique, job snapshot atomik SQLite güncellemesi. Her bağlantı kendi çağrısında kullanılır ve farklı thread'lerde paylaşılmaz. Açık Project'in mevcut kilit handle'ı queued/running iş boyunca retained Arc lease ile tutulur. `storage/project_files` sadece eşleşen sağlayıcı artifact'ını sınırlı geçici kopyadan decode/ölçü/SHA doğrulayıp atomik rename ile `assets/<attempt-id>/source.png` ve `source.generation.json` olarak yayınlar; terminal güncellemesi sadece JSON'u atomik değiştirir. Candidate Preview job/result ID ile çekirdekten doğrulanır, en fazla 256 piksel kenarlı gerçek PNG önizlemesi napi-rs Buffer'ın Electron memory-cage kopyalama yoluyla taşınır; worker data URL encode eder, renderer dosya yolu açmaz. Native AsyncTask ve mevcut oRPC/Zod MessagePort üzerinden TanStack Query per project polling görünür progress'i alır; UI domain reducer veya yapay yüzde hesaplamaz; minimal test edilebilir üretim girişi TanStack Form'dadır. Tam üretim ayarları/Approval 06 ve 13'tedir.

**05.01 sağlayıcı zamanı ve tanı:** Aynı `AppServer` stdio adaptörü, bir Attempt başına `thread/start` ve bir `turn/start`, beklenen `codexHome/generated_images/<thread>/<tool>.png` yolunu yalnız eşleşen tool olayından kabul eder. Tanı ve generation wire sınırları ayrı (generation inline taşıma için 64 MiB, bekleyen metadata bildirim sayısı 128); ham prompt/görsel/hesap veya sağlayıcı hata metni loglanmaz. Tanının geçici core snapshot'ına yalnız eşleşen turn'den doğrulama iletilir, yeni tanı/eski kanıt ve account update birbirinden ayrılır. Pozitif sonlu `ProviderTiming` v1: PNG'den sonra grace 5s + bir interrupt/terminal bekleme 5s + owned-child nazik kapanış 5s; önceden PNG olmayan turn için ayrı geçici 10 dk (gerçek ölçüm yok; 06.02 kabulü). Sahte saat ve çöküş uzlaştırması 05.03, rate-limit/read ve limit blok politikası 05.04 kapsamıdır.

## Landing page

**TanStack Start + TanStack Router + React** ile tanıtım, indirme ve sürüm notu sayfaları derleme sırasında statik HTML’e dönüştürülür ve CDN üzerinden sunulur. Site, ortak UI paketini ve uygun olduğunda etkileşimli sprite örneklerini kullanır. İndirme bağlantısı işletim sistemi ve mimariye göre doğrulanmış sürüm dosyasına gider. Barındırma sağlayıcısı ve alan adı yayın aşamasında seçilir. [TanStack Start statik ön üretim](https://tanstack.com/start/latest/docs/framework/react/guide/static-prerendering)

## Kod kalitesi, test ve yayın

| Alan | Araçlar ve kabul ölçütü |
| --- | --- |
| TypeScript kalitesi | **Ultracite + Oxlint + Oxfmt**, React ve TanStack kuralları, TypeScript strict ve `tsc --noEmit`. **Knip** kullanılmayan paket ve export’ları denetler; preload ve işçi gibi dinamik girişler tanıtılır. |
| Rust kalitesi | **rustfmt + Clippy + cargo test**. İlk CI kurulumundan itibaren **cargo-deny** ile Cargo bağımlılıklarının lisansları, kaynakları ve güvenlik duyuruları denetlenir. |
| Ajanlarla geliştirme | Kök `AGENTS.md` modül sahipliğini ve kabul senaryolarını açıklar. Ortak `bun run verify` komutu biçimlendirme, lint, tip kontrolü ve hızlı testleri birleştirir. |
| Birim ve sözleşme testleri | **Vitest + React Testing Library** arayüzü sınar. Rust testleri beklenen RGBA değerleri, saydamlık, revizyon ve kurtarmayı doğrular. TypeScript ile Rust arasındaki sözleşme aynı örnek girdiler, sonuçlar ve hatalarla test edilir. |
| Rapor aracı | Ürün iskeleti kurulana kadar bağımlılıksız `scripts/check-report.ts` ve `bun:test` ile rapor sözleşmesi doğrulanır. Vitest ürün ve sözleşme test motorudur; iskelet kurulduğunda rapor testleri de ortak doğrulamaya dahil edilir. [Rapor sözleşmesi](specs/IMPLEMENTATION-REPORT.md) |
| Uçtan uca test | **Playwright** paketlenmiş Electron’da proje açmadan PNG teslimine kadar yolu, sitede statik içerik ve etkileşimi sınar. Kısmi başarı, limit, iptal ve kapanış sahte sağlayıcıyla tekrarlanabilir olur. Teknik spike tamamlandı; gerçek App-server erişimi izinli oturumda 21.03 paketlenmiş ürün kabulünde yeniden doğrulanır. |
| CI ve dağıtım | **GitHub Actions + electron-builder**. Site ayrı derlenir. Her desteklenen OS/CPU için Rust bağlayıcısı hedefe uygun paketlenir. macOS’ta Developer ID imzası ve notarizasyonlu DMG, Windows tesliminde imzalı NSIS kurucusu hedeflenir. Kurulu üründe native eklenti yükleme ve ilk açılış sınanır. |

### CI iş akışları

GitHub Actions iş akışları ve ana CI job’ları aşağıdaki sorumluluklarla planlanır. İlk aşamada zorunlu doğrulama, migration, iş kurtarma ve piksel testleri ilgili kodla birlikte devreye girer. React Doctor/Fallow raporları ilk anlamlı UI ve modül kodu oluştuğunda, Size Limit ve Lighthouse raporları ilk ölçüm tabanı oluştuğunda etkinleştirilir. Bunlar teknoloji ve kabul kararlarıdır; iş akışı dosyaları geliştirme başladığında oluşturulur. PR kontrolleri sahte sağlayıcı ve geçici proje klasörleriyle çalışır. Gerçek Codex hesabı, kullanıcı dosyaları veya üretim kotası CI girdisi olarak kullanılmaz.

| İş akışı | Ne zaman | Görevi |
| --- | --- | --- |
| `ci.yml` | Her PR ve ana dal; zorunlu | Temiz `bun install --frozen-lockfile`, Ultracite (Oxlint/Oxfmt), TypeScript, Knip, rustfmt, Clippy, birim ve sözleşme testleri. Linux üzerinde web build ve Playwright, macOS üzerinde masaüstü build ve Electron testi. Linux’ta Rust ve Vitest test grupları ilgili coverage adımlarında bir kez çalıştırılır. macOS ve Windows’ta platforma özgü testler ayrıca yürütülür. Windows mimari taşınabilirlik işi ayrı raporlanır; destek kapsamı açıldığında zorunlu olur. |
| `react-doctor.yml` | PR; önce rapor | **React Doctor** ile renderer ve landing bileşenlerinde gereksiz render, hook ve performans desenleri. Yeni bulgular incelenir. Puan, tek başına PR kabul ölçütü yapılmaz. Rapor çevrimdışı çalıştırılır; paylaşım ve telemetri kapatılır. Ultracite biçim ve lint denetiminin sahibi olarak kalır. |
| `ci.yml / coverage` | PR ve ana dal; test başarısı zorunlu, kapsam yüzdesi rapor | **Vitest + @vitest/coverage-v8** ile TS kapsamı, **cargo-llvm-cov** ile Rust çekirdeği kapsamı. LCOV/JSON raporları ayrı artefaktlar. İlk gerçek test tabanından sonra kapsam gerilemesini ve kritik ürün davranışlarını denetleyen eşikler belirlenir. Üretilen shadcn bileşenleri ve bağlayıcı kodu gerekçeli kapsam dışı bırakılabilir. |
| `ci.yml / dependency-audit`, `dependency-audit.yml` | Lockfile değişen PR’da zorunlu; ayrı workflow haftalık ve yayın öncesi | **bun audit --audit-level=high** ve **cargo deny check** ile JS/Rust bağımlılık duyuruları, Cargo lisans/kaynak kuralları. Yeni yüksek/kritik bulgular incelenmeden birleşmez; geçici istisna gerekçesi ve son kullanma tarihiyle izlenir. bun audit yalnız bun.lock ile çalışır; node_modules gerekmez. JSON raporu filtrelenmediğinden kabul kararı exit code ve belgelenmiş istisnalara dayanır. Dependabot bun.lock dosyasını destekler. GitHub Dependency Graph destek tablosunda bun.lock yer almadığından Dependency Review yapılandırması başlangıçta hazırlanır; eksiksiz Bun grafiği teslimi ve repo erişimi doğrulanana kadar zorunlu kontrol olarak etkinleştirilmez. |
| `fallow.yml` | PR; önce rapor | **Fallow** ile JS/TS tekrarları, döngüsel importlar, karmaşıklık ve modül sınırları. Knip kullanılmayan dosya/export/bağımlılık denetiminin sahibi; Fallow’un aynı sonuçları ikinci zorunlu kontrol olarak uygulanmaz. Ürün kodu ve üretilen dosyalar ayrı değerlendirilir. Rust için Clippy ve Rust testleri geçerlidir. |
| `ci.yml / migrations` | SQLite/JSON şeması veya kayıt kodu değişince; zorunlu | **rusqlite_migration** ile sıralı şema geçişleri. Gerçek bundled SQLite ve geçici proje klasörüyle boş veritabanı oluşturma, desteklenen eski şemadan yükseltme, başarısız yükseltmenin geri alınması, kayıtların tekrar açılması ve kataloğun yeniden kurulması. Kalıcı iş günlüğü ve silinebilir katalog ayrı sınanır. Proje manifesti ve varlık JSON’u için eski örneklerle sürüm geçişi doğrulanır. |
| `ci.yml / workflow-lint` | Workflow değişikliklerinde; zorunlu | **actionlint** ile GitHub Actions sözdizimi/ifade denetimi, **zizmor** ile workflow yapılandırmasının güvenlik denetimi. Workflow’lar en az gerekli izinle çalışır. Üçüncü taraf action’lar gözden geçirilmiş değişmez commit SHA’ya sabitlenir. İmzalama ve yayın sırları yalnız korumalı yayın işi tarafından kullanılabilir. |
| `codeql.yml` | PR ve haftalık, repo erişimi varsa | **CodeQL Action v4** ile JavaScript/TypeScript ve Rust statik güvenlik analizi. GitHub’ın ilgili repo için code scanning erişimi ve desteklenen dilleri yapılandırmada doğrulanır. Erişim yoksa bun audit, cargo-deny, Clippy ve diğer yerel kontroller yine çalışır. |
| `ci.yml / pixel-regression` | Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değişince; zorunlu | Küçük sürümlü orijinal PNG fixture’ları, Rust testleri ve **proptest** ile tam sayı ölçekleme, eşik geri alma, renk/saydamlık koruma. PNG tekrar decode edilip RGBA karşılaştırılır. macOS ve taşınabilirlik matrisi hedeflerinde aynı beklenen sonuç aranır. |
| `ci.yml / job-recovery` | İş motoru, SQLite, sağlayıcı adaptörü veya native köprü değişince; zorunlu | Sahte sağlayıcıyla kısmi başarı, iptal, kota limiti, tekrarlanan istek kimliği, işçi kapanışı ve yeniden açma. Başarılı dosya ve metadata korunmalı; belirsiz iş otomatik yeniden gönderilmemeli. |
| `ci.yml / package-smoke` | Native bağımlılık, Electron, paketleme veya süreç köprüsü değişince; yayın öncesi zorunlu | Her yayımlanacak OS/CPU için doğru native ikili, ASAR dışı yerleşim, işçi açılışı, oRPC MessagePort ve örnek PNG işleme. Playwright uyumlu test paketiyle uçtan uca senaryo. İmzalı son paketin kurulumu ve açılışı ayrıca doğrulanır. Windows için kapsam açılana dek taşınabilirlik testi. |
| `performance.yml` | İlgili PR ve düzenli ölçüm; önce rapor | Vite üretim çıktısının ham ve gzip JS/CSS boyutları, masaüstü paket boyutu ve Rust işlem süresi raporlanır. **Size Limit** ile seçili bundle bütçesi, isteğe bağlı Lighthouse CI ile statik site ölçülür. Karşılaştırılabilir baz çizgisi oluşturulduğunda gerileme eşiği belirlenir. CI sanal ekran FPS’i fiziksel ekran sonucu olarak kullanılmaz. |
| `ci.yml / accessibility` | UI/site değişince; zorunlu | Playwright + **@axe-core/playwright** ile klavye, odak ve erişilebilirlik kontrolleri. Canvas komutları ve hata/ilerleme bildirimleri için ayrıca kullanıcı senaryosu test edilir. |
| `release.yml` | Onaylanmış sürüm | Kilitli bağımlılıklardan platform paketi, imza ve macOS notarizasyonu, son paket duman testi, SHA-256 indirme manifesti ve lisans kayıtları. Yayımlanacak artefakt başarıyla doğrulandıktan sonra site indirme bağlantısı güncellenir. |
| `web-release.yml` | Site değişikliği veya doğrulanmış masaüstü sürümü | Statik üretim, SEO ve bağlantı kontrolü sonrası CDN’ye bağımsız web dağıtımı. |
| `ci.yml / media-integration` | MVP 2 medya özelliği eklendiğinde, ilgili değişikliklerde zorunlu | Sabit FFmpeg/ffprobe derlemesiyle GIF/WebP/video süreleri, kare sayısı ve formatın desteklediği saydamlık kontrol edilir. |
| `postgres-integration.yml` | Bulut eşitleme ürün kapsamına girerse | Gerçek PostgreSQL ve özel S3 uyumlu depo entegrasyonu, şema geçişi, revizyon ve yeniden deneme testleri. Drizzle, Squawk ve PostgreSQL migration denetimi bulut backend’i ve SQL aracı seçildiğinde değerlendirilir. |

**Görseldeki CI örneğinin uyarlanması.** Vitest ve cargo-llvm-cov kod kapsamını ölçer (bun test --coverage yalnız Bun test runner’ını ölçtüğü için Vitest kapsamının yerine geçmez); Bun Audit ve cargo-deny bağımlılık duyurularını denetler. Drizzle/Squawk ve PostgreSQL entegrasyonu yerine yerel sürümde SQLite ve proje JSON geçişleri sınanır. React Doctor, Fallow, Workflow Lint ve CodeQL yaklaşımı korunur. İlgili katmanı değiştirmeyen PR’larda pahalı testleri atlamak mümkündür; ortak sözleşmelerin veya Rust çekirdeğinin değişmesi tüketicilerinin testlerini de tetikler. Her PR için tek bir koşulsuz nihai ci-pass sonucu raporlanır; ilgili job’ların başarısını ve kapsam nedeniyle atlanmasını denetler. Piksel, kurtarma ve migration testleri Rust test paketinin parçasıdır. Linux’ta cargo-llvm-cov ve Vitest coverage ilgili testleri ölçerek tek seferde çalıştırır; macOS’ta düz cargo test ve gerçek Electron paket testi, Windows’ta taşınabilirlik testi yapılır. Ayrı raporlar aynı test/build artefaktlarını kullanabilir. Bun indirme önbelleği, Cargo ve Electron önbellekleri platform, mimari, araç sürümü ve uygun lockfile girdilerine göre anahtarlanır. PR doğrulaması ve yayın işleri ayrıdır.

Kaynaklar: [React Doctor CI](https://www.react.doctor/docs/ci-and-prs/github-actions-setup) · [Fallow](https://github.com/fallow-rs/fallow) · [Vitest coverage](https://vitest.dev/guide/coverage.html) · [cargo-llvm-cov](https://github.com/taiki-e/cargo-llvm-cov) · [bun audit](https://bun.com/docs/pm/cli/audit) · [actionlint](https://github.com/rhysd/actionlint) · [zizmor](https://docs.zizmor.sh/) · [CodeQL dilleri](https://docs.github.com/en/code-security/concepts/code-scanning/codeql/codeql-code-scanning) · [Dependency Review erişimi](https://docs.github.com/en/code-security/concepts/supply-chain-security/dependency-review) · [Size Limit](https://github.com/ai/size-limit) · [Playwright erişilebilirlik](https://playwright.dev/docs/accessibility-testing)

#### CI araştırmasının son kararları

Benzer projelerin gerçek workflow dosyaları incelendi. OhMyGame aynı CI’da Bun frozen install, lint, typecheck, platform matrisi ve masaüstü çalışma zamanı testlerini yürütüyor; macOS ve Windows paketlerini ayrı yayın işiyle üretiyor. Piskel tarayıcı testlerini ve sabit Playwright imajıyla görsel regresyonu çalıştırıyor. T3 Code masaüstü build’den sonra preload bundle çıktısını ayrıca doğruluyor. Klad Rust format kontrolünü, Graphite ise cargo-deny kontrolünü workflow’a alıyor. GameArtCraft’ın ana CI + ayrı yayın + hedefli kalite raporları ayrımı bu örneklerle uyumlu. [OhMyGame CI](https://github.com/WhiteTowerAI/ohmygame/blob/d6eac6785658/.github/workflows/ci.yml) · [OhMyGame yayın](https://github.com/WhiteTowerAI/ohmygame/blob/d6eac6785658/.github/workflows/release-desktop.yml) · [Piskel CI](https://github.com/piskelapp/piskel/blob/13ada0e22d71/.github/workflows/ci.yml) · [T3 Code CI](https://github.com/pingdotgg/t3code/blob/ec97f79c128d/.github/workflows/ci.yml) · [Klad check](https://github.com/klad-app/klad/blob/240f627ca11f/.github/workflows/check.yml) · [Graphite cargo-deny](https://github.com/GraphiteEditor/Graphite/blob/4f0d8c7f4c7f/.github/workflows/cargo-deny.yml)

- **Zorunlu PR sonucu:** Ana CI her PR’da tetiklenir. Dosya kapsamı filtreleri iş seviyesinde uygulanır. GitHub’da workflow tamamen atlanırsa zorunlu check Pending kalabilir. Son `ci-pass` işi `always()` ve ilgili `needs` sonuçlarını kullanarak gerekli testlerin başarılı olduğunu veya kapsam nedeniyle gerçekten atlandığını doğrular. Hatalı veya iptal edilmiş gerekli iş kabul edilmez. Zorunlu PR audit ve workflow lint job’ları aynı ci.yml içindedir; `needs` ile nihai işe bağlanır. Ayrı haftalık audit ve koşullu CodeQL iş akışları kendi sonuçlarını bildirir. Branch protection yalnız ci-pass sonucunu gerektirir. Merge queue açılırsa `merge_group` tetikleyicisi eklenir. [GitHub required checks](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks)
- **Platform matrisi:** Linux web ve Rust çekirdek testleri, macOS arm64 Electron build ve paket testi, Windows x64 taşınabilirlik testi. macOS Intel sürümü yayımlanacaksa `macos-15-intel` veya o tarihte desteklenen gerçek Intel runner’da ayrı native derleme ve açılış testi zorunludur. Runner etiketi ile hedef mimari açıkça eşleştirilir. CI sanal makinesi üzerinde GPU, DPI ve yüksek yenileme hızı kabulü fiziksel cihaz ölçümünün yerini tutmaz. [GitHub-hosted runner mimarileri](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)
- **Coverage ve görsel doğruluk:** Linux’ta cargo-llvm-cov yalnız kabuktan bağımsız çekirdeği ölçer. Kapsam oranı başlangıçta rapordur, test başarısızlığı zorunlu CI’ı düşürür. cargo-llvm-cov varsayılan olarak doctest çalıştırmadığından macOS düz Cargo testleri doctest’leri de kapsar. macOS’ta addon ve proje davranışı ayrıca test edilir. Vitest ile renderer/site kapsamı ayrı raporlanır. Ürünün piksel doğruluk testleri PNG’yi tekrar decode ederek RGBA değerlerini karşılaştırır. Görsel UI snapshot testleri gerekirse sabit Playwright/Chromium ve platform baz çizgisiyle çalıştırılır; referans görüntüler gözden geçirilmeden güncellenmez. [cargo-llvm-cov](https://github.com/taiki-e/cargo-llvm-cov) · [Playwright snapshot karşılaştırması](https://playwright.dev/docs/test-snapshots)
- **Paket ve sürüm:** Test paketi ile müşteriye verilecek imzalı paket ayrılır. Native addon, üretim preload bundle ve yayınlanan binary’nin açılışı kontrol edilir. PR build’leri unsigned test artefaktı üretir. Açık Cargo derlemesiyle üretilen .node, electron-builder’ın varsayılan native yeniden derleme adımından bağımsız olarak hedefe göre paketlenir. Başka native bağımlılıkların gereksinimi incelenerek npmRebuild ayarı seçilir. İmzalama ve yayın yalnız korumalı yayın işiyle, doğrulanmış kaynak commit ve lockfile üzerinden çalışır. GITHUB_TOKEN ile oluşturulan release olayının web workflow’unu otomatik tetikleyeceği varsayılmaz; başarılı yayından sonra web dağıtımı açık reusable workflow çağrısıyla tetiklenir. [electron-builder v26 yapılandırması](https://www.electron.build/v26/docs/configuration/) · [GITHUB_TOKEN tetikleme davranışı](https://docs.github.com/en/actions/concepts/security/github_token)
- **Bağımlılık güncellemeleri:** Dependabot Bun ve Cargo ekosistemleri için sürüm güncelleme PR’ları açabilir. Birbirine bağlı sürümler (oRPC ailesi, React/DOM, Vitest ve eklentileri, Start/Router) birlikte güncellenir. Güncelleme normal CI’dan geçer; `bun audit` lockfile değişiklikleri dışında haftalık çalıştırılarak mevcut duyuruları da denetler. [Dependabot desteklenen ekosistemler](https://docs.github.com/en/code-security/reference/supply-chain-security/supported-ecosystems-and-repositories) · [Dependency Graph destek tablosu](https://docs.github.com/en/code-security/reference/supply-chain-security/dependency-graph-supported-package-ecosystems)

### Doğrulama kapsamı

- **Her değişiklikte:** Temiz checkout üzerinde Node/Bun ve Rust araç zinciri sürümleri sabitlenir. CI, önceden commit edilmiş bun.lock dosyasının varlığını doğrular; `bun install --frozen-lockfile` ve kilitli Cargo derlemesi kullanır. Planlanan `verify` komutu dosya değiştirmeden biçim, lint, tip ve hızlı test sonuçlarını bildirir. TypeScript tarafında Ultracite denetimi ve tip kontrolü, Rust tarafında `cargo fmt --all --check`, `cargo clippy --workspace --all-targets --locked -- -D warnings` ve `cargo test --workspace --locked` hedeflenir. Native bağlayıcının yüklenmesi ayrıca gerçek Electron sürecinde sınanır. Bağımlılık güncellemelerinde Bun ve Cargo güvenlik bildirimleri ile yeni lisanslar gözden geçirilir.
- **Sözleşme ve iş kurtarma:** Aynı istek kimliğiyle iki `jobs.start` çağrısı tek iş oluşturmalı. Sağlayıcıya gönderimden önce ve sonra, PNG yazıldıktan sonra ve iş günlüğü tamamlanmadan önce işçi zorla kapatılarak yeniden açılış sınanır. Geçici çıktı aynı dosya sisteminde yazılır, okunup doğrulanır, ardından son konumuna alınır. SQLite işlemi yalnız veritabanını kapsar; açılışta iş/adaya ait dosya kimliği ve içerik kontrol edilerek günlük uzlaştırılır. Sonucu belirsiz gönderim yeni kota harcamamalı. Aynı proje üzerinde iki bağımsız yürütücü başlatılarak ikinci yazanın engellendiği, ilk işin kayıt ve çıktılarını değiştirmediği ve aynı aday için ikinci sağlayıcı isteği göndermediği de doğrulanır; ilk sahip kapandıktan sonra güvenli sahiplik devri sınanır. Eski şemalı proje örneklerinde geçiş, yeniden açma ve indeksin sıfırdan oluşturulması da sınanır. [SQLite atomik kayıt](https://sqlite.org/atomiccommit.html)
- **Piksel ve arayüz:** Beklenen değerler dışa aktarılan PNG yeniden açılarak RGBA düzeyinde karşılaştırılır. React Strict Mode’da tuvalin yeniden bağlanması tek çizim döngüsü bırakmalı ve aynı işaretçi hareketini yalnız bir kez işlemeli. Klasör açma, aday seçimi ve iptal işlemleri yalnız klavyeyle tamamlanabilmeli. Statik sitede JavaScript kapalıyken ürün içeriği ve yayımlanmış indirme bağlantıları okunabilmeli.
- **Süreç yaşam döngüsü:** Finder/Dock üzerinden açılan uygulamada Codex konumunun bulunması, kurulu fakat bulunamayan CLI için seçilebilir dosya yolu, iptal sırasında kapanış ve işçi çökerken sağlayıcı alt sürecinin durumu gerçek sistemde denenir. 03.02 için stdio EOF’a uyan sahte sağlayıcı, gerçek paketlenmiş Electron işçisi ile iptal, worker çöküşü ve uygulama kapanışında sınanır. Çöküş sonrası Rust Drop çalışmaz; OS stdin’i kapatır. EOF’a uymayan veya ayrılmış sağlayıcı alt süreçleri ile gerçek login/turn ve iş sahipliği kurtarma garantileri bu testten çıkarılamaz. Eski süreç sonuç üretirken ikinci bir işçi aynı adayı devralmamalı.
- **Native paket:** Her hedefte Rust eklentisi dosya sisteminden yüklenebilir konumda paketlenir. İmzalı macOS uygulamasında işçinin gerçek eklentiyi yükleyip örnek PNG yazdığı doğrulanır. Piksel aktarımı için Rust belleğini doğrudan bir Node Buffer olarak dışa verme varsayımına dayanılmaz. [Electron utilityProcess](https://www.electronjs.org/docs/latest/api/utility-process) · [Electron V8 bellek kısıtları](https://www.electronjs.org/blog/v8-memory-cage)
- **Dağıtım testi:** Playwright’ın Electron desteği deneyseldir. Sistem dosya seçicisini testte taklit etmek uygulama akışını sınar. Gerçek kurucuda kurulum, sistem diyaloğu ve ilk açılış ayrıca denenir. Dağıtımda Node denetleyici bayrağı kapalıysa Playwright testi uyumlu test paketiyle, son açılış testi ise müşteriye gidecek imzalı paketle yapılır. [Playwright Electron sınırları](https://playwright.dev/docs/api/class-electron)

Kabul örnekleri arasında 32×32 → 64×64 büyütmede her pikselin aynı RGBA değerinde 2×2 blok oluşturması, eşik geri alındığında ince detayın geri gelmesi ve çökme sonrası biten adayların korunması vardır. Electron tercihi macOS ve Windows’ta Chromium sürümünü denetleyebilmemize dayanır. Gerçek editör yükünde macOS cihazlarında ekran ölçekleme, 120/144 Hz, kare aralığı ve uzun oturum belleği ayrıca ölçülür. Windows ürün kapsamına girerse bu ölçümler fiziksel Windows cihazlarında, kesirli DPI dahil tekrarlanır.

## Sonraki aşamalar

| Özellik etkinleştiğinde | Seçilen teknik yön |
| --- | --- |
| Second Brain | Tasarım dokümanlarının kaydı ve sürümleri `design_documents`, tekrar kullanılabilir referans setleri `references`, proje kuralları ve iş bağlamı `project_memory`, üretim presetleri `generation/presets`, ihtiyaç listesi `asset_tasks` ve ilişkili çalışma panosu `project_canvas` modüllerinin sorumluluğudur. Bu sınırlar Rust ürün mantığını ve ilgili renderer yüzeylerini ayırır; ayrı ekran veya route sayısı UX tasarımında belirlenir. |
| Proje panosu ve görsel reçeteler | **React Flow** düğüm ve bağlantıları gösterir. Bağımlılık, ara onay ve geçerli ara çıktıdan devam etme Rust iş motorunda kalır. |
| Animasyon, timeline, onion skin ve parallax | Kare süreleri ve pivotlar Rust belge modelindedir. Ölçüm Canvas 2D’nin hedef kare süresini karşılamadığını gösterirse viewport **PixiJS + WebGL2** kullanır. |
| Video ve oyun motoru teslimi | **FFmpeg / ffprobe** medya dönüşümü ve süre kontrolü için yönetilen alt süreçlerdir. Rust dışa aktarıcılarının atlas, SpriteFrames, TileSet, tema ve font çıktıları MVP 2 kabulünde örnek Godot 4 projesinde elle içe aktarılıp doğrulanır. Godot’a özel bir CI işi planlanmaz. PSD/Aseprite yazıcısı katmanları ve kare sürelerini koruduğu kanıtlandığında seçilir. |
| CLI, REST, SDK ve MCP | CLI doğrudan Rust çekirdeğini çağırır. Dışarı açılan komutlara sürümlü HTTP/OpenAPI sözleşmesi ve SDK eklenir. MCP adaptörü aynı ürün işlemlerini çağırır. |
| Bulut eşitleme ürün kapsamına girerse | **Kimlik doğrulamalı HTTPS API + PostgreSQL + özel S3 uyumlu nesne deposu**. PostgreSQL üyelik ve revizyonları, nesne deposu görsel içeriklerini tutar. Yerel düzenleme çevrimdışı çalışır. MVP yereldir. GameArtCraft hesabı gerekmez. AI üretimi kullanıcının ChatGPT hesabıyla çalışır. |

Aşama sırası ve çıktıların kabul koşulları [MVP 2 belgesinde](prd/2-mvp-2.md), güncel ürün sınırları [kapsam dışı kararlarında](prd/out-of-scope.md) tanımlıdır.

## Sürüm tabanı ve uyumluluk

**Sürüm incelemesi: 1 Aralık 2026.** Aşağıdaki tam sürümler başlangıç için seçilmiştir. Node.js ve Bun derleme ortamında, Electron ise kullanıcıya dağıtılan çalışma zamanında kullanılır. Doğrudan bağımlılıkları tam sürümle sabitle, çözülen dolaylı bağımlılıkları iki kilit dosyasında kaydet. Alpha, beta ve RC paketleri bu tabana dahil etme. Sürüm yükseltmelerini aileler halinde doğrula; desteklenen Electron serisinin güvenlik yamalarını geciktirme.

### Çalışma zamanı, derleme ve TypeScript

| Araç veya paket | Seçilen sürüm | Uyumluluk gerekçesi |
| --- | --- | --- |
| Node.js | **24.23.0 Maintenance LTS** | Vite, TanStack Start, Ultracite, Vitest ve napi-rs CLI gereksinimlerini karşılar. Electron 45’in gömülü Node 24 serisiyle hizalıdır. Node 26 Active LTS serisine geçiş Electron ana sürüm yükseltmesiyle değerlendirilir. |
| Bun | **1.4.5** | Workspace ve lockfile işlemlerinde tek paket yöneticisi. 1.4.5 güvenlik güncellemesi içerir. Node 24 ile Node tabanlı CLI’lar çalıştırılır. |
| Rust / Cargo / rustfmt / Clippy | **1.100.1**, edition **2024** | Seçilen crate'lerin bildirilen asgari Rust sürümlerinin üzerinde. Araç zinciri `rust-toolchain.toml` ile birlikte sabitlenir. |
| Electron | **45.5.0** | Kararlı sürüm. Gömülü Node **24.22.3**, Chromium **156.0.8078.109**. Electron 46 alpha ayrı geliştirme kanalıdır. |
| TypeScript | **6.0.3** | napi-rs CLI 3.11.1, TypeScript ^6.0.3 sürümünü normal bağımlılık olarak kullanır. TS 7.0.2’nin kararlı JavaScript derleyici API’si bulunmadığından 6.0.3 ortak derleyici ve araç uyumluluğu için seçilir. Renderer/site ve Node tarafının modül çözümlemeleri kendi çalışma ortamına göre düzenlenir. TS 6’da types varsayılanı boş olduğundan main, preload, işçi ve test yapılandırmalarında gerekli global tipler açıkça seçilir. rootDir açıkça belirlenir; baseUrl ve node10 gibi eski seçeneklerden kaçınılır. |
| @types/node | **24.19.4** | Electron'un gömülü Node ve geliştirme Node'unun aynı ana serisinde. Kullanılacak Node API'leri Electron'un gerçek gömülü sürümünde de bulunmalı. |
| Vite | **8.3.5** | TanStack Start >=8, React eklentisi ^8 ve Tailwind eklentisi 8'i kabul eder. Önceki macOS prototipinde kullanılan 8.3.5 korunur; yeni 8.4.0 ayrı yükseltme olarak sınanabilir. |
| @vitejs/plugin-react | **6.3.0** | Vite ^8 ile uyumlu. İsteğe bağlı React Compiler/transform bağımlılıkları yalnız kullanılacaksa eklenir. |
| electron-builder | **26.18.1** | v26 kararlı yaması, registry'de ayrı v26 etiketiyle yayımlanmış. Registry latest etiketi 26.18.0 gösterdiği için 26.18.1 tam sürüm olarak sabitlenir. v27 alpha kullanılmaz. |

Kaynaklar: [Bun 1.4.5](https://bun.com/blog/bun-v1.4.5) · [Node yayın listesi](https://nodejs.org/dist/index.json) · [Node destek takvimi](https://github.com/nodejs/Release/blob/main/schedule.json) · [TypeScript 6.0 duyurusu](https://devblogs.microsoft.com/typescript/announcing-typescript-6-0/) · [Rust 1.100.1](https://blog.rust-lang.org/2026/11/27/Rust-1.100.1/) · [Electron 45.5.0](https://releases.electronjs.org/release/v45.5.0) · [Vite 8.3.5 manifesti](https://registry.npmjs.org/vite/8.3.5) · [React Vite eklentisi](https://registry.npmjs.org/@vitejs%2fplugin-react/6.3.0) · [napi-rs CLI manifesti](https://registry.npmjs.org/@napi-rs%2fcli/3.11.1) · [electron-builder 26.18.1](https://registry.npmjs.org/electron-builder/26.18.1)

### React, tasarım sistemi ve TanStack ailesi

| Paket | Seçilen sürüm | Uyumluluk gerekçesi |
| --- | --- | --- |
| react / react-dom | **19.3.1 / 19.3.1** | Tek React örneği ve aynı runtime sürümü. React DOM, React ^19.3.1 ister. Callback ref temizliği React 19 ile kullanılabilir. |
| @types/react / @types/react-dom | **19.3.3 / 19.3.0** | React 19 tipleri. React DOM tip paketi @types/react ^19.3.0 ister. |
| @base-ui/react | **1.9.0** | React 17–19 ve React DOM 17–19 peer aralığında. |
| shadcn | **4.23.1** | Bileşen eklemek için CLI sürümü. Base UI tabanlı registry seçilir. Üretilen bileşen kodu depoda tutulur; shadcn ayrı bir runtime bileşen kütüphanesi olarak yüklenmez. |
| tailwindcss / @tailwindcss/vite | **4.3.5 / 4.3.5** | CSS motoru ve Vite eklentisi aynı sürüm. |
| class-variance-authority / clsx / tailwind-merge | **0.7.1 / 2.1.1 / 3.7.2** | Base UI tabanlı shadcn bileşenlerinin ortak sınıf yardımcıları. |
| @tanstack/react-start | **1.170.0** | Vite >=8, Node >=22.12 ve React 19 ile uyumlu. |
| @tanstack/react-router | **1.170.46** | Start 1.170.0 bu Router sürümüne doğrudan bağımlı. Router'ı Start ile aynı sayıdan sabitlemek yerine manifestin istediği sürüm kullanılır. |
| @tanstack/react-store / @tanstack/store | **0.11.4 / 0.11.3** | React adaptörü core 0.11.3'e doğrudan bağımlı. Store 1.0.0-alpha.1 kullanılmaz. Resmi ürün sayfası Store'u alpha olarak tanımladığı için API değişikliği riski sürüm sabitlemesiyle yönetilir. |
| @tanstack/react-form | **1.33.6** | React 19 ve React Store ^0.11.0 ile uyumlu. Form core 1.33.6, Store ^0.11.0 ister. Form 2.0 alpha ayrı tutulur. |
| @tanstack/react-table | **9.3.1** | Yayımlanmış kararlı v9, React >=18 ve React Store ^0.11.2 ister. Yeni proje v9 API’siyle geliştirilir: ESM, `useTable` ve açık `features` tanımı. Eski v8 shadcn data-table örnekleri uyarlanır; geçici ve deprecated `useLegacyTable` yolu kullanılmaz. |
| @tanstack/react-virtual | **3.14.31** | React ve React DOM 19'u kabul eder. Core sürümünü paket kendi belirler (3.19.16). |
| zod | **4.6.7** | TanStack Form'un Standard Schema desteği ile oRPC'nin Zod aralığını karşılar. |

React, React DOM ve Store için UI, editör ve landing workspace’lerinde aynı sürümler kullanılır. Self-contained masaüstü workspace’i fiziksel paket kopyaları içerebilir; her uygulamanın kendi renderer’ında tek React/Store örneği çözülmesi doğrulanır. Paylaşılan UI paketindeki React peer bağımlılığı aynı runtime ile çözülür. TanStack paketleri kendi sürüm takvimine sahiptir. Yalnız ilgili manifestin eşleştirdiği bağımlılıklar birlikte yükseltilir.

Kaynaklar: [Base UI manifesti](https://registry.npmjs.org/@base-ui%2freact/1.9.0) · [Start manifesti](https://registry.npmjs.org/@tanstack%2freact-start/1.170.0) · [Router manifesti](https://registry.npmjs.org/@tanstack%2freact-router/1.170.46) · [React Store manifesti](https://registry.npmjs.org/@tanstack%2freact-store/0.11.4) · [Form manifesti](https://registry.npmjs.org/@tanstack%2freact-form/1.33.6) · [Table manifesti](https://registry.npmjs.org/@tanstack%2freact-table/9.3.1) · [Table v9 geçiş rehberi](https://tanstack.com/table/latest/docs/framework/react/guide/migrating) · [TanStack Form doğrulama](https://tanstack.com/form/latest/docs/framework/react/guides/validation)

### oRPC ve native sınır

| Paket | Seçilen sürüm | Uyumluluk gerekçesi |
| --- | --- | --- |
| @orpc/client / @orpc/server / @orpc/contract | **1.17.3** (üçü de) | npm latest etiketi v1.17.3. **2.0.0-beta.53** kararlı yayın değildir. v1 ailesinin paketleri birbirine tam sürümle bağımlıdır. Uygulama geliştirilirken v1 dokümanları kullanılır. |
| @orpc/openapi / @orpc/zod | **1.17.3** (ikisi de) | Başlangıçta kurulur; dış HTTP/OpenAPI yüzeyi açıldığında kullanılır. @orpc/zod, Zod >=3.25.0 ile aynı sürüm server ve contract ister. |
| @napi-rs/cli | **3.11.1** | Node 24 ve TypeScript ^6.0.3 gereksinimiyle hizalı. |
| napi / napi-derive / napi-build | **3.16.3 / 3.7.2 / 2.7.0** | Üç crate de Rust 1.88 veya üzerini ister. Sürüm numaralarının eşit olması gerekmez. |

oRPC 1.17.3 doğrulama hatalarında istemciye dönen issues öğelerinin path ve message alanları kullanılır. Ham girdi veya Zod’a özgü code alanı istemci sözleşmesi sayılmaz. Sunucu hata ayrıntıları izin verilen tanılama verileriyle sınırlı tutulur. 1.17.3’te hata kodlama sorunları istisna olarak fırlatılabileceğinden hata eşleme ve bağlantı davranışı sözleşme testine girer.

Desktop self-contained Bun kurulumu, aynı sürümdeki `@types/react` ve `@types/react-dom` bildirimlerinin kök ve desktop altında ayrı fiziksel kopyalarını oluşturabilir. Paylaşılan UI bileşenlerinin React ref/JSX tiplerini tek kimlikle denetlemek için desktop ve renderer TypeScript `paths` eşlemeleri kök bildirimlere yönelir; runtime Vite React dedupe ve paketleme yerleşimi değişmez.

Electron 45'in sandbox preload değişikliklerine uygun olarak preload port aktarımında Web API'leri kullanılır. Node API'leri ve native addon utilityProcess tarafında kalır. oRPC 1.17.3 MessagePort girişleri ESM yayımlanır; renderer ve oRPC işleyicisi ESM uyumlu derlenir. Sandbox preload ise Electron gereği tek CommonJS uyumlu giriş olarak paketlenir; ürün komutları için yalnız portu iletir. 03.01’in native Codex seçicisi Masaüstü, backend ve süreçler arası iletişim bölümündeki dar sistem işlemi istisnasıdır. CI’da kaldırılmış Node shim’lerine veya Buffer/setImmediate gibi globallere bağımlı olmadığı doğrulanır. Native .node ikilisi electron-builder asarUnpack veya eşdeğer asar dışı kaynak yerleşimi ile paketlenir; kurulu üründe gerçek işçi yükleme testi yapılır. Gerekli en düşük Node-API özelliği seçilir (ilk denemede `napi4`); gerekli native çağrı daha yeni düzey isterse çalışma zamanının desteklediği özellik ayrıca doğrulanır. Rust tarafından ayrılmış dış tamponun Electron'a kopyasız verilebildiği varsayılmaz. Node-API kararlı ABI sağlar; her OS/CPU için derleme ve imzalı paket içinde yükleme testi yine gerekir. Başlamış Rust işinin iptali işlem kodundaki işbirlikçi iptal kontrolüne dayanır.

Kaynaklar: [oRPC yayınları](https://github.com/middleapi/orpc/releases) · [oRPC server manifesti](https://registry.npmjs.org/@orpc%2fserver/1.17.3) · [oRPC Zod manifesti](https://registry.npmjs.org/@orpc%2fzod/1.17.3) · [Electron adaptörü](https://v1.orpc.dev/docs/adapters/electron) · [Electron 45 değişiklikleri](https://www.electronjs.org/blog/electron-45-0#breaking-changes) · [Electron ESM koşulları](https://www.electronjs.org/docs/latest/tutorial/esm) · [napi-rs uyumluluk](https://napi.rs/docs/more/support-compatibility) · [Electron bellek kısıtları](https://www.electronjs.org/blog/v8-memory-cage)

### Rust bağımlılıkları

| Crate | Seçilen sürüm | Bildirilen asgari Rust ve görev |
| --- | --- | --- |
| rusqlite | **0.43.0** | 1.89; `bundled` ile SQLite uygulamaya dahil edilir. |
| rusqlite_migration | **2.9.0** | 1.89; rusqlite ^0.43.0 ile uyumlu, katalog ve iş günlüğünün sıralı şema geçişleri. |
| image | **0.25.10** | 1.88; yalnız ihtiyaç duyulan görüntü formatları etkinleştirilir. |
| png | **0.18.1** | 1.73; image 0.25.10'un png ^0.18 aralığına uyar. |
| serde / serde_json | **1.0.229 / 1.0.157** | 1.56 / 1.71; JSON belge ve komut verileri. 1.0.157, RUSTSEC-2026-0649 ve RUSTSEC-2026-0650 güvenlik düzeltmelerini içerir. |
| tracing / tracing-subscriber | **0.1.44 / 0.3.23** | 1.65; yerel yapılandırılmış tanılama. |
| tokio / tokio-util | **1.54.1 / 0.7.20** | 1.85; uzun ömürlü Rust iş motorunun asenkron I/O, süreç yönetimi ve iptal işaretleri. |
| rayon | **1.12.0** | 1.80; CPU yoğun görüntü işleri için sınırlı ayrı havuz gerektiğinde. |
| tempfile | **3.27.0** | 1.63; geçici dosya ve kayıt/kurtarma testleri. |
| cargo-deny | **0.22.2** | 1.95; bağımlılık ve lisans denetimi için geliştirme aracı. |

SQLite sürümü bundled libsqlite3-sys ile belirlenir; sistem SQLite'ının sürümüne bağımlı değildir. Çözülen libsqlite3-sys 0.40 serisinde SQLite 3.54.1 bulunur. Çekirdek bağlantısı tek bir yazma sahibi tarafından yönetilir; rusqlite Connection aynı anda farklı thread'lerde paylaşılmaz. PNG 0.18 API'sinde `output_buffer_size()` bir `Option<usize>` döndürür; decode öncesinde boyut ve bellek sınırları doğrulanır.

Kaynaklar: [rusqlite](https://crates.io/crates/rusqlite/0.43.0) · [SQLite bundled kaynakları](https://docs.rs/crate/libsqlite3-sys/0.40.0/source/) · [image](https://docs.rs/crate/image/0.25.10) · [png Reader](https://docs.rs/png/0.18.1/png/struct.Reader.html) · [Tokio](https://crates.io/crates/tokio/1.54.1) · [cargo-deny](https://crates.io/crates/cargo-deny/0.22.2)

### Kod kalitesi ve test araçları

| Paket | Seçilen sürüm | Uyum notu |
| --- | --- | --- |
| ultracite | **8.3.2** | Node ^22.22.2 veya >=24.15; Oxlint ^1.95 ve Oxfmt >=0.71 <1 ister. |
| oxlint | **1.96.0** | Ultracite aralığında; React kuralları ve gerekirse tip bilgili lint. |
| oxlint-tsgolint | **7.0.2009** | Oxlint'in isteğe bağlı >=7.0.2008 peer aralığına uyar; Başlangıçta kurulur ve type-aware lint etkinleştirilir. TS 7 tabanlı lint motoru ile kök TS 6 tip kontrolü birlikte çalıştırılır. |
| oxfmt | **0.81.0** | Ultracite aralığında. 0.x formatter bağımlılığı tam sürümle sabitlenir; çıktı değişiklikleri güncellemede gözden geçirilir. |
| knip | **6.49.0** | Node 24 desteklenir. |
| vitest | **5.1.2** | Vite ^6.4, ^7 veya ^8 ve Node ^24 ile uyumlu. Eklenecek @vitest/coverage-v8 ve @vitest/browser-playwright paketleri tam 5.1.2 sürümüne sabitlenir. |
| @testing-library/react / @testing-library/dom | **16.3.3 / 10.4.2** | React 19 ve DOM ^10 peer aralığında. |
| jsdom | **31.0.1** | React Testing Library için test ortamı; Node 24.15 ve üzeri 24.x sürümünü kabul eder. |
| playwright / @playwright/test | **1.65.1 / 1.65.1** | İki paket aynı sürümde. Electron 45, Playwright'ın v21+ destek aralığında; gerçek Electron paket testi yine gereklidir. |

Kaynaklar: [Ultracite manifesti](https://registry.npmjs.org/ultracite/8.3.2) · [Oxlint manifesti](https://registry.npmjs.org/oxlint/1.96.0) · [Vitest manifesti](https://registry.npmjs.org/vitest/5.1.2) · [Testing Library manifesti](https://registry.npmjs.org/@testing-library%2freact/16.3.3) · [Playwright Electron](https://playwright.dev/docs/api/class-electron)

### Ek CI araçlarının sürüm adayları

1 Aralık 2026 itibarıyla registry ve resmi yayın kayıtlarından aşağıdaki sürümler kontrol edildi. Bu araçlar CI veya test bağımlılıklarıdır. Masaüstü uygulamasının kullanıcı paketine dahil edilmez.

| Araç | Sürüm | Uyumluluk |
| --- | --- | --- |
| react-doctor | **0.9.23** | Node ^20.19 veya >=22.13; Node 24.23 ile uyumlu. |
| fallow | **3.51.0** | Node >=22; JS/TS analiz aracı. |
| @vitest/coverage-v8 | **5.1.2** | Vitest ile tam aynı sürüm. |
| cargo-llvm-cov | **0.9.2** | Asgari Rust 1.87; seçilen Rust toolchain ile llvm-tools-preview bileşeni kullanılacak. |
| proptest | **1.12.0** | Asgari Rust 1.88; test bağımlılığı. |
| actionlint | **1.7.12** | Bağımsız GitHub Actions lint ikilisi. |
| zizmor | **1.33.1** | Bağımsız workflow analiz aracı. |
| size-limit / @size-limit/file | **14.3.0 / 14.3.0** | Node ^24.5 dahil desteklenen aralık; aynı sürüm eklentisi. |
| @axe-core/playwright | **4.14.1** | Node >=22.12 ve playwright-core peer >=1.0.0. |
| @lhci/cli | **0.16.1** | Node >=22.19; yalnız landing page için ölçüm adayı. |
| oven-sh/setup-bun | **2.2.0** | CI’da Bun 1.4.5’i sabit sürüm olarak kurar; action tam commit SHA’sına sabitlenir. |
| CodeQL Action | **4.39.5** | Repo erişimi varsa; Rust ve JavaScript/TypeScript dilleri, Rust için build-mode none; rustup/Cargo ve rust-analyzer ihtiyaçları sağlanır. |
| GitHub Dependency Review Action | **5.0.1** | Repo erişimi ve eksiksiz Bun bağımlılık grafiği doğrulanırsa; incelenen sürümün tam commit SHA’sına sabitlenir. |

Kaynaklar: [React Doctor registry](https://registry.npmjs.org/react-doctor/0.9.23) · [Fallow registry](https://registry.npmjs.org/fallow/3.51.0) · [Vitest coverage manifesti](https://registry.npmjs.org/@vitest%2fcoverage-v8/5.1.2) · [cargo-llvm-cov](https://crates.io/crates/cargo-llvm-cov/0.9.2) · [proptest](https://crates.io/crates/proptest/1.12.0) · [actionlint yayını](https://github.com/rhysd/actionlint/releases/tag/v1.7.12) · [zizmor yayını](https://github.com/zizmorcore/zizmor/releases/tag/v1.33.1) · [Size Limit registry](https://registry.npmjs.org/size-limit/14.3.0) · [axe-core Playwright](https://registry.npmjs.org/@axe-core%2fplaywright/4.14.1) · [Lighthouse CI](https://registry.npmjs.org/@lhci%2fcli/0.16.1) · [Dependency Review yayını](https://github.com/actions/dependency-review-action/releases/tag/v5.0.1) · [CodeQL Action 4.39.5](https://github.com/github/codeql-action/releases/tag/v4.39.5) · [setup-bun 2.2.0](https://github.com/oven-sh/setup-bun/releases/tag/v2.2.0) · [rusqlite_migration registry](https://crates.io/crates/rusqlite_migration/2.9.0)

### Sonraki aşamalardaki sürüm adayları

Bu araçlar özellik geliştirilirken güncel kararlı sürüm ve gerçek teslim testiyle yeniden doğrulanır. React Flow ve FFmpeg/ffprobe başlangıç envanterine dahildir; diğer adaylar koşulları sağlandığında eklenir.

| Teknoloji | 1 Aralık 2026 aday sürümü | Koşul |
| --- | --- | --- |
| @xyflow/react | **13.0.3** | React >=18; reçete editörü v13 API'si ile yazılır. |
| pixi.js | **8.23.0** | Ölçüm GPU viewport ihtiyacını gösterirse WebGL2 yolu denenir. |
| FFmpeg / ffprobe | **9.1** | İkisi aynı dağıtım derlemesinden. Codec, lisans ve gerçek çıktı testi gerekir. |
| Godot | Uygulama sırasında seçilecek kararlı Godot 4 | Gerçek motor sürümü 21.03 kabulünde kaydedilir; 25.01 hedef uyumluluk matrisini seçer ve sonraki format/özellik kabulünde doğrulanır. |
| @modelcontextprotocol/sdk | **1.32.2** | MCP için TypeScript adaptörü seçilirse Zod ^3.25 veya ^4.0 ile uyumlu aday. Rust adaptörünün kütüphanesi ilgili aşamada seçilir. |
| PostgreSQL / S3 uyumlu depo | **PostgreSQL 18.x veya 19.x**, yayın aşamasında desteklenen yama | Bulut eşitleme kapsamında barındırıcı ve istemci seçilince tek sunucu sürümü sabitlenir. S3 bir protokol yüzeyidir, tek bir paket sürümü yoktur. [PostgreSQL destek tablosu](https://www.postgresql.org/support/versioning/) |
| Codex CLI / App-server | Uygulama sırasında seçilecek güncel kararlı sürüm | Yerel stdio App-server seçildi; 03.01’de gerçek protokol ve araç sözleşmesi doğrulanır, paket kabulünde yeniden sınanır. Sabit tarihi minimum sürüm yoktur. @openai/codex-sdk çalışma zamanı bağımlılığı değildir. |

Kaynaklar: [React Flow manifesti](https://registry.npmjs.org/@xyflow%2freact/13.0.3) · [PixiJS manifesti](https://registry.npmjs.org/pixi.js/8.23.0) · [FFmpeg yayınları](https://ffmpeg.org/download.html) · [Godot arşivi](https://godotengine.org/download/archive/) · [MCP SDK manifesti](https://registry.npmjs.org/@modelcontextprotocol%2fsdk/1.32.2) · [App-server protokolü](https://learn.chatgpt.com/docs/app-server)

### 1 Aralık 2026 ön kurulum uyumluluk denetimi (tarihsel)

- Bun 1.4.4 ve resmi npm dağıtımından bütünlüğü doğrulanıp geçici dizinde çalıştırılan **Bun 1.4.5** ile seçili tüm JS/TS ve CI bağımlılıkları, üç örnek workspace ve self-contained masaüstü tanımı üzerinden `bun install --lockfile-only --ignore-scripts --linker=hoisted` kullanılarak çözüldü. Her ikisinde de 1.325 lockfile paket girdisi oluştu. Ardından frozen lockfile kontrolü başarılı oldu ve lockfile değişmedi. Proje dizinine paket kurulmadı; geçici dizinde de node_modules oluşmadı. Bu deney dependency resolution içindir; gerçek hoisting yerleşimi, native ikililer ve kurucu paketinin davranışı henüz sınanmadı.
- Aşağıdaki npm çözümleme sonuçları, Bun seçiminden önce yapılan bağımsız sürüm uyumluluğu kontrolleridir. Üretim workspace’i tek bun.lock kullanır.
- npm registry'den tam paket sürümleri, peer dependency aralıkları ve Node gereksinimleri okundu. Seçilen JS/TS paketleri (OpenAPI, React Flow, PixiJS ve TypeScript MCP adayları dahil) geçici bir manifestte `npm install --package-lock-only --ignore-scripts --strict-peer-deps --engine-strict` ile çözüldü. Mevcut Node 24.15.0 ve npm 11.12.1 üzerinde çözümleme başarılı oldu. 1.058 lockfile paket girdisi, tek React/React DOM 19.3.1, tek React Store 0.11.4/core 0.11.3 ve tek TypeScript 6.0.3 elde edildi. `node_modules` oluşturulmadı.
- Ek CI araçları aynı geçici manifestte birlikte çözüldü. İlk denemede eski npm metadata önbelleği axe-core 4.14.1'i bulamadı; registry'den güncel metadata alındığında katı çözümleme başarılı oldu (1.471 paket girdisi). React, React DOM, TanStack Store ve Playwright Core tekilleşti. React Doctor kendi analizinde TypeScript 5.9.3 kullanıyor; kök TypeScript 6.0.3 korunuyor. Bu araç içi bağımlılık zorla override edilmez. Node modülleri kurulmadı.
- rusqlite 0.43.0, rusqlite_migration 2.9.0 ve proptest 1.12.0 ayrı geçici Cargo manifestinde de başarıyla çözüldü (68 paket girdisi). Gerçek migration ve property testleri geliştirme aşamasına aittir.
- Doğrudan Rust bağımlılıklarının belirtilen sürümleriyle geçici Cargo manifesti üzerinde `cargo generate-lockfile` başarılı oldu. Mevcut Rust 1.98.1'e uygun 102 paket çözüldü; kaynak kod derlenmedi.
- Bazı sürümler incelemeden hemen önce yayımlandı: Ultracite 8.3.2, Oxlint 1.96.0, Oxfmt 0.81.0, Start 1.170.0 ve oRPC 1.17.3. Seçilen sürümler registry kayıtlarında kararlı ve uyumlu. İlk gerçek derleme ve sözleşme testinde regresyon görülürse ilgili paket ailesi birlikte yeniden değerlendirilir.
- Bu sonuçlar **bağımlılık çözümlemesi ve bildirilen sürüm uyumu** kanıtıdır. Ürünün seçilen Node 24.23.0, Bun 1.4.5 ve Rust 1.100.1 ile gerçek derlemesi yapılmadı. Önceki örnek derleme Vite 8.3.5, Electron 45.5.0 ve React 19.3.1 ile çalışmıştı; o örnek yeni oRPC, Ultracite veya Table sürümlerini içermiyordu.
- Geliştirme başladığında temiz kilitli derleme, oRPC MessagePort bağlantısı ve hata/iptal akışı, Rust addon yükleme, Store/Form/Table tekilleştirmesi, shadcn bileşenleri, TanStack Start statik üretim ve Playwright paket testi bu sürüm tabanında birlikte doğrulanır. Paket sürümleri değiştiğinde aynı kontroller tekrarlanır.

### Başlangıç kurulumu ek pinleri (3 Aralık 2026)

npm registry tam manifestleri kontrol edildi; aşağıdaki yeni kararlı pinler Node 24.23.0, React 19.3.1, Vite 8.3.5 ve Vitest 5.1.2 tabanıyla seçildi. Registry bağımlılıkları Base Nova bileşenlerinden elde edildi.

| Paket | Tam sürüm |
| --- | --- |
| [@orpc/tanstack-query](https://registry.npmjs.org/@orpc/tanstack-query/1.17.3) | **1.17.3** |
| [@shadcn/react](https://registry.npmjs.org/@shadcn/react/0.3.1) | **0.3.1** |
| [@storybook/addon-a11y](https://registry.npmjs.org/@storybook/addon-a11y/11.0.1) | **11.0.1** |
| [@storybook/addon-docs](https://registry.npmjs.org/@storybook/addon-docs/11.0.1) | **11.0.1** |
| [@storybook/addon-vitest](https://registry.npmjs.org/@storybook/addon-vitest/11.0.1) | **11.0.1** |
| [@storybook/react-vite](https://registry.npmjs.org/@storybook/react-vite/11.0.1) | **11.0.1** |
| [@tanstack/react-hotkeys](https://registry.npmjs.org/@tanstack/react-hotkeys/0.29.7) | **0.29.7** |
| [@tanstack/react-query](https://registry.npmjs.org/@tanstack/react-query/5.108.4) | **5.108.4** |
| [@types/bun](https://registry.npmjs.org/@types/bun/1.4.5) | **1.4.5** |
| [cmdk](https://registry.npmjs.org/cmdk/1.1.1) | **1.1.1** |
| [cn](https://registry.npmjs.org/cn/0.5.2) | **0.5.2** |
| [date-fns](https://registry.npmjs.org/date-fns/4.4.0) | **4.4.0** |
| [electron-updater](https://registry.npmjs.org/electron-updater/6.8.11) | **6.8.11** |
| [electron-vite](https://registry.npmjs.org/electron-vite/6.0.0) | **6.0.0** |
| [embla-carousel-react](https://registry.npmjs.org/embla-carousel-react/8.6.0) | **8.6.0** |
| [husky](https://registry.npmjs.org/husky/9.1.7) | **9.1.7** |
| [input-otp](https://registry.npmjs.org/input-otp/1.5.0) | **1.5.0** |
| [lint-staged](https://registry.npmjs.org/lint-staged/17.6.3) | **17.6.3** |
| [lucide-react](https://registry.npmjs.org/lucide-react/1.87.0) | **1.87.0** |
| [react-day-picker](https://registry.npmjs.org/react-day-picker/10.0.2) | **10.0.2** |
| [recharts](https://registry.npmjs.org/recharts/3.8.0) | **3.8.0** (registry tam pini) |
| [react-resizable-panels](https://registry.npmjs.org/react-resizable-panels/4.27.0) | **4.27.0** |
| [shiki](https://registry.npmjs.org/shiki/4.6.0) | **4.6.0** |
| [sonner](https://registry.npmjs.org/sonner/2.0.8) | **2.0.8** |
| [storybook](https://registry.npmjs.org/storybook/11.0.1) | **11.0.1** |
| [tw-animate-css](https://registry.npmjs.org/tw-animate-css/1.4.0) | **1.4.0** |

Rust ek pinleri: `tracing-appender = 0.2.5` (MSRV 1.63), `uuid = 1.29.3` (1.89), `sha2 = 0.11.3` (1.88), `thiserror = 2.0.21` (1.77), `time = 0.3.55` (1.88). Cargo registry bilgisi ile doğrulandı.

CI action pinleri (resmi Git tag/commit kayıtları):

| Action | Sürüm | SHA |
| --- | --- | --- |
| [actions/checkout](https://github.com/actions/checkout/releases/tag/v7.0.1) | v7.0.1 | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| [actions/setup-node](https://github.com/actions/setup-node/releases/tag/v7.2.0) | v7.2.0 | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` |
| [oven-sh/setup-bun](https://github.com/oven-sh/setup-bun/releases/tag/v2.2.0) | v2.2.0 | `0c5077e51419868618aeaa5fe8019c62421857d6` |
| [actions/cache](https://github.com/actions/cache/releases/tag/v6.1.0) | v6.1.0 | `55cc8345863c7cc4c66a329aec7e433d2d1c52a9` |
| [Swatinem/rust-cache](https://github.com/Swatinem/rust-cache/releases/tag/v2.9.3) | v2.9.3 | `d1527c8f67ef9af357290475d4af4b0fab8f12e0` |
| [actions/upload-artifact](https://github.com/actions/upload-artifact/releases/tag/v7.0.2) | v7.0.2 | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |
| [actions/download-artifact](https://github.com/actions/download-artifact/releases/tag/v8.0.2) | v8.0.2 | `9000827ccba6bdab643e8b6fd33ac0654aef8333` |
| [dorny/paths-filter](https://github.com/dorny/paths-filter/releases/tag/v4.0.3) | v4.0.3 | `ceb8a2b8f2d89434be7ff52d3de7ec3738c5cc9d` |
| [taiki-e/install-action](https://github.com/taiki-e/install-action/releases/tag/v2.90.12) | v2.90.12 | `43dc658ea8a4fa76c68a84c0acd17c34169b6e2a` |
| [actions/dependency-review-action](https://github.com/actions/dependency-review-action/releases/tag/v5.0.1) | v5.0.1 | `bbc44d14a204704ccc493733616cd1e93a0321ec` |
| [github/codeql-action](https://github.com/github/codeql-action/releases/tag/v4.39.5) | v4.39.5 | `915412ff23e8b7659517e607487dbeae018f2934` |


### Gerçek başlangıç kurulumu — 3 Aralık 2026

Ön kurulum deneyleri yukarıda tarihsel kanıt olarak korunmuştur. Tam sürüm pinleri gerçek Bun/Cargo workspace'lerine uygulandı; yeni paketlerin engine/peer manifestleri ve tüm doğrudan JS paketlerinin birlikte katı npm çözümlemesi kontrol edildi. npm lockfile yalnız geçici uyumluluk deneyi için oluşturuldu; depoda yalnız Bun ve Cargo kilit dosyaları vardır.

- Electron-vite 6.0.0, Vite 8.3.5 ile gerçek main/worker ESM, tek sandbox preload CommonJS ve renderer build'i üretti. Main ve worker JS bağımlılıkları bundle'a dahil edildi; native eklenti geliştirmede native workspace'ten, macOS smoke paketinde `Contents/Resources/native` konumundan doğrudan yüklenir. Bun hoisted ve masaüstü `installConfig.hoistingLimits: "workspaces"` ile self-contained yerleşim korunur. Paket yalnız derlenmiş `out/`, manifest ve hedef mimarinin native ikilisini içerir; önceden kurulmuş ama kullanılmayan paketler, Storybook ve kaynak dosyaları smoke paketinde kopyalanmaz. Güncelleyici gerçek kullanıma açılınca bundle/paket yerleşimi yeniden sınanır.
- Base Nova registry'nin 65 UI girdisinin tamamı ortak UI paketinde bulunur. Registry'nin boş Form girdisi TanStack Form hook ve Field bileşenleriyle uyarlanmıştır; React Hook Form kurulmadı. UI registry'sinin yeni `cn` bağımlılığı gerçek kaynaktır; onaylı `clsx` / `tailwind-merge` ayrıca önceden kurulu tutulur. Command bileşeninin registry bağımlılığı cmdk'nin dolaylı Radix paketleri vardır; ortak primitive katmanı Base UI'dır, ayrı Radix registry'si kurulmadı.
- Ultracite 8.3.2 JS presetlerini doğrudan kullanmak için kalite yapılandırmaları `oxlint.config.mjs` ve `oxfmt.config.mjs` olarak tutulur. Type-aware lint etkindir. Registry kaynaklarının mevcut kurallara aykırı idiomları ve eski report denetleyicisi için yalnız ilgili dosya ve kurallarda geçici istisnalar vardır; yeni ürün koduna bu istisnalar uygulanmaz. Renderer tip yapılandırması ve import sınırı Node/Electron'dan ayrıdır.
- `trustedDependencies: []` korunur. esbuild optional binary'si ve Electron'un açık binary kurulumu ile gerçek derlemeler geçti; gereksiz lifecycle script'leri açılmadı.
- macOS arm64 imzasız smoke, frozen kurulum, web statik üretimi, Storybook browser testi ve kalite kontrolleri yerelde doğrulandı. Gerçek AI bağlantısı, imza, notarizasyon veya yayın yapılmadı.
- İlk kurulumda Bun Audit yüksek önem dereceli bağımlılık duyuruları nedeniyle başarısızdı; mevcut electron-builder 26.18.1 ailesinin tar ^7.5.7 aralığında kararlı düzeltme yok. Sürüm ailesi incelemeden major override yapılmaz. CI'da audit zorunlu kalır. Bu bulgular aşağıdaki düzeltme kaydında ele alınır. İlk GitHub-hosted çalışma (Linux/Windows/macOS), Dependency Graph kapsaması ve branch-protection doğrulaması ayrı kabul koşullarıdır.

Kurulum sahipliği, kabul kanıtları, Knip istisnaları ve kalan riskler: [Başlangıç kurulumu doğrulama kaydı](references/bootstrap-validation.md).

### 3 Aralık 2026 — Bun Audit bağımlılık düzeltmesi

Electron-builder 26.18.1 kararlı v26 sürümü, upstream 27 serisi hâlâ alpha. Paketleme sorumluluğu değişmez. Registry'de kararlı `tar 8.1.0` (Node >=22) ve `minimatch 11.0.10` (Node 20 veya >=22) doğrulandı. Node 24.23.0 ve Electron'un Node 24 serisi ile engine uyumlu. Electron Packager 20.3.1 ve Electron Forge 8.0.1 de kararlı alternatifler; ancak builder'ın paket/kurucu + updater sözleşmesini değiştirirler ve dağıtım kabulü henüz kapsam dışıdır. Tek bir dar bağımlılık düzeltmesi için paketleyici ailesini değiştirmeyiz.

Mevcut `app-builder-lib 26.18.1` (tar 7.x, minimatch 10.x), `node-gyp 12.4.0` (tar 7.x) ve `@electron/universal 2.0.3` (minimatch 9.x) ilişkilerinde, eski ana sürümler için uygun düzeltme yoktur. Parent-specific Bun overrides ile yalnız bu ilişkiler tam kararlı sürümlere sabitlenir. Öncelikli seçim parent'ın kendi güvenlik güncellemesi geldiğinde override'ları kaldırmaktır. Bun 1.4.5 scoped override desteği lockfile'ı v3'e geçirir. Deneysel manifestte kilit çözümlemesi ve tam audit temiz. Gerçek test, tar 8'in writable extractor API'sini artık sunmadığını gösterdi; bu nedenle node-gyp 12.4.0 için Bun patch ile yalnız download pipeline'ın son adımı yeni `input` async iterable API'sine uyarlanır. SHA-256 doğrulaması, filtre, onwarn, geçici dizin ve hata akışı korunur. Patch ve override birlikte kaldırılır; `test:packaging-deps` kabulü parent'ların çözümlediği gerçek sürümleri, arşiv oluşturma, dosya/stream extract ve glob kurallarını kontrol eder. Native paketin başka hedeflerde imzalı dağıtım kabulü ayrı kalır.

Kaynaklar: [electron-builder registry](https://registry.npmjs.org/electron-builder) · [tar 8.1.0 manifesti](https://registry.npmjs.org/tar/8.1.0) · [minimatch 11.0.10 manifesti](https://registry.npmjs.org/minimatch/11.0.10) · [minimatch changelog](https://github.com/isaacs/minimatch/blob/main/changelog.md) · [Bun scoped overrides](https://bun.com/docs/pm/overrides) · [Electron Packager](https://registry.npmjs.org/@electron%2fpackager/20.3.1) · [Electron Forge](https://registry.npmjs.org/@electron-forge%2fcli/8.0.1).


**Doğrulama:** Önceki bun.lock SHA-256 45491565557b377f5aa0ded69fbd1f09ea58d76220f98b57e6642a05e8a98f5d; düzeltme sonrası cc4d6005cb886fa3fe3fdd4885e00679031dc25af42e730981ad3f795c1a6775. Temiz frozen kurulumda her parent için doğru sürüm ve Bun patch doğrulandı. Tam Bun Audit: 0 bulgu (1.225 paket). Gerçek Node 24.23.0 header indirme, SHA-256 kontrolü, paketlenmiş macOS smoke, tüm yerel CI adımları ve güvenlik kontrolü geçti. Hosted CI için draft PR çalışması ayrıca takip edilir.

İlk hosted CI ortam düzeltmesi: Windows checkout için LF kuralları .gitattributes ile sabitlendi. actionlint 1.7.12, Cargo olmayan resmi Linux amd64 release ikilisinden sabit SHA-256 (8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8) ile kurulur. Lighthouse ölçüm işi Ubuntu 24.04 runner imajındaki kararlı Google Chrome ve sistem sandbox politikasıyla çalışır; sürümü loglanır. Playwright testlerinin kilitli Chromium'u değişmez. Kaynaklar: [actionlint yayını](https://github.com/rhysd/actionlint/releases/tag/v1.7.12), [Ubuntu runner imajı](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md), [Chromium AppArmor politikası](https://chromium.googlesource.com/chromium/src/+/main/docs/security/apparmor-userns-restrictions.md).
