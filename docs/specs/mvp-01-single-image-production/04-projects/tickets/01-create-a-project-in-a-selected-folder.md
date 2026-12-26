# 01 — Create a Project in a Selected Folder

**What to build:** Kullanıcı örneğin ~/Games/Ormanci/art/ klasörünü seçebilir; ilk manifest ve proje dosyaları, seçilen klasör için yazma sahipliği alındıktan sonra oluşturulur.

**Blocked by:**

- [03.04 Desktop Walking Skeleton](../../03-codex-connection/tickets/04-desktop-walking-skeleton.md) — klasör seçimini ve yerel proje işlemini çalıştıracak masaüstü uygulaması.

**Status:** completed

- [x] Proje, yapısı bozulmadan mevcut veya yeni seçilen klasörde oluşur.
- [x] “Ormancı Platformer” projesi seçilen `art` klasöründe oluşturulur; küçük proje manifesti bu klasörde görünür.
- [x] Klasörde önceden bulunan dosyalar değişmez.
- [x] İlk proje dosyası yazılmadan önce sahiplik alınır. Bu ilk edinme yolunun eşzamanlı süreç ve çökme denemeleri 04.02’de yürütülür.

**Yerel doğrulama (5 Aralık 2026, macOS arm64):** Rust geçici klasör testleri (6) mevcut/içi dolu ve yeni/içi boş seçili klasörleri, v1 manifesti, önceden var olan dosya ve manifestin korunmasını, ilk yazmadan önce kilit engelini ve etkin sahibi doğruladı. Ortak TS/Rust sözleşme fixture’ları ve oRPC hata eşlemesi geçti; renderer testi ağ durumu offline iken oluşturmayı, seçici iptalini ve engel sonrası yeniden denemeyi doğruladı. Gerçek unsigned Electron paketinde yalnız OS klasör seçicisi taklit edilerek klavyeyle seçim ve oluşturma, `art/gameartcraft.json`, korunmuş dosya ve Axe doğrulandı. `bun run verify`, `bun run package:smoke`, `bun run test:packaged` (4/4, dev-only test atlandı), `bun run test:electron` (5/5) ve workflow lint geçti. [Sahiplik mekanizması ve deney](../../../../tech-stack.md#yerel-veri-ve-arka-plan-işleri). Fiziksel native sistem diyaloğu, Windows dizin kilidi ve hosted CI doğrulanmadı; üretim yolu iki süreç/bırakma/çökme 04.02, açma/kapatma 04.03 kapsamındadır. Gerçek AI çağrısı veya dağıtım yapılmadı.

**Review düzeltmesi (5 Aralık 2026):** Mevcut `assets/` altındaki geçerli Generation Record/PNG çiftleri manifest yayınlanmadan doğrulanır ve ilk Project'e dahil edilir; Close/Open aynı sonuçları kurtarır. Geçersiz önceden var olan kayıt manifest yayınlanmadan reddedilir ve mevcut dosya korunur. Rust entegrasyon sınamaları her iki durumu doğruladı. Mevcut dosya çakışması davranışı değişmedi.

**Fiziksel macOS doğrulaması (5 Aralık 2026):** Gerçek native klasör seçicisiyle mevcut dosyalı geçici bir klasörde ve Downloads altındaki iki ayrı deneme klasöründe Project oluşturuldu; iki manifestin kimlikleri farklı, mevcut dosya ve önceden var olan manifest baytları aynı kaldı. Bir proje klasörüne ikinci Create isteği reddedildi; Open Project ile ilk Project açıldı. Arayüz açıklaması her Project için ayrı klasör gerektiğini ve çakışma halinde Open Project kullanılabileceğini belirtir.


**Paper 01 entegrasyonu (11 Aralık 2026):** Başlatıcı ve Create formu ayrı kullanıcı durumları; native seçim iptalinde dosya yazılmaz. Salt okunur klasör incelemesi gerçek üst düzey girdi sayısını ve manifest adını gösterir, kilit edinmez. Mevcut dosyalar ve manifest yazımı aynı Rust owner tarafından yönetilir. Core klasör inceleme, React form ve gerçek paketli Electron Create testleri geçti.

**Windows yerel doğrulama (26 Aralık 2026, NTFS):** Derlenmiş Electron uygulaması, çevrimdışı oturumda seçilen klasörde manifesti oluşturdu, mevcut dosyayı korudu ve PNG içe aktardı. İkinci pencere, ilk süreç sahipliği bırakana kadar yazamadı ve sonra aynı projeyi açtı. Otomasyonda native klasör ve PNG seçicilerine geçici yollar verildi.

[Phase Specification](../spec.md)
