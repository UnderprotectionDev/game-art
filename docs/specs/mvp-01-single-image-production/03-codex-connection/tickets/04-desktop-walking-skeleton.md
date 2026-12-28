# 04 — Desktop Walking Skeleton

**What to build:** Boş depoda, açıldığında uygulama ve çekirdek sürümünü gösteren en küçük masaüstü uygulaması kurulur. Renderer'daki istek oRPC ile MessagePort üzerinden ana süreçten utilityProcess işçisine, oradan napi-rs bağlayıcısıyla Rust çekirdeğine gider ve geri döner. İskelet `verify` komutu, ana CI iş akışının temel işleri ve imzasız paket duman testiyle gelir. Sonraki bütün MVP ticket'ları bunun üzerine kurulur.

**Blocked by:**

- Sağlayıcıdan bağımsız iskelet ve [başlangıç kurulumu](../../../../tech-stack.md#başlangıç-kurulum-envanteri) izin kapısından önce yapılabilir. Yerel ürün geliştirmesi ve gerçek AI bağlantısı 05.12.2026’da onaylandı. Dağıtım kapalıdır. [Ürün kararları — Hesap](../../../../prd/decisions.md)

**Status:** completed

- [x] Paketlenmiş (imzasız) uygulama açıldığında pencerede çekirdekten oRPC ile dönen uygulama ve çekirdek sürümü görünür.
- [x] Native eklenti ASAR arşivi dışından yüklenir. Preload ürün komutları için yalnız portu aktarır. Main’in sahip olduğu dar sistem işlevlerini açar. Genel IPC veya Node erişimi yoktur. [Duman testi](../../../../../apps/desktop/tests/smoke.e2e.test.ts) tam listeyi doğrular.

  Güncel MVP 1 yüzeyinde Codex seçimi (`chooseCodexExecutable`), proje klasörleri (`chooseProjectFolder`, `selectProjectFolder`, `showProjectFolder`, `recentProjects`, `forgetRecentProject`), PNG alma ve teslim (`chooseImportPng`, `dropImportPng`, `chooseExportPng`, `chooseExportDestination`, `showExportInFolder`) ve iş bildirimi (`notifyJobFinished`) bulunur.
- [x] İşçi süreci zorla sonlandırıldığında ana süreç işçiyi yeniden başlatır ve sonraki sürüm isteği başarılı döner.
- [x] `verify` komutu dosya değiştirmeden biçim, lint, tip ve hızlı test sonuçlarını bildirir; biçimi bozuk bir dosyada başarısız olur.
- [x] Ana CI her PR’da frozen lockfile kurulumu, TypeScript ve Rust kalite kontrolleri ile testleri çalıştırır. Paket duman testi native bağımlılık, Electron, paketleme veya süreç köprüsü değiştiğinde ve yayın öncesinde çalışır. Zorunlu bir kontrol başarısızsa birleşim kontrolü de başarısız olur.

**Yerel doğrulama (3 Aralık 2026):** İmzasız macOS arm64 .app gerçek Electron/Playwright smoke testini geçti; native eklenti ASAR dışında, renderer Node globals yok, SIGKILL sonrası yeni worker ile sürüm isteği başarılı. `bun run verify` geçti ve kaynak özeti değişmedi; kasıtlı bozuk TS dosyası ile başarısızlık doğrulandı. Ana CI ve ci-pass yapılandırıldı, actionlint/zizmor geçti; hosted CI ve branch protection henüz sınanmadı. İlk Bun Audit bulguları scoped tar/minimatch override ve node-gyp uyumluluk patch'i ile çözüldü (tam audit 0 bulgu); hosted CI ilk çalışması beklenirken son kabul kutusu açık. Gerçek AI bağlantısı, MVP ürün davranışı ve yayın yok. [Kurulum doğrulama kaydı](../../../../references/bootstrap-validation.md).

**Hosted CI doğrulaması (3 Aralık 2026):** PR #2'de `b6b480d` koşusunda Windows quality başarısız olunca `ci-pass` de başarısız oldu; `5d0f16c` koşusunda Linux/Windows/macOS quality, audit, coverage, paket duman testi ve `ci-pass` dahil 17 kontrol geçti. `main` için branch protection henüz tanımlı değil; `ci-pass` kontrolünü zorunlu kılmak repo ayarı olarak ayrıca yapılmalıdır.

**Yeniden doğrulama (5 Aralık 2026, `7cad7d6`):** Yerel macOS arm64 üzerinde `bun run verify`, `bun run package:smoke` ve `bun run test:packaged` geçti. İmzasız paket duman testi mevcut oRPC/Rust dönüşünü, renderer izolasyonunu, ASAR dışı native yüklemeyi, erişilebilirliği ve worker kurtarmayı yeniden doğruladı. Hosted CI kaydı önceki SHA için geçerlidir.

**Review yeniden doğrulaması (5 Aralık 2026):** Preload genişletilmedi; mevcut native dosya seçici istisnası Tech Stack’e işlendi. Gerçek imzasız macOS arm64 paketinde native addon, sandbox, oRPC, native dialog mock, Axe ve worker recovery testleri geçti. Worker’a OS log yolu aktarımı ve Rust JSONL sink’i de gerçek pakette doğrulandı. Hosted CI kaydı değişmedi.

**Birleşik son doğrulama (5 Aralık 2026, `79147b8`):** `bun run verify`, Knip, `bun run package:smoke`, `bun run test:packaged` (4/4), `bun run test:electron` (4/4), Vitest ve Rust coverage, workflow lint ve CI audit yüksek önem eşiği ile Cargo deny geçti. Tam Bun audit mevcut, değişmemiş lockfile’da orta önem seviyeli Glob duyurusunda başarısız; React Doctor raporunda 26 uyarı, Fallow (rapor-only) 20 dead-code ve 17 health bulgusu ile exit 1. Bu teslimde hosted CI veya dağıtım yok.

**Geliştirme bağlantısı regresyonu (5 Aralık 2026):** Run Desktop geliştirme URL’sinin sonunda `/` bulunmaması, Chromium’un canonical ana frame URL’siyle birebir karşılaştırmada port isteğini reddediyordu (`Connecting to core…`). Yeni Playwright testi hatayı yerel HTTP renderer üzerinden yeniden üretti; yalnız URL sonuna `/` eklenen kontrol geçti. Main artık yükleme ve IPC güven kontrolünde aynı canonical URL’yi kullanıyor; sender/main-frame ve tam URL denetimleri korunuyor. `bun run verify`, `bun run test:electron` (5/5), `bun run package:smoke` ve `bun run test:packaged` (4/4, dev-only test atlandı) geçti.

[Phase Specification](../spec.md)
