# 02 — Enforce Single-Writer Ownership

**What to build:** Yeni bir süreç yazma yetkisi alamadığında kayıt, revizyon ya da sağlayıcı işi oluşturmadan açıklanabilir şekilde durur; çökmeden sonraki güvenli sahiplik devri sınanır.

**Blocked by:**

- [04.01 Create a Project in a Selected Folder](01-create-a-project-in-a-selected-folder.md) — yazma sahipliğiyle açılan yerel proje ve proje dosyaları.

**Status:** completed

- [x] İkinci yazan süreç yazma izni alamaz, mevcut veri bozulmaz ve engel kullanıcıya açıklanır.
- [x] İki gerçek süreçle sınanır. İlk sahip güvenle bıraktığında veya çöktüğünde yeni süreç yazma sahipliğini alabilir.

**Yerel doğrulama (5 Aralık 2026, macOS arm64):** İki gerçek Rust süreci aynı klasörde (canonical ve symlink yoluyla) eşzamanlı proje oluşturmaya çalıştı; birinin yazıp sahipliği tuttuğu, diğerinin `OWNERSHIP_BLOCKED` aldığı, normal çıkış ve SIGKILL sonrası ikinci sürecin kilidi yeniden alıp mevcut manifest nedeniyle `PROJECT_EXISTS` ile durduğu görüldü. İki bağımsız Electron örneğiyle aynı gerçek native yol, kullanıcıya açıklama, seçili yol, klavyeyle Retry ve Choose another folder seçeneği, uygulama kapanışı ve utility process SIGKILL doğrulandı. Manifest, mevcut görsel ve kayıt dosyaları byte düzeyinde ve klasör girdileri korundu. `bun run verify`, `bun run package:smoke`, `bun run test:packaged` (6 geçti, 1 dev-only atlandı), `bun run test:electron` (7/7) ve workflow lint geçti. [Mekanizma ve deney sınırları](../../../../tech-stack.md#yerel-veri-ve-arka-plan-işleri). Mevcut projeyi başarıyla açıp sahipliği tutma 04.03 kapsamındadır. Job/Revision/Source yazma ve gerçek sağlayıcı işlemleri bu fazda yoktur; bunların yaşam döngüsü, Windows dizin kilidi ve hosted CI doğrulanmadı. Gerçek AI çağrısı veya dağıtım yapılmadı.

**Review düzeltmesi (5 Aralık 2026):** Dolu fixture ile aynı yarış, normal bırakma ve SIGKILL deneyleri gerçek bağımsız Rust süreçleri ve Electron örneklerinde genişletildi. Bekleyen süreç yalnız `PROJECT_EXISTS` sonucunu değil, başarılı Open ile aynı Project'i ve iki sonucu elde etti. Üçüncü bağımsız süreç bu sahip Close yapana kadar engellendi, ardından açabildi. Manifest, PNG'ler, kayıtlar ve mevcut klasör girdileri korundu.

**PR #11 CI düzeltmesi:** macOS paralel job recovery testlerinde, eşzamanlı alt süreç başlatılırken miras alınan dizin tanıtıcısı kilidin bırakılmasını geciktirebiliyordu. Rust `projects` mevcut OS kilidini son sahiplik lease’i bırakıldığında açıkça çözer; aktif lease varken ikinci yazan engellenir. Tanıtıcı kopyasıyla deterministik regresyon testi düzeltme öncesi başarısız, sonrası başarılı; 50 paralel job recovery suite çalıştırması ve `bun run verify` başarılı.


**Paper 01 entegrasyonu (11 Aralık 2026):** Açma bekleme ve sahiplik engeli gerçek mutation/core sonucundan türetilir; başlatıcı, üst Project switcher ve alt durum çubuğu henüz alınmamış sahipliği writable göstermez. İki bağımsız Electron örneğiyle gerçek OS kilidi, Retry, normal kapanış ve worker çökmesi sonrası güvenli devir tekrar geçti.

[Phase Specification](../spec.md)
