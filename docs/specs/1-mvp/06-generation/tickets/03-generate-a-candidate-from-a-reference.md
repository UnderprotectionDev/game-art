# 03 — Generate a Candidate from a Reference

**What to build:** Onaylı şövalye görseli referans olarak seçilir, poz tarifi verilir; yeni sonuç bağımsız aday kimliğiyle incelenir ve önceki görsel değişmez.

**Blocked by:**

- [06.01 List Supported Generation Controls](01-list-supported-generation-controls.md) — oturum için sunulabilen üretim kontrolleri.
- [05.01 Track Queue and Candidate Slot Progress](../../05-generation-jobs/tickets/01-track-queue-and-candidate-slot-progress.md) — iş, aday sırası ve gönderim günlüğü.

**Status:** implemented — real Codex character/pose acceptance pending

- [ ] Örnek projedeki önceden kayıtlı, onaylı şövalye Revision’ı referans verilerek aynı karakter farklı pozda aday olarak üretilir.
- [x] Referansla üretilen adayın Generation Record’u kullanılan referans Asset’ini ve Revision’ını gösterir; referans Revision değişmez.
- [x] Ayrı referans dosyasının hash’i, gerçek gönderilen referans ve yeni kaydın Source kimliği karşılaştırılır.

## Yerel uygulama ve doğrulama (7 Aralık 2026)

- Generation Composer mevcut Project'teki onaylı Revision'ları tek seçim olarak listeler, Revision kimliğini ve Rust tarafından doğrulanan PNG thumbnail'ini gösterir; seçim kaldırılabilir. TanStack Form yalnız `referenceRevisionId` gönderir. Dosya yolu ile referans seçilemez. oRPC/Zod, MessagePort ve ince napi-rs Buffer sınırı korunur.
- Rust `storage/project_files` kayıt/PNG'yi proje içinde doğrular, Asset/Revision/Source kimlikleri ve gerçek Revision SHA-256'ını çözer; `jobs` niyeti mevcut SQLite Job snapshot'ında sabitler. Her Attempt (retry dahil) aynı kayıt ve hash'i yeniden doğrular; değişmiş veya onaysız dosya gönderilmez. Önceki snapshot ve Record alanları geriye uyumlu kalır.
- App-server adaptörü doğrulanmış byte'ları Attempt scratch dizininde ayrı PNG olarak oluşturur, tek `localImage` girdisini ve poz prompt'unu gönderir. Önceki Revision/Record yazılmaz. Yeni Source/Result kimlikleri ve bağımsız Candidate kaydı atomik yayınlanır. V1 Generation Record'da `references` (istenen), `sentReferences` (gönderilen) ve `usedReferences` (doğrulanan) ayrı; sağlayıcı `inputImages` path ve SHA-256 metadata'sı eşleştiğinde doğrulanır. Bildirilen hash'ler/eşleşme `observedInputImages` olarak saklanır; bildirim yok, geçersiz veya eşleşmiyorsa kullanım null, açık boş bildirimde boş listedir. Geçici mutlak yollar geçmişe yazılmaz.
- Orijinal 32×32 onaylı Knight Revision fixture'ı `crates/core/tests/fixtures/approved-knight` altında. Rust entegrasyonu yanlış Revision ID ve değişmiş PNG'yi reddeder, yeni Candidate/Source ve referans geçmişini, değişmez Revision byte'larını ve tekrar açılışı sınar. Ortak TS/Rust sözleşme ve RTL testi seçim/kaldırmayı doğrular. Paketli macOS Electron sahte App-server testi gerçek `localImage` payload byte'larını ve hash'i, eşleşen/eksik/çelişen metadata'yı ve yeni Source kimliğini karşılaştırır.
- Doğrulama: `bun run verify`, `bun run package:smoke` ve `PACKAGED_SMOKE=1 bun x playwright test apps/desktop/tests/generation-jobs.e2e.test.ts` geçti. Gerçek provider kotası kullanılmadı; yalnız ilk ölçütün görsel kabulü açık. Açık opt-in ile `GAC_TEST_REAL_GENERATION=1 GAC_TEST_CODEX=/absolute/path/to/codex cargo test -p gameartcraft-core --test codex_generation real_codex_reference -- --ignored --exact --nocapture` gerçek PNG/Record/Journal kanıtını saklar. Aynı karakter ve yeni pozun görsel kabulü gerçek çıktı üzerinde kullanıcı incelemesi ister.

- Faz review düzeltmesi: yetenek listesi onaylı Revision ile referanslı üretimi mevcut, AI Edit'i henüz sunulmayan iş akışı olarak ayırır. Seçili Revision'ın doğrulanmış önizlemesi yüklenmeden veya önizleme hatasında buton ve form gönderimi engellenir (TanStack Query durumundan türetilir). Yeni kayıtlarda referans rolü `reference`, prompt konu bağımsızdır; eski `character` rolü ve kimlikleri değiştirilmeden kurtarılır. Kayıt okuma/kurtarma, sağlayıcının gözlenen girdi kanıtı ve kullanılan referans iddiasını karşılaştırır; metin işine referans iliştiren çelişkili kayıt reddedilir. Önizleme aynı doğrulanmış PNG byte'larının ölçülerini kullanır. Yerel RTL ve Rust fixture testleri yükleme/hata, obje referansı, eski kayıt uyumu ve çelişkili kayıt reddini sınar. `bun run verify`, `bun run package:smoke` ve son düzeltme üzerinde ilgili iki paketli Electron regresyon testi (generation jobs ve project reopen) geçti. Review düzeltmesi için gerçek sağlayıcı kotası tekrar kullanılmadı; görsel kabul kutusu bu yerel testlerle kapatılmadı.

[Phase Specification](../spec.md)
