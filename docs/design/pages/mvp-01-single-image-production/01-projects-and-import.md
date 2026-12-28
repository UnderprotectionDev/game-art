# 01 · Projects & Import

Ortak: [DS](../design-system.md) · [Shell](00-shared-shell.md) · [Durumlar](10-shared-dialogs-and-states.md).

**Yüzey sınırı:** 01.1 proje başlatıcı, 01.2 aynı açma/oluşturma akışının form ve hata varyantlarıdır. 01.3, açık projedeki Import PNG eyleminin yerel dosya seçimi ve içe alma yüzeyidir; sonucu ayrı bir görüntü editörü icat etmeden 06 açar.

| Ekran | Ne çizilir |
| --- | --- |
| 01.1 · Open or create | Proje yok, Create/Open |
| 01.2 · Create/Open project | Ad, native klasör seçimi, sahiplik |
| 01.3 · Import PNG | Tek dosya, yerel Source, Candidate |

## 01.1 · Open or create

**Artboard’lar**

- [x] `01.1 · Open or create · First launch · 1440`
- [x] `01.1 · Open or create · Offline · 1440`

### İçerik ve eylemler

Create Project / Open Project; yerel klasör modeli kısa açıklama; [AI Connection](02-ai-connection.md) durum özeti ve erişim. Sign in gerekmeden proje açılabilir. Son açılan proje listesi zorunlu MVP davranışı değildir; Paper'da gerekirse sadece navigasyon önerisi olarak tartışılır. Ayrı hesap, bulut workspace veya dosya senkronizasyonu yok.

### Durumlar

- İlk açılış/proje yok, çevrimdışı, seçici iptali; yerel işlem hataları 01.2.

**İlgili ticket’lar:** [04.01](../../../specs/mvp-01-single-image-production/04-projects/tickets/01-create-a-project-in-a-selected-folder.md)

## 01.2 · Create/Open project

**Artboard’lar**

- [x] `01.2 · Project folder · Create with existing folder · 1440`
- [x] `01.2 · Project folder · Opening and checking ownership · 1440`
- [x] `01.2 · Project folder · Write ownership blocked · 1440`
- [x] `01.2 · Project folder · Reopened · 1440`

### İçerik ve eylemler

Project adı, klasör seçimi ve seçilen tam yol; native klasör seçiciyle mevcut/yeni klasör seçilebilir. Create öncesinde mevcut dosyaların korunacağı açıklanır. Open mevcut manifesti okur; yeniden oluşturmaz. Seçili klasör yokken Open Project etkin kalır ve native klasör seçiciyi açar; kullanıcı manifest dosyasını değil, gameartcraft.json içeren klasörü seçer. Seçici iptali nötrdür. Açma/create pending, sahiplik kontrolü ve başarı route'u [Library](08-library-and-asset-detail.md). Show in Finder ortak sistem eylemi; manifesto/proje kayıtları gerçek klasördedir.

### Durumlar

