# 03 — Close and Reopen a Project

**What to build:** Proje kimliği, klasördeki gerçek dosyalar ve üretim kayıtlarıyla yeniden kurulur; yeniden oluşturulabilir katalog veri kaynağının yerine geçmez.

**Blocked by:**

- [04.01 Create a Project in a Selected Folder](01-create-a-project-in-a-selected-folder.md) — yazma sahipliğiyle açılan yerel proje ve proje dosyaları.

**Status:** completed

- [x] Kapatılıp yeniden açılan projede manifest ve mevcut dosyalar erişilebilir kalır. Dolu proje sınamasında önceden kaydedilmiş görseller ve kayıtlar kullanılır.

**Yerel doğrulama (5 Aralık 2026, macOS arm64):** Rust geçici klasör entegrasyon sınamaları (7), oluşturulan projenin kapanıp taşınan klasörden aynı UUID ile açılmasını, önceden saklanmış iki geçerli PNG ve yanlarındaki v1 AI/yerel Generation Record'ların katalog olmadan kurtarılmasını, kökteki eski indeks/günlük dosyalarına dokunulmamasını, byte düzeyinde korunmayı ve açık oturumun kilidini bırakmasını doğruladı. Geçersiz/eksik manifest, desteklenmeyen sürüm, bozuk PNG, proje dışı yol, bilinmeyen alan ve değişmez Source kimliği için çelişen hash'ler yazmadan reddedildi. Ortak TS/Rust sözleşme örnekleri, renderer offline aç/kapat ve hata sonrası retry geçti. Gerçek unsigned Electron paketinde yalnız OS klasör seçicisi taklit edilerek klavye ile dolu proje açıldı, kapatıldı, taşındı, yeniden açıldı; kayıt ve PNG'ler karşılaştırıldı, Axe geçti. `bun run verify`, `bun run package:smoke`, `bun run test:packaged` (7 geçti, 1 dev-only atlandı), `bun run test:electron` (8/8), `bun run knip`, yerel migrations komutu ve workflow lint geçti. [Kalıcılık sınırı](../../../../tech-stack.md#yerel-veri-ve-arka-plan-işleri). Katalog/iş motoru henüz yoktur; hiçbir cihaz işi veya sağlayıcı çağrısı bu açma yolundan başlatılmaz, gerçek job-journal uzlaştırması sonraki ticket'a aittir. Fiziksel native dialog, Windows dizin kilidi, hosted CI ve imzalı dağıtım doğrulanmadı; gerçek AI çağrısı veya dağıtım yapılmadı.

**Review düzeltmesi (5 Aralık 2026):** Okunabilen ancak yazılamayan dizinde Open, geçici dosya oluşturma/silme denetimiyle `FOLDER_NOT_WRITABLE` döndürür; mevcut dosyalar değişmez. İzin düzeldikten sonra tekrar açılabilir. Rust ve ortak TS/Rust hata sözleşmesi ile renderer retry doğrulandı. Geçerli fakat sınırı aşan JSON ve PNG ölçüsü reddedildi; decoder çıktı/memory bütçeleri decode öncesinde uygulanır. Current/Close mutex beklemesi native AsyncTask'a taşındı; paketlenmiş addon üzerinde paralel Open/Current, Promise dönüşü, event-loop tick ve Close smoke doğrulandı. 04.02 gerçek süreç deneyleri başarılı dolu Open ve kilidin Close'a kadar tutulması ile genişletildi. Son doğrulama: `bun run verify` (57 Vitest testi, tüm Rust ve report testleri), `bun run package:smoke`, `bun run test:packaged` (7 geçti, 1 dev-only atlandı), `bun run test:electron` (8/8), yerel migrations (6 create, 1 contract, 12 reopen), `bun run knip` ve `bun run workflow:lint` geçti. Hosted CI, Windows kilidi ve fiziksel native dialog doğrulanmadı; gerçek AI çağrısı ve dağıtım yapılmadı.

**Kullanıcı geri bildirimi (5 Aralık 2026):** Klasör seçilmeden pasif kalan Open Project, doğrudan native klasör seçiciyi açacak şekilde düzeltildi; seçici iptalinde proje açılmaz. Mevcut seçim ve Retry akışı korundu. Arayüz, manifestin bulunduğu klasörün seçileceğini açıklar. Regresyon testi düzeltmeden önce başarısız, sonra başarılı; `bun run verify`, `bun run package:smoke` ve `bun run test:packaged` (7 geçti, 1 dev-only atlandı) başarılı.

**Fiziksel macOS doğrulaması (5 Aralık 2026):** Gerçek klasör seçiciyle oluşturulan boş Project kapatılıp doğrudan Open Project ile tekrar açıldı. İkinci ayrı Project ve daha önce oluşturulmuş Project de açıldı; seçici iptali oturum açmadı. Mevcut manifest değişmedi. Dolu Project, süreç devri ve çökme koşulları paketlenmiş otomasyon testinde tekrar geçti.

[Phase Specification](../spec.md)
