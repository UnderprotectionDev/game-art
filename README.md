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

MVP 1 ve [MVP 2](docs/specs/mvp-02-godot-game-assets) özellikleri yerelde geliştirildi. [26 Aralık kararı](docs/prd/mvp-02-godot-game-assets.md#amaç), MVP 1’in [paketli kabulü (21.03)](docs/specs/mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) açıkken MVP 2 geliştirmesine izin verdi. MVP 2’nin [UI, VFX ve çevrimdışı paketli kabulü (39.04)](docs/specs/mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) hâlâ açık.

[AI kullanım izni](docs/references/ai-access-validation.md#kullanım-izni) iki ayrı konudur:

- **Yerel geliştirme:** 05.12.2026’da onaylandı (GO).
- **Dağıtım:** Kapalı. Dağıtılacak ürün için abonelikle kullanım izni doğrulanmadı.

İlk kurulumun [doğrulama kaydı](docs/references/bootstrap-validation.md) tarihli bir belgedir.

## Yerel geliştirme

Node 24.23.0, Bun 1.4.5 ve rustup gerekir. macOS’ta Xcode Command Line Tools da gerekir. Rust toolchain ve bileşenleri `rust-toolchain.toml` ile sabittir. Bağımsız CLI sürümleri: cargo-deny 0.22.2, cargo-llvm-cov 0.9.2, actionlint 1.7.12, zizmor 1.33.1, FFmpeg/ffprobe 9.1 (macOS ortamında kurulu). Yeni makinede aynı sürümleri resmi dağıtımlarından kur.

Windows PowerShell’de npm’in `bun.ps1` dosyası engellenirse [doğrulama rehberindeki](.claude/skills/verify-gameartcraft/SKILL.md) komutlarla gerçek `bun.exe` dizinini oturumun PATH’ine ekle. Masaüstü testlerinde sahte sağlayıcı bu ikiliyi kullanır.

```sh
bun install --frozen-lockfile
bun run electron:install
bun run browser:install
bun run build:native
bun --filter @gameartcraft/desktop dev
```

Electron-hosted bir terminal `ELECTRON_RUN_AS_NODE=1` ayarlıyorsa dev komutunu `env -u ELECTRON_RUN_AS_NODE bun --filter @gameartcraft/desktop dev` olarak çalıştır. PowerShell’de dev komutundan önce `Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue` çalıştır.

```sh
bun run verify
bun run knip
bun run build:web
bun run build:storybook
bun run storybook
bun run test:storybook
bun run test:web

# macOS arm64
bun run package:smoke
bun run test:packaged
```

`package:smoke` yalnız yerel imzasız macOS test artefaktı üretir; yayın yapmaz. `package:smoke:win` aynı işi yalnız yerel Windows denemeleri için yapar. Audit, coverage, React Doctor, Fallow, Size Limit, Lighthouse ve workflow lint komutları kök manifestte bulunur. İlk audit bulguları scoped kararlı sürüm override’ları ve node-gyp uyumluluk patch’iyle çözüldü. Audit kontrolü zorunlu kalır; upstream güvenlik sürümü geldiğinde geçici override ve patch birlikte kaldırılır.
