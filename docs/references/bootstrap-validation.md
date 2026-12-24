# Başlangıç kurulumu — doğrulama kaydı

**Tarih:** 3 Aralık 2026 · **Yerel hedef:** macOS 26.2, arm64 · **Kapsam:** [03.04 Desktop Walking Skeleton](../specs/mvp-01-single-image-production/03-codex-connection/tickets/04-desktop-walking-skeleton.md)

Bu teslim başlangıç altyapısıdır, MVP ürün geliştirmesi veya yayın onayı değildir. [Kullanım izni](ai-access-validation.md#kullanım-izni) No-Go kapısı korunur.

**Güncel durum (24 Aralık 2026):** Yukarıdaki kapı 3 Aralık’taki durumdur. Yerel MVP geliştirmesi 05.12.2026’da onaylandı. Dağıtım hâlâ kapalı.

## Kurulan ve hazırlanan teknolojiler

| Sahip | Gerçek kurulum |
| --- | --- |
| Araç zinciri | Node 24.23.0, Bun 1.4.5, Rust/Cargo 1.100.1, rustfmt, Clippy, llvm-tools-preview, rust-analyzer, Xcode Command Line Tools |
| Kök | Bun workspaces hoisted; Cargo workspace edition 2024; Bun ve Cargo lockfile; TypeScript 6.0.3 ve Node/React/Bun tipleri; Ultracite 8.3.2, Oxlint 1.96.0 + tsgolint 7.0.2009, Oxfmt 0.81.0, Knip, Fallow, React Doctor, Husky, lint-staged, Size Limit, Lighthouse CI, Vitest 5.1.2 + coverage-v8, browser-playwright, RTL/DOM, jsdom, Playwright 1.65.1 |
| Desktop | Electron 45.5.0, electron-vite 6.0.0, electron-builder 26.18.1, electron-updater 6.8.11 (pasif); React/DOM 19.3.1, Vite 8.3.5, React/Tailwind Vite eklentileri; TanStack Query, Form, Store/core, Table v9, Virtual, Hotkeys; oRPC client/server/contract/TanStack Query; React Flow; axe-core Playwright |
| Web | TanStack Start/Router, React/DOM, Vite ve eklentileri, ortak UI, Store/core, axe-core Playwright; sadece statik iskelet |
| UI | Base UI 1.9.0, shadcn CLI 4.23.1; Base Nova registry 65/65 (UI dosyaları ve gerekli hook/lib dosyaları), Tailwind 4.3.5, cva, clsx, tailwind-merge, cn, Lucide, Sonner, resizable-panels, calendar/carousel/chart/command/input-otp/theme/highlighter ve diğer gerçek registry bağımlılıkları. Storybook 11.0.1, React-Vite, Docs/A11y/Vitest eklentileri aynı sürüm |
| Contracts | oRPC contract/OpenAPI/Zod 1.17.3, Zod 4.6.7 |
| Core | rusqlite (bundled), rusqlite_migration, image (PNG özelliği), png, serde, serde_json, tokio, tokio-util, rayon, tracing, tracing-subscriber, tracing-appender, uuid, sha2, thiserror, time; tempfile, proptest |
| Node bağlayıcısı | napi-rs CLI 3.11.1, napi 3.16.3 (napi4), napi-derive 3.7.2, napi-build 2.7.0 |
| Bağımsız CLI | cargo-deny 0.22.2, cargo-llvm-cov 0.9.2, actionlint 1.7.12, zizmor 1.33.1, FFmpeg ve ffprobe 9.1; Chromium binary mevcut ve browser testi geçti |
| CI | SHA-pinli Checkout, Setup Node/Bun, Cache/Rust Cache, Upload/Download Artifact, Paths Filter, Install Action, Dependency Review, CodeQL; Dependabot Bun/Cargo/Actions; CI sonuç birleştiricisi, ayrı audit/analiz/performans işleri |

Tam doğrudan pinler ve gerekçeler [Tech Stack](../tech-stack.md#sürüm-tabanı-ve-uyumluluk) ve workspace manifestlerindedir. Yeni ve mevcut JS paketleri resmi npm manifestlerinde incelendi; geçici manifestte `npm install --package-lock-only --ignore-scripts --strict-peer-deps --engine-strict` geçti. Yeni Rust pinleri `cargo info` ile denetlendi; Cargo kilitli derlemesi tüm crate'leri çözdü. Registry'nin Form girdisi kod içermediğinden TanStack Form/Field ile karşılandı. Table v9 kuruludur; registry'nin Table bileşeni düz HTML primitive'idir, eski v8 data-table örneği veya ikinci form altyapısı eklenmedi.

## Süreç sahipliği

- `packages/contracts/src/index.ts`: Zod sürüm çıktısı ve oRPC sözleşmesi.
- `apps/desktop/src/main`: pencere, yerel ana frame denetimi, MessageChannelMain ve utilityProcess yaşam döngüsü.
- `apps/desktop/src/preload`: sabit IPC kanalından yalnız MessagePort aktarımı; Node shim veya native bağlayıcı sunmaz.
- `apps/desktop/src/renderer`: oRPC link ve TanStack Query sürüm okuması; renderer sandbox, context isolation, nodeIntegration false, ayrı renderer tip ortamı.
- `apps/desktop/src/worker`: oRPC handler ve hedef native ikilinin yüklenmesi. `crates/node` yalnız Rust core sürümünü döndürür; `crates/core` Electron/Node bilmez.
- JS runtime bağımlılıkları build'de bundle edilir; imzasız paket ASAR içinde yalnız `out/` ve manifest, ASAR dışında `Contents/Resources/native/gameartcraft-native.darwin-arm64.node` içerir. Storybook ve dev araçları pakette yoktur.

## Knip istisnaları

Genel unused denetimi etkin. Aşağıdaki ön kurulum paketleri henüz ürün akışı olmadığı için workspace bazında istisnadır. İlgili işte gerçek kullanıma geçince kaldırılır.

| İstisna | Neden / kaldırma zamanı |
| --- | --- |
| Desktop `@orpc/tanstack-query` | 05 üretim işleri oRPC Query entegrasyonu; skeleton sürüm okuması QueryClient ile çalışır. |
| Desktop `@tanstack/react-hotkeys`, `@tanstack/react-store`, `@tanstack/store` | 10–16 editör durumu ve kısayollar. |
| Desktop `@tanstack/react-table`, `@tanstack/react-virtual` | 05 job listesi ve 17 Library tablosu/galerisi. |
| Desktop `@xyflow/react` | MVP 4: 71 Project Canvas. MVP 5: 82 Recipes. |
| Desktop `electron-updater` | 21.03 ve yayın kararı; şimdilik ağ kontrolü yok. |
| Desktop `@gameartcraft/native` | Dinamik native dosya yolu `createRequire(...).resolve` ve paket kaynakları; statik analiz bağımlılığı görmüyor. Gerçek eklenti smoke ile doğrulanır. |
| Contracts `@orpc/openapi`, `@orpc/zod` | MVP 5: 94.03 gerçek dış erişim sözleşmesi; HTTP host yok. |
| UI `clsx`, `tailwind-merge` | Onaylı ön kurulum; güncel Base Nova registry doğrudan `cn` kullanır. Design System uygulanırken gerçek kullanım/stack kararı yeniden değerlendirilir. |
| UI `@vitejs/plugin-react` | Storybook React-Vite presetinin Vite eklentisi; Storybook build/test ile kullanımı doğrulanır. |
| `actionlint`, `zizmor`, `rustfmt` | npm paketi değil, sistem CLI/toolchain ikilileri. |

UI registry dosyaları public component girişleridir; hook/lib girdileri de registry kataloğunda tutulur. CSS/MDX için Knip yapılandırma ipuçları gözlenmiştir; unused kontrolleri kapatılmadı. Rust crate'leri ürün dilimleri için bilerek önceden kurulmuştur (Cargo henüz kullanılmayan bazı doğrudan bağımlılıklara uyarı verir). Rust manifestleri `publish = false`; Cargo deny lisans denetimi yalnız dahili, yayımlanamaz workspace crate'lerini istisna eder.

## Yerel doğrulama

| Kontrol | Sonuç |
| --- | --- |
| Gerçek frozen Bun kurulum | Geçti; boş geçici workspace ve mevcut worktree'de kuruldu, bun.lock değişmedi. |
| Cargo kilitli check/build/test/Clippy/fmt | Geçti; Cargo.lock değişmedi. |
| `bun run verify` | Geçti; format, type-aware lint, TS tip kontrolü, Vitest ve mevcut 25 Bun script testi, Rust kontrolleri. Kaynakların SHA-256 özeti değişmedi. Bozuk geçici TS dosyası ile ayrıca exit 1 doğrulandı. |
| UI registry | 65/65 registry bileşen modülü yükleme testi; shared Button ve Zod sürüm sözleşmesi testleri geçti. |
| Storybook | Üretim build'i ve Chromium browser story testi geçti. |
| Web | TanStack Start statik prerender ve build; Playwright + axe, JavaScript kapalı statik içerik testi geçti. |
| Desktop | Electron-vite dev başlangıcı, Electron production build, oRPC gerçek Rust sürümü ve SIGKILL sonrası yeni utilityProcess ile ikinci sürüm isteği; Node global'leri renderer'da yok. |
| Paket smoke | İmzasız macOS arm64 .app açıldı; oRPC/Rust dönüşü, ASAR dışı doğru native hedef, renderer izolasyonu, axe ve worker restart geçti. Playwright `test-results/` altında `walking-skeleton.png` kanıtı oluşturur. |
| Knip | Geçti, gerekçeli istisnalar dışında unused bulgusu yok. |
| Coverage | Vitest v8 ve cargo-llvm-cov çalıştı. İskelet kapsamı rapordur, ürün kapsam eşiği değildir. |
| Workflow lint | actionlint ve zizmor offline denetimi geçti. |
| Cargo deny | Advisories, bans, licenses, sources geçti; dolaylı çift sürüm uyarıları raporda kaldı. |
| React Doctor | Carousel abonelik cleanup ve Toast erişilebilirlik düzeltildi; tekrar analizinde 24 uyarı, hata yok. |
| Fallow | Çalıştı; önceden kurulmuş kullanılmayan modüller, eski script ve registry karmaşıklığı raporlandı. İlk baseline/advisory işidir, temiz sonuç iddia edilmez. |
| Size Limit, Lighthouse CI | Size Limit web JS ölçümü ve Lighthouse statik sitede 3 koşu tamamlandı; raporlar yerel `coverage/lighthouse/`. |
| Bun Audit | İlk kurulum: 18 yüksek, 3 orta bulgu. Düzeltme sonrası **0 bulgu**, tam audit ve yüksek önem eşiği geçti. |

## Açık kontroller / riskler

- Geçici uyumluluk bakımı: Electron-builder 26.18.1 korunarak yalnız app-builder-lib@26.18.1 / node-gyp@12.4.0 için tar 8.1.0, app-builder-lib@26.18.1 / @electron/universal@2.0.3 için minimatch 11.0.10 scoped override. Tar 8 stream API değişikliğine patches/node-gyp@12.4.0.patch ile uyum sağlandı; SHA-256 doğrulaması korunur. Gerçek Node 24.23.0 header indirmesi ve test:packaging-deps (3 test), frozen kurulum, full audit (1.225 paket, 0 bulgu), paket smoke ve diğer yerel CI adımları geçti. Upstream uyumlu kararlı düzeltme geldiğinde override ve patch birlikte kaldırılmalıdır. Audit zorunlu kalır.
- GitHub deposu public olarak okundu. Workflow'lar yapılandırıldı, gerçek hosted CI (Linux, Windows, macOS) draft PR ile çalıştırılacak; CodeQL ve branch protection sonucu ayrıca doğrulanacaktır. Dependency Graph SBOM isteği 404 döndü ve eksiksiz Bun graph teslimi kanıtlanmadı; Dependency Review etkinleştirilmesi bu koşula bağlıdır. 03.04 CI kabul kutusu bu nedenle açık bırakıldı.
- Kurulumda kararlı sürüm engine/peer uyumsuzluğu nedeniyle kurulamayan onaylı doğrudan teknoloji yok. FFmpeg/ffprobe yerel geliştirme ikilisidir; medya codec/lisans ve ürün paketleme kabulü sonraki dilimde.
- Bilinçli ertelenenler: gerçek Codex App-server ve gerçek AI bağlantısı, Godot 4, koşullu PixiJS/WebGL2, MCP adaptörü/SDK, ürün CLI crate'i ve argüman ayrıştırıcı, HTTP host/harici SDK, PSD/Aseprite/BMFont yazıcıları, algoritma seçimleri (grid/background/atlas vb.), PostgreSQL/S3/Drizzle/Squawk, Effect, bulut altyapısı; imza/notarizyon, release ve web yayınları. Gerçek MVP ürün davranışı veya servis sağlayıcı hesap erişimi yoktur.

### İlk hosted CI düzeltmeleri

- Windows checkout CRLF dönüştürmesi Oxfmt kontrolünü bozdu. Git text dosyaları için .gitattributes ile LF sabitlendi; formatter kontrolü gevşetilmedi.
- actionlint 1.7.12 Go tabanlı olduğundan taiki-e'nin Cargo fallback'i uygun değil. CI, upstream Linux amd64 release ikilisini sabit SHA-256 ile doğrulayıp kurar; cargo-deny ve zizmor sürümleri değişmez.
- Lighthouse, Ubuntu runner'daki Playwright Chromium sandbox başlatma hatası nedeniyle Ubuntu 24.04 imajının kurulu kararlı Google Chrome ikilisini kullanır. Ölçümde tarayıcı sürümü loglanır; sandbox kapatılmaz. Playwright testleri kendi kilitli Chromium sürümünü kullanmaya devam eder.
- CodeQL ilk kurulum bot yorumu bilgilendiricidir; JavaScript/TypeScript analizi ilk koşuda geçti. Hosted CI sonuçları güncel commit'te yeniden doğrulanacak.

- Fallow hosted ilk raporu 21 kod bulgusu, 1 clone group ve 10 health bulgusu üretti. Tech Stack gereği Fallow mevcut aşamada rapor-only; native GitHub job-summary formatı bulguları saklamadan yayınlar ve analyzer parse hataları başarısız kalır. Knip ve ana ci-pass kontrolleri zorunlu kalır.
- İkinci hosted koşuda Windows quality, rapor denetleyici testindeki POSIX sabit yol (`/report/missing.md`) nedeniyle başarısız oldu; Windows `path.resolve` sürücü harfi ekler. Test beklentisi `path.resolve` ile platform yoluna çevrildi; uygulama davranışı değişmedi.
- Windows quality matrisi Tech Stack kararına göre taşınabilirlik raporu olarak `continue-on-error` ile çalışır; sonucu görünür kalır, `ci-pass` kararını engellemez. Platform kapsamı Windows'u içerdiğinde bu satır kaldırılır.
