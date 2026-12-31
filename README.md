# GameArtCraft

GameArtCraft, 2D oyun geliştiricileri için AI destekli, local-first bir masaüstü çalışma alanıdır. Görsel üretimini, yerel düzenlemeyi, asset yönetimini ve oyuna hazır çıktıları bir araya getirir.

## Belgeler

- [Ürün vizyonu](docs/prd/vision.md)
- [MVP 1 — Tekil görsel üretimi](docs/prd/mvp-01-single-image-production.md)
- [MVP 2 — Godot için oyun görselleri](docs/prd/mvp-02-godot-game-assets.md)
- [MVP 3 — Görsel üretim ve düzenleme](docs/prd/mvp-03-art-production-and-editing.md)
- [MVP 4 — Proje hafızası ve kütüphane](docs/prd/mvp-04-project-memory-and-library.md)
- [MVP 5 — Otomasyon ve teslim](docs/prd/mvp-05-automation-and-delivery.md)
- [Ürün kararları](docs/prd/decisions.md) · [Açık kararlar](docs/prd/open-decisions.md) · [Kapsam dışı](docs/prd/out-of-scope.md)
- [Domain sözlüğü](GLOSSARY.md)
- [Teknoloji yığını](docs/tech-stack.md)
- [Hedef depo ağacı](structure.md)
- [Implementation report sözleşmesi](docs/specs/IMPLEMENTATION-REPORT.md)
- [Referanslar ve özellik havuzu](docs/references/README.md)

## Geliştirme durumu

MVP 1 yerelde geliştiriliyor. Codex bağlantısı, üretim işleri, Candidate onayı, yerel düzenleme araçları, Library ve PNG Export kodda var. Kabul kanıtları ve açık kalan kriterler [MVP 1 ticket’larında](docs/specs/mvp-01-single-image-production) tutulur. MVP 2’ye geçiş kararı [21.03 kaydında](docs/specs/mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md#mvp-2-geçiş-kararı--19-aralık-2026) **Geçilemedi** olarak duruyor.

[AI kullanım izni](docs/references/ai-access-validation.md#kullanım-izni) iki ayrı konudur:

- **Yerel geliştirme:** 05.12.2026’da onaylandı (GO).
- **Dağıtım:** Kapalı. Dağıtılacak ürün için abonelikle kullanım izni doğrulanmadı.

İlk kurulumun [doğrulama kaydı](docs/references/bootstrap-validation.md) tarihli bir belgedir.

## Yerel geliştirme

Node 24.23.0, Bun 1.4.5, rustup ve Xcode Command Line Tools gerekir. Rust toolchain ve bileşenleri `rust-toolchain.toml` ile sabittir. Bağımsız CLI sürümleri: cargo-deny 0.22.2, cargo-llvm-cov 0.9.2, actionlint 1.7.12, zizmor 1.33.1, FFmpeg/ffprobe 9.1 (macOS ortamında kurulu). Yeni makinede aynı sürümleri resmi dağıtımlarından kur.

```sh
bun install --frozen-lockfile
bun run electron:install
bun run browser:install
bun run build:native
bun --filter @gameartcraft/desktop dev
```

Electron-hosted bir terminal `ELECTRON_RUN_AS_NODE=1` ayarlıyorsa dev komutunu `env -u ELECTRON_RUN_AS_NODE bun --filter @gameartcraft/desktop dev` olarak çalıştır.

```sh
bun run verify
bun run knip
bun run build:web
bun run build:storybook
bun run storybook
bun run test:storybook
bun run test:web
bun run package:smoke
bun run test:packaged
```

`package:smoke` yalnız yerel imzasız macOS test artefaktı üretir; yayın yapmaz. `package:smoke:win` aynı işi yalnız yerel Windows denemeleri için yapar. Audit, coverage, React Doctor, Fallow, Size Limit, Lighthouse ve workflow lint komutları kök manifestte bulunur. İlk audit bulguları scoped kararlı sürüm override’ları ve node-gyp uyumluluk patch’iyle çözüldü. Audit kontrolü zorunlu kalır; upstream güvenlik sürümü geldiğinde geçici override ve patch birlikte kaldırılır.
