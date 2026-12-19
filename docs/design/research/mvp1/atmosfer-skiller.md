# Görsel tur · 40 skill’in uygulama kaydı

[Görsel rapor](atmosfer.md) · [Kurulum ve ilk tur](skill-kaydi.md) · [Denemeler](karsilastirma.html)

Her yerel yönergeyi bu görsel soruya göre yeniden değerlendirdim. “Deney” gerçek Electron veya piksel ölçümü, “inceleme” yöntemin tasarım değerlendirmesi, “sınırlı” yalnız ilgili adım, “dışı” uygun olmayan çalışma anlamında. Satırlar 40 bağımsız uygulama koşusu anlamına gelmez. Aynı ekranların farklı sorular için yeniden kullanıldığı yerler var.

| Skill | Tür | Bu turdaki katkı |
|---|---|---|
| better-interface | İnceleme | Genel atmosfer ile eyleme dönük sorunu ayırdım. Alfa kanıtı, renk tonu tercihinden önce geliyor. |
| better-colors | Deney | ICC dönüşümü sonrası üç zemini ve yarı saydam beyazı okudum. Export koyu düğmesi de gerçek matından ayrı. |
| better-typography | Deney | Dört satırdaki 54/89 taşmasını, 100/100 dönüşünü ve metin stil birleşimlerini ölçtüm. |
| better-layout | Deney | İlk varlıkla gri azalırken en büyük boş alan büyüdü. Kart ve raf ilişkisi ayrı ayar gerektiriyor. |
| better-accessibility | Deney | Kısa ekranda çevrimdışı notunu kaybettiren kutuyu eledim. G’de araçlar ve not için mevcut düzen korunuyor. Ekran okuyucu sınanmadı. |
| better-writing | İnceleme | İçe aktarmanın geçici sonucunda iki kimliğin yerini tek dosya ve kayıt cümlesinin almasını önerdim. |
| better-motion | İnceleme | 1000 ms bir sayfa bekleme süresi. 120 ms geçiş belirteciyle aynı kural uygulanmamalı. |
| better-ui | Deney | 5 × 5 açık merkez sayısını karşılaştırdım. Geniş beyaz seçim yüzeylerinin etkisini ince yazıdan ayırdım. |
| state-machine | Sınırlı | İlk boş, filtre boş, ilk sonuç, devam eden iş ve tamamlanmış durumların çizim haklarını ayırdım. Yeni bağımsız durum sayfası kurulmadı. |
| break | Deney | Tam saydam şeritle aynı renkte opak şeridi ayrı yerlerde kullandım. Tek renk üstünde alfa ayırt edilemiyor. |
| variant | Deney | A’da ton, B’de odak, C’de nesne, G’de yapının korunması sınandı. Seçim ürün dışı karşılaştırma sayfasında. |
| explain-interface | İnceleme | Sol navigasyon, yerel araçlar ve sağ detayın ayrı görünürlük kurallarını gerçek ölçülerle ayırdım. |
| build-design | Sınırlı | Mevcut koyu tema, Mitr, mono ve proje kutusunu esas aldım. Paper’a yeni kalıcı ekran çizmedim. |
| interface-review | Sınırlı | Ürün diff’i yok. Deneme farklarında C’nin kısa ekranda notu itmesi ve D’nin panel taşması incelendi. |
| viewport-audit | Deney | 760, 1100, 1440 ve 1920 genişliklerinde boş kompozisyonu ölçtüm. Telefon ve tüm ara genişlikler kapsam dışı. |
| upskill | Sınırlı | Renk incelemelerinde gömülü profil ile ham kanalın karıştırılmaması gerektiğini belgeledim. Skill dosyasına yazmadım. |
| afk | Sınırlı | En ucuz karşı tezi, tek gri basamağını değiştirmeyi denedim. Uzun süreli özerk geliştirme veya yeni dal açılmadı. |
| ask-emil | İnceleme | Önce sık okunan formu, sonra seyrek görünen kutuyu ele aldım. Görsel müdahaleyi kullanım sıklığıyla sınırladım. |
| emil-design-eng | İnceleme | Kullanıcının her satırda yeniden hedef aramaması için eylem satırını sabit tutmayı önerdim. |
| apple-design | İnceleme | Mat seçiminin etkilediği alanı küçük ve büyük görünümde eşleştirdim. Aynı seçimden iki farklı görsel yanıt çıkıyor. |
| animate | Sınırlı | Proje kutusunun statik hâlini denedim. Hareket ihtiyacını göstermeyen durumda animasyon üretmedim. |
| animation-vocabulary | İnceleme | Otomatik ilerleme, görsel geçiş ve metin alanının yeniden yerleşmesini ayrı adlandırdım. |
| animation-performance | Sınırlı | Geniş yüzeye hareketli doku eklememeyi önerdim. Kare süresi veya GPU kazancı ölçülmedi. |
| find-animation-opportunities | İnceleme | Yalnız içe aktarılan görselin editörde bulunmasını kolaylaştıran bir devamlılık ipucu araştırmaya değer. |
| choreograph | İnceleme | Tarifte hedef değiştiğinde başlık ve çerçeve birlikte güncellenmeli. Sırayla beliren ayarlar menüsü gereksiz. |
| review-animations | Sınırlı | 1000 ms zamanlayıcıyı kodda kontrol ettim. Statik kayıtlarla hareket akıcılığına puan vermedim. |
| improve-animations | Sınırlı | Import’ta okunması gereken bilgiyi kalıcı yere taşıma önerisi geliştirdim. Zamanı uzatmayı eledim. |
| remove-animations | İnceleme | Boş sahnede devamlı parıltı ve dönen marka nesnesini gerekçesiz buldum. Var olan ilerleme sinyalini korudum. |
| interrupt-ui | Sınırlı | Arka arkaya dört mat seçimi sonrası alt örnek sabit kaldı. Bu durum veri kapsamından geliyor. Hızlı animasyon kesme deneyi yapılmadı. |
| fix-layout-shift | Deney | G ile mevcut ekranın üç pencere boyunda sidebar ve toolbar koordinatları aynı. Bu zaman bazlı CLS sonucu değil. |
| gestures | İnceleme | Dikey yeniden boyutlandırma mevcut. Okunur başlangıç boyunu manuel sürüklemeye bağımlı bırakmamak gerekiyor. |
| break-ui | Deney | 8192 karakterlik alanda 131 karakter ve dört açık satır ilk satırı gizledi. Uzun uç veri gerekmiyor. |
| prototype | Deney | D’nin 122 px taşmasını E’de 5 px’e düşürdüm. Karşılaştırma hem başarılı hem sorunlu hâli koruyor. |
| pick-ui-library | İnceleme | Var olan textarea, button ve CSS denemeler için yeterli. Yeni görsel kütüphane gereksinimi bulunmadı. |
| ask-sonner | Sınırlı | Import’ta zaten kalıcı kaydı olan geçişe ikinci bir geçici bildirim önermedim. Sonner kurulmadı. |
| learn-taste | Sınırlı | Sidebar sorusunun ardından mevcut yapıyı aynen koruyan kontrol oluşturdum. Kullanıcıya renk veya çizim tercihi atfetmedim. |
| animate-expo | Dışı | Electron’da Expo hareket ve yerel ekran geçişleri bulunmuyor. |
| mobile-native | Dışı | 760 px pencere bir masaüstü düzeni. Telefon safe area kurallarını aktarmadım. |
| write-swift | Dışı | İncelenen görüntü React ve Chromium’da. SwiftUI tipografi veya pencere kodu değiştirilmedi. |
| design-taste-frontend | İnceleme | Kimlik için uygulamanın içindeki kutu, kamera ve rafı kullandım. Tanıtım sayfası ölçeğini üretim alanına taşımadım. |
