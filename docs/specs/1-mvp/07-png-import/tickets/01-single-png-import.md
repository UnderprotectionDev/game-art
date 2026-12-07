# 01 — Single PNG Import

**What to build:** Kullanıcı harici bir PNG'yi yerel düzenleme için projeye alır; özgün dosyaya dokunulmaz ve içe alınan kaynak dış dosya taşınsa da projede kalır.

**Blocked by:**

- [04.01 Create a Project in a Selected Folder](../../04-projects/tickets/01-create-a-project-in-a-selected-folder.md) — yazma sahipliğiyle açılan yerel proje ve proje dosyaları.
- [04.03 Close and Reopen a Project](../../04-projects/tickets/03-close-and-reopen-a-project.md) — içe alınan Source’un yeniden açılmış projede okunması.

**Status:** completed

- [x] Harici PNG çevrimdışı projeye alınır.
- [x] Dış dosya taşındıktan sonra proje yeniden açılır. İçe alınan PNG değişmez Source olarak okunur ve ona bağlı Candidate onay bekler.

**Yerel doğrulama (7 Aralık 2026, macOS arm64):** Rust `png_import` entegrasyon testleri (2/2), dış PNG'nin byte'ları ve SHA-256'sı değişmeden ayrı iç Source olarak kopyalandığını; ayrı Source/Candidate kimlikleri ve v1 `kind: import` kaydı oluşturulduğunu; Asset/Revision, AI Job/Slot/Attempt ve yerel düzenleme kaydı oluşturulmadığını doğruladı. Dış dosya taşındıktan sonra yeni Project oturumunda aynı kimlikler, kayıt ve iç PNG byte'ları okundu; Candidate onay bekliyor. Eksik, PNG olmayan veya kesilmiş PNG, yanlış Project kimliği, kapalı Project ve `assets` yolu başka bir dosyayla dolu hedef hata ile döndü, mevcut dosyalar değişmedi. Ortak TS/Rust sözleşme örnekleri ve renderer sahte oRPC istemcisiyle offline import, iptal, hata ve yeniden açma testleri (3/3) geçti.

Unsigned macOS paketinde gerçek Main → preload → utility process → Rust addon yolu ile yalnız native seçici taklit edildi. Chromium offline iken klavyeyle PNG seçildi, geçersiz PNG reddedildi ve iptalde aday oluşmadı; geçerli 2×2 PNG içe alındı. Project kapatıldı, dış dosya taşındı ve Project yeniden açıldığında aynı Candidate kimliği, onay bekleyen durumu ve gerçek Source önizlemesi görüldü; iç dosya ve kayıt byte'ları aynı kaldı. Job listesi boştu, sahte Codex binary çağrılmadı. Axe denetimi geçti. `bun run verify` (95 Vitest + 25 report testi, Rust workspace testleri ve clippy), `bun run package:smoke`, `bun run test:packaged` (10 geçti, 1 dev-only atlandı), `bun run test:electron` (11/11; son React key düzeltmesi öncesi), `bun run knip`, yerel migrations komutu ve workflow lint başarılı.

**Sınır:** 01.3'teki native tek dosya seçimi doğrudan Import onayıdır; dış yol, iç Source yolu, gerçek ölçü ve önizleme sonuç kartında ayrı gösterilir. Editor, yayından önce ölçü/önizleme varyantı ve Pixel art/HD/Target Size önerileri bu dilimde uygulanmaz; ilgili editör ticket'ları beklenir. Fiziksel dosya seçici, işletim sistemi düzeyinde internet kesintisi, imzalı dağıtım, Windows ve gerçek AI çağrısı doğrulanmadı (gerçek AI çağrısı/dağıtım yapılmadı).

[Phase Specification](../spec.md)