- Geçersiz ad/yol, seçici iptali (nötr), erişilemeyen klasör, geçersiz manifest, yazma izni yok, başka süreç sahibi ayrı.
- Yazma engeli: tam Project/yol, mevcut kullanım açıklaması, diğer süreci güvenle kapatıp Retry veya Choose another folder; force unlock veya ikinci AI isteği yok. Güvenli sahiplik devrini core doğrular.
- Yeniden açılışta manifest, yerel görüntü ve kayıt korunur; katalog yeniden kuruluyorsa 08.1; iş uzlaştırması 05.4. Başka cihazda eski pending işler otomatik devam etmez.
- Close Project / uygulama kapanışı sırasında açık iş veya kayıt modeli uyarıyı gerektiriyorsa henüz kalıcılaşmamış değişiklik varsa ilgili [10.3](10-shared-dialogs-and-states.md#103--confirmation-ve-kapanış) çerçevesi; tamamlanmış çıktı kaybolmaz.

**İlgili ticket’lar:** [04.01](../../../specs/mvp-01-single-image-production/04-projects/tickets/01-create-a-project-in-a-selected-folder.md) · [04.02](../../../specs/mvp-01-single-image-production/04-projects/tickets/02-enforce-single-writer-ownership.md) · [04.03](../../../specs/mvp-01-single-image-production/04-projects/tickets/03-close-and-reopen-a-project.md)

**Spec:** [04-projects](../../../specs/mvp-01-single-image-production/04-projects/spec.md) · [05-jobs](../../../specs/mvp-01-single-image-production/05-generation-jobs/spec.md).

## 01.3 · Import PNG

**Artboard’lar**

- [x] `01.3 · Import PNG · File selected · 1440`
- [x] `01.3 · Import PNG · Imported candidate offline · 1440`
- [x] `01.3 · Import PNG · Invalid PNG or copy failed · 1440`

### İçerik ve eylemler

Library/Project içinden Import PNG → native tek dosya seçimi. Seçili yol, önizleme ve decode edilmiş gerçek ölçü; yerel düzenleme için Pixel art/HD ve **Sprite size** seçimi: 16, 32, 64, 128, Custom, Source size. Kaynaktan küçük olmayan hazır ölçü gösterilmez; seçilen gerçek ölçü başlığın yanında, sonraki adım düğmelerin altında yazar. Custom, genişlik ve yükseklik alanlarını açar; geçersiz ölçü izin verilen aralığı söyler. Native seçim yazmaz; gerçek çözülmüş PNG önizlemesi ve açıklanan ayarlarla **Import and edit** onayı gerekir. Core, yayımlayacağı byte’ları önizleme hash’iyle doğrular. Import, dış dosyaya yazmadan iç kopyayı Source yapar ve onay bekleyen Candidate oluşturur; başarıda Editor açılır. Dış yol ve iç Source ayrı, Candidate ID ve ölçü [DS.7](../design-system.md#ds7--domain-identity--status-components) ile uyumlu.

Mevcut MVP Library yerleşiminde **Import PNG** birincil üst eylemdir ve uzun Candidate/Revision listelerinde kaydırırken erişilebilir kalır. Başarılı import, yalnız yeni Candidate'ın editörünü açar; diğer Candidate ve Revision editörleri mount edilmez. Original Source solda, seçili araç sağda; Background & alpha ilk araçtır, Pixel grid ve Palette & color ayrı sekmelerdir. Kimlikler ve dosya yolları Source details açılır bölümündedir. Back to candidates kompakt thumbnail galerisine döner; yeni Candidate ilk sıradadır. Dosya seçicisi iptali veya hata yeni Candidate oluşturmaz. Aynı PNG projede varsa ayarların yerinde **Already in this project** plakası durur: açılacak sonucu adıyla yazan eylem (Open C-1234 · 64×64) birincil, Import again ikincil, Cancel sessiz eylemdir. Export inspection ayrı sekmedir; Import ile karıştırılmaz.

### Durumlar

- Geçerli PNG, bozuk/eksik/PNG olmayan dosya, erişim/kopya hatası, kullanıcı iptali. Başarısız içe alımda sahte aday yok; seçili yol korunabilir.
- Offline tam etkin, Job/Slot/Attempt oluşturmaz. Dış dosya yeniden açılışta yoksa iç Source kullanılabilir, hata olarak kilitlenmez. İç Source gerçekten yoksa ayrı medya hatası.
- Klasör/ZIP/toplu import, harici dosya izleme ve arşiv bağlantısı yok.

**İlgili ticket’lar:** [07.01](../../../specs/mvp-01-single-image-production/07-png-import/tickets/01-single-png-import.md) · [21.01](../../../specs/mvp-01-single-image-production/21-offline-local-work/tickets/01-complete-the-local-workflow-offline.md)

**Spec:** [07-png-import](../../../specs/mvp-01-single-image-production/07-png-import/spec.md) · [21-offline](../../../specs/mvp-01-single-image-production/21-offline-local-work/spec.md).


## Uygulama entegrasyon notu (11 Aralık 2026)

Paper 01 artboard'ları üç bağlantılı yüzey olarak uygulandı. Native macOS pencere kontrolleri Electron'a ait; kabuk, Project switcher ve durum çubuğu aynı core Project oturumundan besleniyor. Project kapatılıp başka klasör açılması sahiplik ve iş kapanışı sözleşmesini korur. Seçilen klasörün üst düzey girdileri ve varsa okunabilir manifest adı gerçek salt okunur core verisidir. Dekoratif diorama, dosya kutusu ve fotoğraf araçları mevcut tasarım varlıklarıdır; ürün Source'u/Asset'i değildir.

PNG seçiminden sonra salt okunur doğrulanmış önizleme, gerçek dosya yolu/ölçü/byte bilgisi ve açık onay vardır. Copy Failed durumunda aynı seçim tekrar denenebilir; dosya değişmişse yeni önizleme/onay gerekir. Pure Import özgün ölçüde ve değişmez Source olarak kalır; mod, sprite ölçüsü ve dosya adı kayıtta saklanır ve yeniden açılışta korunur. Pixel-grid hedefi mevcut 1–128 px sözleşmesine bağlıdır, özgün ölçüde çalışma ayrıca mümkündür. HD özgün ölçüyü kullanır, grid/Palette Lock uygulanmaz; 20.01 HD hedef yeniden boyutlandırması henüz uygulanmaz.

Library açıldığında gerçek onaylı Asset'ler, imported Candidate'lar ve önceki Revision'lar ayrılır. Shelves / Crates / List, filtre ve fiziksel klasör erişimi mevcut verilere bağlıdır. Henüz mevcut olmayan tag/tematik Shelf, export receipt ve HD yeniden boyutlandırma özellikleri 17/18/20 ticket'larının kapsamındadır; Paper örneğindeki sahte sayılar, varlıklar ve durumlar uygulamaya taşınmadı. Mevcut Generation, Jobs, Art Direction, AI Connection, yerel düzenleme, onay ve export dosyası inceleme işlevleri korunur.

**Sürükle-bırak (25 Aralık 2026).** Açık projede pencereye bırakılan tek PNG aynı Import ekranını açar. Sürükleme sırasında pencere **Drop to import** yazar. Birden çok dosya veya başka tür içe alınmaz ve nedeni söylenir.

**Son projeler (25 Aralık 2026).** Başlangıç ekranı ve Project switcher son açılan projeleri en yeni üstte listeler; tek tıkla açılır. Klasörü şu an bulunamayan proje listede kalır ve öyle işaretlenir (bağlı olmayan disk olabilir). Listeden kaldırma yalnız kaydı siler. Create project formunda eksik ad ve klasör birlikte gösterilir.
