# Rapor teknoloji ikonları

24×24 PNG ikonları yalnız teslimde fiilen görev alan teknolojiler için kullan. Katalog [teknoloji kararları](../../tech-stack.md) ile uyumludur; kurulu bağımlılık listesi değildir. Bir paket ailesinin simgesini doğru aile adıyla kullan. Özel simgesi doğrulanamayan araçları (ör. serde, image, png, rayon, tempfile, proptest, jsdom, Size Limit veya sağlayıcısı seçilmemiş S3 uyumlu depo) kendi adlarıyla ikonsuz yaz; başka bir markanın logosunu atama. [Rapor sözleşmesi](../IMPLEMENTATION-REPORT.md).

## Kaynak ve lisans

- Simple Icons çizimleri 16.39.0 dağıtımından; [CC0 lisansı](SIMPLE-ICONS-LICENSE.md) ve ilgili marka kuralları geçerlidir. Git logosu Jason Long, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
- Rust ve Cargo işaretleri Rust Foundation'a aittir; [marka ve sanat eseri lisansı](https://rustfoundation.org/policy/rust-trademark-policy/) CC BY 4.0. Godot Engine logosu © 2017 Andrea Calabró, [CC BY 4.0](GODOT-LOGO-LICENSE). Bu dosyalar yalnız teknoloji atfı içindir; sponsorluğu veya resmî bağlantıyı ima etmez.
- İşlev simgeleri Lucide'dan ([lisans](LUCIDE-LICENSE)); başka bir aracın logosu değildir. Proje kaynaklı marka ikonlarında kaynak ve varsa lisans/marka kullanım bilgisi satırda bulunur. Ayrı marka lisansı yayımlanmamışsa kod deposunun lisansı marka hakkı iddiası sayılmaz.
- Kurulum kitinden alınan ve eklenen çizimler rapor için PNG'ye dönüştürülüp 24×24 olarak ölçeklendirildi ve açık zeminli, yuvarlatılmış rapor simgesine yerleştirildi. Simple Icons'tan yeni alınan çizimlerde katalogdaki marka renkleri kullanıldı. Raporla kullanılan ikonların atıf ve lisans kayıtlarını birlikte sakla.

## Masaüstü, native çekirdek ve çalışma zamanı

| Teknoloji | Paket veya özellik | PNG | Kaynak |
| --- | --- | --- | --- |
| ![](electron.png) **Electron** | main, preload, utilityProcess, MessagePort, sandbox | `electron.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/electron.svg) |
| ![](electronbuilder.png) **electron-builder** | ASAR, imzalı macOS paketleme | `electronbuilder.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/electronbuilder.svg) |
| ![](chromium.png) **Chromium** | Electron içindeki tarayıcı motoru | `chromium.png` | [Proje](https://www.chromium.org/favicon.ico) |
| ![](macos.png) **macOS** | Finder, DMG, notarizasyon | `macos.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/macos.svg) |
| ![](node.png) **Node.js** | Node.js CLI, Electron gömülü Node | `node.png` | [Proje](https://nodejs.org/static/logos/jsIconGreen.svg) |
| ![](bun.png) **Bun** | Workspace, lockfile, script, bun:test | `bun.png` | [Proje](https://bun.sh/icons/favicon-32x32.png) |
| ![](typescript.png) **TypeScript** | `tsc` | `typescript.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/typescript.svg) |
| ![](rust.png) **Rust** | rustc, rustfmt, Clippy, Rust çekirdeği | `rust.png` | [Rust Foundation](https://rustfoundation.org/wp-content/uploads/2024/07/cropped-rust-lang-logo-black-150x150.png) · [CC BY 4.0](https://rustfoundation.org/policy/rust-trademark-policy/) |
| ![](cargo.png) **Cargo** | cargo test, cargo-deny, Cargo workspace | `cargo.png` | [Rust Foundation](https://rustfoundation.org/wp-content/uploads/2024/01/cargo-150x150.png) · [CC BY 4.0](https://rustfoundation.org/policy/rust-trademark-policy/) |
| ![](napi-rs.png) **napi-rs** | @napi-rs/cli, napi, napi-derive, napi-build, Node-API | `napi-rs.png` | [Proje](https://napi.rs/img/favicon-32x32.png) · [Site lisansı](NAPI-RS-WEBSITE-LICENSE) |
| ![](tokio.png) **Tokio** | tokio, tokio-util | `tokio.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/tokio.svg) |
| ![](sqlite.png) **SQLite** | rusqlite, rusqlite_migration, FTS5, libsqlite3-sys | `sqlite.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/sqlite.svg) |
| ![](codex.png) **Codex** | Codex CLI, yerel App-server | `codex.png` | [İşlev simgesi](https://lucide.dev/icons/terminal) |
| ![](json.png) **JSON** | `JSON manifest` | `json.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/json.svg) |

## Arayüz, sözleşmeler ve içerik

| Teknoloji | Paket veya özellik | PNG | Kaynak |
| --- | --- | --- | --- |
| ![](react.png) **React** | react, react-dom, @types/react, @types/react-dom | `react.png` | [Proje](https://react.dev/favicon-32x32.png) |
| ![](tanstack.png) **TanStack** | Start, Router, Store, Form, Table, Virtual | `tanstack.png` | [Proje](https://tanstack.com/favicon-32x32.png) |
| ![](vite.png) **Vite** | `@vitejs/plugin-react` | `vite.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/vite.svg) |
| ![](zod.png) **Zod** | — | `zod.png` | [Proje](https://zod.dev/icon.png?icon.b38958c8.png) |
| ![](orpc.png) **oRPC** | @orpc/client, @orpc/server, @orpc/contract, @orpc/zod, MessagePort | `orpc.png` | [Proje](https://orpc.dev/icon.svg) |
| ![](shadcnui.png) **shadcn/ui** | shadcn, paylaşılan bileşenler | `shadcnui.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/shadcnui.svg) |
| ![](baseui.png) **Base UI** | `@base-ui/react` | `baseui.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/baseui.svg) |
| ![](tailwindcss.png) **Tailwind CSS** | `tailwindcss`, `@tailwindcss/vite` | `tailwindcss.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/tailwindcss.svg) |
| ![](lucide.png) **Lucide** | `lucide-react` | `lucide.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/lucide.svg) |
| ![](cva.png) **Class Variance Authority** | `class-variance-authority` | `cva.png` | [Proje](https://cva.style/assets/img/favicon.png) |
| ![](css.png) **CSS** | Grid, `değişkenler` | `css.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/css.svg) |
| ![](web-api.png) **Web API’leri** | Canvas 2D, Pointer Events, MessagePort | `web-api.png` | [İşlev simgesi](https://lucide.dev/icons/globe) |
| ![](markdown.png) **Markdown** | CommonMark | `markdown.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/markdown.svg) |

## Test, kalite ve operasyon

| Teknoloji | Paket veya özellik | PNG | Kaynak |
| --- | --- | --- | --- |
| ![](vitest.png) **Vitest** | vitest, @vitest/coverage-v8, @vitest/browser-playwright | `vitest.png` | [Proje](https://raw.githubusercontent.com/vitest-dev/vitest/main/docs/public/logo-without-border.svg) · [Repo lisansı](VITEST-LICENSE) |
| ![](testinglibrary.png) **Testing Library** | `@testing-library/dom`, `@testing-library/react`, `@testing-library/user-event` | `testinglibrary.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/testinglibrary.svg) |
| ![](playwright.png) **Playwright** | `@playwright/test` | `playwright.png` | [Proje](https://playwright.dev/img/playwright-logo.svg) |
| ![](axe.png) **Deque axe** | `@axe-core/playwright`, `axe-core` | `axe.png` | [Proje](https://www.deque.com/wp-content/uploads/2025/10/favicon.svg) |
| ![](ultracite.png) **Ultracite** | — | `ultracite.png` | [Proje](https://www.ultracite.ai/favicon.svg) |
| ![](oxc.png) **Oxc** | `oxlint`, `oxfmt`, `oxlint-tsgolint` | `oxc.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/oxc.svg) |
| ![](knip.png) **Knip** | — | `knip.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/knip.svg) |
| ![](doctor.png) **React Doctor** | `oxlint-plugin-react-doctor`, `react-doctor` | `doctor.png` | [İşlev simgesi](https://lucide.dev/icons/stethoscope) |
| ![](fallow.png) **Fallow** | — | `fallow.png` | [Proje](https://fallow.tools/favicon.svg?v=1f253893a1a8c762794b88e3b5cc1c8b61cdb1e3) |
| ![](llvm.png) **LLVM** | cargo-llvm-cov, llvm-tools-preview | `llvm.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/llvm.svg) |
| ![](lighthouse.png) **Lighthouse CI** | @lhci/cli | `lighthouse.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/lighthouse.svg) |
| ![](git.png) **Git** | core.hooksPath, `pre-commit` | `git.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/git.svg) |
| ![](githubactions.png) **GitHub Actions** | `actions/checkout`, `actions/upload-artifact`, `oven-sh/setup-bun` | `githubactions.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/githubactions.svg) |
| ![](github.png) **GitHub CodeQL** | `github/codeql-action` | `github.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/github.svg) |
| ![](dependabot.png) **Dependabot** | — | `dependabot.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/dependabot.svg) |
| ![](actionlint.png) **actionlint** | — | `actionlint.png` | [İşlev simgesi](https://lucide.dev/icons/workflow) |
| ![](zizmor.png) **zizmor** | — | `zizmor.png` | [Proje](https://docs.zizmor.sh/assets/favicon48x48.png) |

## Motor teslimi ve koşullu sonraki aşamalar

| Teknoloji | Paket veya özellik | PNG | Kaynak |
| --- | --- | --- | --- |
| ![](godot.png) **Godot Engine** | Godot 4, PNG ve motor teslimi kabulü | `godot.png` | [Press kit](https://godotengine.org/assets/press/icon_color.svg) · [CC BY 4.0](GODOT-LOGO-LICENSE) |
| ![](aseprite.png) **Aseprite** | .aseprite teslim biçimi; yazıcı seçimi açık | `aseprite.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/aseprite.svg) |
| ![](xyflow.png) **React Flow** | @xyflow/react | `xyflow.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/xyflow.svg) |
| ![](pixijs.png) **PixiJS** | pixi.js, ölçüme bağlı viewport alternatifi | `pixijs.png` | [Proje](https://pixijs.com/images/favicon.png) · [Marka varlıkları](https://pixijs.com/branding) |
| ![](webgl.png) **WebGL** | WebGL2 | `webgl.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/webgl.svg) |
| ![](ffmpeg.png) **FFmpeg** | ffmpeg, ffprobe | `ffmpeg.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/ffmpeg.svg) |
| ![](openapiinitiative.png) **OpenAPI** | @orpc/openapi | `openapiinitiative.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/openapiinitiative.svg) |
| ![](modelcontextprotocol.png) **Model Context Protocol** | MCP, @modelcontextprotocol/sdk (adaptör kararı açıldığında) | `modelcontextprotocol.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/modelcontextprotocol.svg) |
| ![](postgresql.png) **PostgreSQL** | Bulut eşitleme kapsamı açılırsa | `postgresql.png` | [Simple Icons](https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/icons/postgresql.svg) |
