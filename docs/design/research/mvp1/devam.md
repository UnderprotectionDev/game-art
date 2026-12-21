# İkinci inceleme · Bir pikseli değiştirip teslim edene kadar

19 Aralık 2026 · MVP 1 · f353a1b1 · [Ana rapor](README.md) · [Ölçümler](gecis/olcek.csv) · [Piksel çıktısı](gecis/piksel.txt) · [Opus’un deneyler öncesindeki itirazları](opus-gecis.md)

**İlk rapordaki önceliğimi değiştiriyorum.** Kullanıcının hangi görüntüyü onaylayacağını açıkça göstermek hâlâ kritik. Ancak onaya gelmeden önce, iki değişiklikten birinin habersiz kaybolabildiğini doğruladım. Önce taslağın korunmasını ve görselin doğru ölçüde gösterilmesini ele alırdım. Bu ikisi sanatçının görüntüye bakarak karar verebilmesinin temeli.

## Programı nasıl okudum?

[Ürün senaryosunda](../../../prd/mvp-01-single-image-production.md) geliştirici tek bir görseli birkaç ayrı ölçüte göre değerlendiriyor. Kılıç ucu küçük boyutta seçiliyor mu? Kenar gerçekten şeffaf mı? Yerel düzeltme AI ile üretilmiş aslı koruyor mu? Son PNG doğru sürüm mü? Bu turda aynı nesneyi izleyebilmek için beş katmanı ayırdım.

| Katman | Bugünkü davranış | Tasarımın yanıtlaması gereken soru |
|---|---|---|
| Source ve onaylı Revision | Asıl girdi ve onaylı kayıt korunuyor | Neyi açtım? |
| Candidate | Yerel işlem yeni kayıt üretebiliyor | Hangi sonucun üzerinden devam ediyorum? |
| Araç taslağı | Eraser ve Variant ayrı ayrı bellekte kalabiliyor | Henüz kaydetmediğim hangi değişiklikler var? |
| Görünüm | Araç, zoom, karşılaştırma ve ekran yoğunluğu gösterimi etkiliyor | Yaptığım iş mi değişti, ona nasıl baktığım mı? |
| Teslim | Yazma anının makbuzu ile tekrar açılan dosya farklı olabiliyor | Oyuna şu anda hangi dosya gidecek? |

Bu ayrımı [editörün bileşiminden](../../../../apps/desktop/src/renderer/features/editor/ui/workspace/editor-workspace.tsx#L45), [durum deposundan](../../../../apps/desktop/src/renderer/features/editor/store/editor-store.ts#L72), [uygulama kabuğundan](../../../../apps/desktop/src/renderer/main.tsx#L397) ve [teslim akışından](../../../../apps/desktop/src/renderer/features/exports/ui/export-flow.ts#L87) çıkardım. Sonra hata arama ve tasarım skill’lerini bu geçişlere uyguladım.

**Yöntem.** Arka planda derlenmiş Electron, geçici projeler, sahte AI bağlantısı. Ana koşuda 22, iki taslağı birlikte sınayan iki ek koşuda 2 + 2 deney tamamlandı. Bazı deneyler aynı yolu farklı ölçümle tekrar ediyor. 26 koşunun tamamlanması ürünün hatasız olduğu anlamına gelmiyor. Ölçümler görünen kontrolleri, iletişim kutularını, dosya listesini ve gerektiğinde kaydedilmiş PNG’yi kapsıyor. Piksel değerleri dosyadan çözülüp Canvas ile okundu. Yarı saydam kırmızıdaki 191/192 farkından renk kaybı sonucu çıkarmadım. İnsan katılımcı, gerçek AI gönderimi, fiziksel monitörler arası geçiş veya çökme deneyi yok.

## 1 · İki taslak varken kaydedileni işlem sırası belirliyor

**Doğrulandı.** Onaylı 3 × 2 Red potion R1 üzerinde iki ayrı piksele dokundum. Eraser ile sol üstü sildim. Variant ile yarı saydam kırmızıyı maviye eşledim. Library kırıntısına tıklayıp sunulan kaydetme eylemini seçtim. Yeni bir projede sırayı ters çevirdim.

| Sıra | Çıkışta anlatılan | Yeni PNG’de (0,0) | Yeni PNG’de (1,1) |
|---|---|---|---|
| [Silgi → renk](gecis/order-normal-03.png) | [Yalnız 1 silgi hareketi](gecis/order-normal-04.png) | Şeffaf, alfa 0 | Kırmızı, alfa 128 |
| [Renk → silgi](gecis/order-reverse-03.png) | [Yalnız 1 renk eşlemesi](gecis/order-reverse-04.png) | Koyu kırmızı, alfa 255 | Mavi, alfa 128 |

Her seferinde yalnız bir yeni sonuç oluştu. İlk değişiklik kaydedildi, ekranda en son çalıştığım değişiklik için ikinci bir karar sunulmadı. [Discard draft](gecis/both-discardBoth-05.png) yolunda da tek soru sonrası Library açıldı. Onaylı kayıt dosyası bayt düzeyinde aynı kaldı. [Ham değerlerde](gecis/piksel.txt) normal ve reverse satırları tablodaki sırayı izliyor.

**Neden?** [markDraft](../../../../apps/desktop/src/renderer/features/editor/store/editor-store.ts#L83) araçları sıraya ekliyor. [useLeaveRequest](../../../../apps/desktop/src/renderer/features/editor/ui/workspace/draft-guard.ts#L19) yalnız ilkine izin veriyor. [Silgi](../../../../apps/desktop/src/renderer/features/editor/ui/workspace/eraser-tool.tsx#L881) ve [Variant](../../../../apps/desktop/src/renderer/features/editor/ui/workspace/variant-tool.tsx#L1087) kendi taslaklarını anlatıyor. Kullanıcı gördüğü son önizlemeyi kaydettiğini düşünebilir. Bu son cümle davranış hipotezi.

**Karar.** İki taslağı otomatik birleştirmeyin. Bir renk eşlemesinin silinen piksellere de uygulanması işlem sırasına göre değişebilir. Mevcut yapıda iki araç aynı kayıtlı girdiden ayrı sonuçlar hazırlıyor. En düşük riskli ilk çözüm, ikinci aracın ilk değişikliğinden önce mevcut taslağı görünür kılmak. İncelemeye izin verin. Kaydetmeyi seçerse yeni girdiyle önizlemeyi tekrar üretin. İptalde eski önizlemeye, konuma ve araç ayarına dönün. İki taslak zaten varsa her birini adı ve küçük resmiyle koruyun. Biri başarıyla kaydedilip diğeri başarısız olursa kalan taslağın özgün tabanı kaybolmamalı.

## 2 · “Çıkmak” aynı çalışma için dört ayrı anlama geliyor

| Bir silgi hareketinden sonra | Gözlem | Sonuç |
|---|---|---|
| Generate sekmesine git ve dön | Aynı piksel saydam, Undo Stroke 1 duruyor | Korumak gereken iyi davranış |
| Inspect’e git ve dön | Hareket geri geliyor. [Seçilmiş 1:1](gecis/draft-zoom-03.png) ise [Fit 64×](gecis/draft-zoom-04.png) oluyor | İş korunuyor, inceleme konumu değişiyor |
| Library kırıntısı | [R1](gecis/draft-back-03.png) ve [32 × 32 aday](gecis/grid-back-03.png) çıkış uyarısı veriyor | Tek taslakta iyi örnek |
| Üst arama | [Yazarken editörde](gecis/draft-search-03.png), [Enter ile sonuçlarda](gecis/draft-search-04.png), [tekrar açınca sıfır hareket](gecis/draft-search-05.png). [32 × 32 adayda da uyarısız çıkış](gecis/grid-search32-03.png) | Arama, iş kaybettiren bir geçiş olabiliyor |
| Etkin iş yokken Close Project | [Başlatıcı](gecis/draft-close-03.png) açıldı. [Yeniden açılan R1](gecis/draft-close-04.png) taslaksız | Proje kapatmada ayrı açık var |

[Editör geri eylemi](../../../../apps/desktop/src/renderer/features/editor/ui/workspace/editor-frame.tsx#L269) taslaklara bakıyor. [Üst arama](../../../../apps/desktop/src/renderer/features/projects/ui/project-creation.tsx#L293) ve [Library gezinme sayacı](../../../../apps/desktop/src/renderer/features/library/ui/library-state.ts#L45) başka yoldan [açık düzenlemeyi](../../../../apps/desktop/src/renderer/features/candidates/ui/png-import.tsx#L64) kaldırabiliyor. [Proje kapatma](../../../../apps/desktop/src/renderer/features/projects/ui/project-creation.tsx#L428) etkin işleri kontrol ediyor. [Araç seçimi](../../../../apps/desktop/src/renderer/features/editor/store/editor-store.ts#L94) zoom’u sıfırlıyor.

**Öneri.** Uyarı koşulunu “sekmeden ayrıldın” yerine “bu işlem kaydedilmemiş bir değişikliği ortadan kaldıracak” olarak tanımlayın. Taslağı koruyan sekmeler sessiz kalsın. Arama iptal edilirse sorgu ve düzenleme geri gelsin. Aynı görsel ve aynı ölçüde Inspect ile Eraser arasında kullanıcının açıkça seçtiği 1:1’i taşıyın. Yeni ölçüye geçen Grid için odak noktasını koruma ayrıca sınanmalı. Pencerenin kapatma düğmesi, Cmd+Q ve çökme bu deneyden çıkarılamaz.

## 3 · Başarılı bir işlem de önceki işi kaybettirebiliyor

32 × 32 Grid sonucundaki (16,16) pikselini 1 px silgiyle sildim. [Bir hareket](gecis/grid-hidden-02.png) görünüyordu. [Scale’e geçince](gecis/grid-hidden-03.png) “No draft” yazdı. [Apply 2× başarılı oldu](gecis/grid-hidden-04.png). [Eraser’a dönünce](gecis/grid-hidden-05.png) sıfır hareket vardı. 64 × 64 PNG’de (32,32) noktasından başlayan 2 × 2 bloğu okudum.

| Kontrol | Dört alfa değeri | Yorum |
|---|---|---|
| Silmeden büyüt | 255, 255, 255, 255 | Başlangıç opak |
| Sil, başka araca geç, büyüt | 255, 255, 255, 255 | Silme teslim edilebilir sonuca geçmedi |
| Sil, [yeni aday olarak kaydet](gecis/grid-save-first-03.png), büyüt | 0, 0, 0, 0 | Dört piksel de saydam |

[Sonuç kimliği değişince](../../../../apps/desktop/src/renderer/features/editor/ui/workspace/editor-workspace.tsx#L100) araçlar yeni sonuçtan başlıyor. Salt araç değişiminde taslak korunabiliyor. Başarısız Scale denemesinde de silgi geri geldi. Kayıp için kritik sınır yeni bir taban kaydı üretilmesi. İlk Grid PNG’si değişmedi.

**Uygulama karşılığı.** Scale açıkken altta “Eraser · 1 unsaved stroke on 32 × 32” ve “Review stroke” gösterin. Apply öncesinde o taslağın kaderi belirlenmeli. Önce silgiyi kaydetme yolunda 64 × 64 önizlemeyi yeni adaydan hesaplayıp yeniden gösterin. Sessizce kaydetmek, büyütmek veya sonradan silgiyi tekrar oynatmak farklı sonuç üretebilir. Özellikle 1 px silgi büyütmeden sonra tek pikseli etkiler.

## 4 · Yeşil doğrulama henüz uygulanabilirlik anlamına gelmiyor

Aynı Grid sonucu adayken 32 → 64 çalıştı. [İkinci Apply](gecis/grid-clean-04.png) 64 → 128 için reddedildi. Ayrı projede 32 × 32 sonucunu onaylayıp R1 olarak açtım. [Etkin Apply ve doğrulanmış önizleme](gecis/grid-approved-02.png) ardından [proje dosyalarını kontrol edin hatası](gecis/grid-approved-03.png) geldi. Dosyaları değiştirmedim.

[Scale paneli](../../../../apps/desktop/src/renderer/features/editor/ui/workspace/scale-tool.tsx#L137) önizlemeyi hesaplayabiliyor. [Rust girdi denetimi](../../../../crates/core/src/storage/project_files/records.rs#L2343) onaylı girdiyi reddediyor ve aynı ölçüde izin verilen geçmiş üzerinden Grid’e ulaşmayı arıyor. [Hata dönüşümü](../../../../crates/core/src/editing/integer_scale.rs#L161) bu ayrımı kullanıcıya taşımıyor. Geçerli resim, geçerli piksel bloğu ve bu işlem için uygun girdi üç farklı olgu.

**Karar.** Uygunluk bilgisini çekirdekten alın. Aynı kuralı arayüzde ikinci defa yazmayın. Uygun olmayan girdide nedeni Apply alanında verin. Örneğin “Scale starts from a grid candidate. This is an approved revision.” Ulaşılabilir bir aday varsa onu açın. Dosya okuma hatası için ayrı yardım kalsın. Onaylı kayıtların düzenlenme kuralını değiştirmek ayrıca ürün kararı gerektirir.

## 5 · “1×” aynı görseli üç farklı büyüklükte gösterebiliyor

[Gerçek boyut şartı](../../../specs/mvp-01-single-image-production/11-real-size-view/spec.md) bir görsel pikselini bir çizim yüzeyi pikseliyle eşliyor. Ana tuvalde Fit’ten 1:1’e döndüm. Inspect alanında aynı anda sağdaki True size resimlerinin içerik genişliğini okudum. [32 satır ölçüm](gecis/olcek.csv), 3 kaynak boyutu ve 4 yoğunluğu kapsıyor.

| Kaynak genişliği | Ana 1:1, dört yoğunlukta yaklaşık | Sağ 1×, DPR 1 | DPR 1,25 | DPR 1,5 | DPR 2 |
|---|---|---|---|---|---|
| 32 | 32 | 32 | 40 | 48 | 64 |
| 64 | 64 | 54 | 67,5 | 81 | 108 |
| 128 | 128 | 54 | 67,5 | 81 | 108 |

Değerler CSS içerik genişliği × [devicePixelRatio](https://developer.mozilla.org/en-US/docs/Web/API/Window/devicePixelRatio). Kesirler yerleşim hesabıdır. Gerçek bir panelde yarım piksel ölçtüğüm anlamına gelmez. Ana tuvalin farkı 0,02 pikselin altında kaldı. Sağdaki 1× için 12 koşulun yalnız birinde genişlik eşleşti. Bu oran kullanım sıklığı tahmini olamaz. DPR 1’de 64 pikselin 2× kopyası da 128 yerine 86 yer kapladı.

**İki farklı sebep.** [Editör CSS’i](../../../../apps/desktop/src/renderer/features/editor/ui/workspace/editor.css#L1153) çerçevelere 56 ve 88 piksel ayırıyor. Çift kenarlık payı çıkınca 54 ve 86 kalıyor. [Önizleme bileşeni](../../../../apps/desktop/src/renderer/features/editor/ui/workspace/editor-frame.tsx#L822) 128’e kadar tam görseli katsayıyla etiketliyor. 32’lik resim sığsa bile CSS pikseli ve cihaz pikseli farklılaşabiliyor. Kutuyu büyütmek yalnız ilk sorunu giderir.

**Ayrı çapraz kontrol.** DPR 2’de dört 32 × 32 adaylı Jobs akışında birinci ve üçüncü kartın gerçek içerik genişliği 16 CSS pikseliydi. [İki yanda 4’er piksel dolgu](../../../../apps/desktop/src/renderer/features/jobs/ui/workspace/jobs.css#L1192) yüzünden kutu 24 görünüyordu. İçerik 32 cihaz pikseline karşılık geliyor. Üçüncü adayın Grid’ini düzeltip yeni piksel dizisini onay önizlemesinde doğruladım. [Onay](../../../../apps/desktop/src/renderer/features/candidates/ui/approval-panel.tsx#L103) ve [Library küçük 1:1 görünümü](../../../../apps/desktop/src/renderer/features/library/ui/library-inspector.tsx#L132) 32 CSS pikseli, yani 64 cihaz pikseli genişliğindeydi. Bu ölçüm Library ana görüntüleyicisi için geçerli değil.

**Sanatçıya etkisi.** DPR 1’de 64 ve 128 aynı genişliğe sıkışıyor. 128 ayrı sütunu 54 sütunda tek tek değerlendirmek mümkün değil. Çok ince parlak kenar veya dama deseninin yok olduğu izlenimi dosyada hasar olduğunu düşündürebilir. Saydam kenarların mat renk üzerindeki görünümü de aynı örnekleme koşullarında karşılaştırılmalı. Monitör kalibrasyonu ve renk profili bu deneyin dışında.

**Sistem kararı.** [GIMP’in Dot for Dot](https://docs.gimp.org/3.0/en/gimp-view-dot-for-dot.html) ayrımı ve ürünün [ana tuval hesabı](../../../../apps/desktop/src/renderer/features/editor/canvas/stage-canvas.ts#L81) iyi dayanaklar. Her 1:1 alanında içerik boyutunu aynı yöntemle hesaplayın. Sığmadığında önce 2× kopyayı kaldırın. Yine sığmıyorsa “Whole · Fit” ile başlangıç noktası belirli “1:1 crop” arasında açık seçim sunun. HD için bu sözcükler zaten var. Kırpmanın nereden alındığını ana resim üzerinde gösterin. Sabit merkez kırpması kılıç ucunu dışarıda bırakabilir. Hedef boyutu, gösterim oranı ve çıktı büyütmesini ayrı adlandırın. “32 × 32 px” dosyayı, “View 2×” bakışı, “Create 64 × 64” kalıcı işlemi anlatır.

## 6 · Generate ile AI edit arasında niyet değişiyor, metin aynı kalıyor

[Text only](gecis/jump-prompt-02.png) alanına karakter içermeyen ay ışıklı orman yazdım, göndermedim. Library’de onaylı Knight R1 için [AI edit açtım](gecis/jump-prompt-03.png). “What should change?” alanı orman metniyle doluydu. “Generate 1 edit” etkin durumdaydı. Kalkanı kırmızıya boyama talimatı yazıp [Text only’ye döndüm](gecis/jump-prompt-04.png). İlk metnin yerini kalkan talimatı almıştı.

[Form durumu](../../../../apps/desktop/src/renderer/features/generation/ui/forms/use-generation-form.ts#L58) ortak metni iki bağlama taşıyor. Yeni görsel üretirken referans eklemek aynı fikrin devamı olabilir. Library’den belirli bir sürüme gelen düzenleme talebi için bu varsayım daha zayıf. Gerçek istek, kota tüketimi ya da veri aktarımı gözlenmedi.

**Öneri.** Text ve Reference arasında üretim taslağını koruyun. AI edit metnini proje ve hedef Revision ile eşleyin. Daha önce yazılmış üretim metnini açık bir “Use generation prompt” eylemiyle taşıyın. Girişte hedef küçük resmi, okunabilir ad ve R1’i yan yana gösterin. Boş talimatla gönderim kapalı olsun. Bunun için kalıcı prompt geçmişi saklamak gerekmiyor.

## 7 · Arama bazen gereğinden fazlasını kapatıyor, bazen eski ekranı geri getiriyor

PNG yazıp “Decoded from disk” sonucunu gördüm. Art Direction’a geçtim. Üst aramada missing-object yazıp Enter’a bastım. [Library seçildi, ancak önceki Knight R1 için Export hazırlığı açıldı](gecis/jump-output-02.png). “Nothing written yet” yeni işlemi anlatıyordu. Library sekmesine tekrar tıklamak sonucu değiştirmedi. [Export içindeki Library kırıntısı](gecis/jump-output-03.png) beklenen boş sonuçları açtı.

[Uygulama kabuğunda](../../../../apps/desktop/src/renderer/main.tsx#L291) teslim isteği kalırken [Export görünümü](../../../../apps/desktop/src/renderer/features/exports/ui/export-workspace.tsx#L146) yeniden başlıyor. Önceki makbuz kaybolmadı. Kullanıcının aynı dosyayı tekrar yazmayı denemesi olası bir sonuç.

**Ortak çözüm.** Sekme seçimi son çalışma yerini çağırabilir. “Search assets” gönderimi ise her durumda arama sonucunu hedeflemeli. Üzerine yazma onayı veya kaydedilmemiş taslak varsa önce onu çözün. Teslim tamamlanmışsa “Return to receipt” bağlantısıyla dönüşü mümkün kılın. Eski yazma niyetini yeniden oluşturmayın.

## 8 · Doğrulanmış teslim ve sonradan değişen dosya

Geçici klasörde teslim edilen PNG’nin yerine aynı ölçüde geçerli başka bir 128 × 128 PNG koydum. “Open PNG” ile [yeniden açtım](gecis/jump-fresh-03.png). Uygulama farkı yakaladı. Orta alan güncel dosyayı, sağ üstteki yeşil “Written and verified” ve alt tablodaki Pass satırları önceki yazmayı anlatıyordu. Küçük açıklamalarda zaman farkı doğru yazıyor. Risk, hızlı taramada en güçlü işaretlerin geçmişe ait olması.

[Makbuz panelinde](../../../../apps/desktop/src/renderer/features/exports/ui/export-rail.tsx#L708) “Verified at write” ifadesi zaten bulunuyor. Değişiklik saptandığında bu ifadeyi tarih ve saatle kullanın. Güncel dosyanın yanına “File changed since export” yazın. Geçmiş kontrolleri makbuz altında tutun. Karşılaştırmak isteyen kişi iki küçük resmi aynı mat ve aynı ölçekte açabilsin. Yeniden açılmamış dosya hakkında sürekli izleniyormuş gibi güvence vermeyin. Bu senaryo ilk turdaki “hata varsa kontrolleri aç” önerisini daraltıyor. Açılacak bilgi güncel fark olmalı. Eski başarılı kontrolleri büyütmek yanlış nesneyi vurgular.

## 9 · Hata mesajı var, ama düğmeler üstünü kapatıyor

Scale hatasını araştırırken otomasyon “görünür” dediği hâlde ekran görüntüsünde mesajı okuyamadım. İki ayrı girdiyle, önce panel sınırını sonra katman sırasını ölçtüm. [Apply’dan hemen sonra](gecis/kapali.png) ve [paneli 79 CSS pikseli kaydırınca](gecis/acik.png) aynı hata iki farklı durumda görünüyor.

| 1440 × 900 pencere | Hata başlığı | Başlığın solundan 30 px içeride üç noktada en üst katman |
|---|---|---|
| Apply sonrası | y 561–579 | 562, 570, 578 → editor-actions |
| Kaydırma sonrası | y 482–500 | 483, 491, 499 → başlığın kendisi |

[Katman kayıtları](gecis/katman.txt) onaylı R1 ve ikinci kez büyütülen aday için aynı sonucu verdi. [Sabit işlem çubuğu](../../../../apps/desktop/src/renderer/features/editor/ui/workspace/editor.css#L833) panelin altına sabitleniyor. Hata metni [Apply’ın hemen öncesinde](../../../../apps/desktop/src/renderer/features/editor/ui/workspace/scale-tool.tsx#L258) kaydırılan içeriğe ekleniyor. Başlık panelin geometrik sınırları içinde kalırken düğmelerin arkasına giriyor. Bu, hata rengini parlatmanın neden yeterli olmayacağını da gösteriyor. Üstteki yeşil doğrulama, alttaki turuncu Apply ve aynı görüntü yerinde kalınca işlem hiç gerçekleşmemiş gibi hissedilebilir.

**Tasarım sistemi düzeltmesi.** Kaydırılan ayarlar ile sabit eylemleri iki ayrı yerleşim alanına alın. Gönderim sonucunun tek satırlık özeti eylemin hemen üstünde, aynı sabit alanda olsun. Ayrıntılı açıklama kaydırılabilir içerikte kalabilir. Alan daralınca özeti kesmeyin. Klavye odağı güvenle tekrar deneyebileceği düğmede kalsın. Ekran okuyucu için tek hata duyurusu yeterli. İkinci kopyayı tekrar okutmayın. Diğer araçlar bu kalıbı paylaşıyor, her birinde örtüşme olduğu henüz gösterilmedi.

**Kabul deneyi.** 1440 × 900 ve desteklenen en küçük pencerede klavye ve fare ile hatayı üretin. İlk karede başlık ve önerilen sonraki adım kaydırmadan okunmalı. Odak halkası, uyarı ve Apply birbiriyle örtüşmemeli. Yalnız DOM görünürlüğünü sınayan test bu hatayı kaçırıyor.

## 10 · Modeller, yöntemler ve dış dayanaklar

İlk turun [bağımsız raporları ve karşılıklı eleştirisi](modeller.md) geçerli. Bu turda önce GPT-6.3 Astra Medium ile geçişleri ve dosya çıktılarını inceledim. Claude Opus 5.5 Medium ayrı bir durum sahipliği değerlendirmesi yaptı, ilk gözlemlerin ekranlarına ve koduna erişti. Dolayısıyla bu ek tur iki kör deney sayılmaz. [Opus notu](opus-gecis.md) ilk hâliyle saklandı. İçindeki geçici yollar deney ortamına ait. Kalıcı kanıtlar bu metinde ilgili bulgulara bağlı.

- **Opus’un B2 itirazı doğrulandı.** İlk yorumum tek çıkış korumasını bütün yollara taşımaktı. İki işlem sırası da tek sorunun yetersizliğini kanıtladı. Artık koruma tüm açık taslakları saymalı ve her birinin girdisini bilmeli.
- **B3’ü daraltıyorum.** Scale’e yalnız bakınca silginin görünmemesi geçici. Başarılı Apply sonrasında aynı yorum geçersiz. Dört pikselin alfa kontrolü bu sınırı belirledi.
- **B4 için iki ayrı kusur var.** Opus uygunluk ve hata dilini işaretledi. Astra deneyleri hata cümlesi düzeltilse bile çubuğun arkasında kalacağını gösterdi.
- **B6’da kimliği tamamen kaldırmıyoruz.** Library’de A kimliği ile R1 açıklayıcı, sahnede tek başına C kimliği kopuk. Nesne adı ve R1’i ana başlıkta koruyup C kimliğini köken satırında tutun. Yeni aday oluştuğunda “From Red potion · R1” bağını gösterin. Aynı adlı iki sonuç varsa ayırıcı kimlik her ikisinde de görünsün.
- **B9, ilk turdaki olumlu an önerisini sınırlandırıyor.** Başarı vurgusunu yazma anına bağlayın. Dosyanın güncel durumu son okumaya bağlı. Sürekli yeşil makbuz bu ayrımı örtebilir.

### Skill’ler bu turda neyi değiştirdi?

[40 ayrı ilk değerlendirme ve kurulum farkları](skill-kaydi.md) önceki turda. Bu ek incelemede yeniden kullanılan yöntemlerin sınırı aşağıda. Mobil uyarlama, çeviri, tüm ekran okuyucular ve animasyon performansı için yeni test sonucu iddia etmiyorum.

| Yöntem | Yeni katkı |
|---|---|
| verify-gameartcraft | Geçici proje, derlenmiş gizli uygulama ve kaydedilen PNG kontrolü. İlk 26 koşuya bölüm 9 için 2 geometri ve 2 katman deneyi eklendi. Toplam 30 tamamlanmış koşu. |
| state-machine | Taslağın korunması, gizlenmesi ve gerçekten ortadan kalkması ayrı durumlara ayrıldı. Başarılı kayıt ile başarısız kayıt kontrol grupları oldu. |
| break | İşlem sırasını ters çevirerek ilk taslağın seçildiğini belirledim. Dış dosyayı aynı ölçüde değiştirerek ölçü kontrolünü içerik kontrolünden ayırdım. |
| break-ui | Library’ye giden farklı düğmeleri, Enter’ı ve tekrar Apply’ı sınadım. Tek hedefin üç farklı sonucu ortaya çıktı. |
| better-accessibility | Klavye ile yapılan arama da kayıp üretiyor. Hata başlığının erişilebilir ağaçta bulunması görsel olarak okunabildiğini garanti etmiyor. |
| better-writing | “No draft”, “verified blocks” ve “nothing written yet” ifadelerinin hangi araç, kayıt veya zamana ait olduğu belirsiz. Önerilerde bu kapsamı ekledim. |
| better-layout | 56 ve 88 px kutuların gerçek iç genişliklerini, 24 px Jobs kutusunun 16 px çizim alanını ayırdım. |
| viewport-audit | 1438 ve 1440 genişliklerle yoğunluk değişimini ve 900 px yüksekliğinde işlem çubuğu örtüşmesini inceledim. Bu dar kapsamlı bir denetim. |
| better-interface | İlk raporun renk, hareket ve tipografi gözlemlerini yeni davranış kanıtıyla yeniden sıraladım. Örtülü hatada ilk müdahale yerleşim, yanlış ölçek etiketinde çizim hesabı. |

**Dış araştırmanın karara etkisi.** [Krita](https://docs.krita.org/en/user_manual/autosave.html) kaydedilmemiş işler için otomatik kurtarma dosyalarını, [Blender](https://docs.blender.org/manual/en/5.4/troubleshooting/recover.html) normal son oturum ve kurtarma yollarını ayrı anlatıyor. GameArtCraft’ta önce normal geçişlerde emeği korumak, çökme kurtarmasını ayrı veri saklama kararı olarak ele almak daha küçük ve denetlenebilir bir adım. [Apple’ın geri alma rehberi](https://developer.apple.com/design/human-interface-guidelines/undo-and-redo) güvenli denemeyi destekliyor. Eraser’da Undo doğru bir temel, fakat araç yok olduğunda bu eyleme erişilemiyor. [Trafton ve arkadaşlarının kesinti deneyi](https://www.sciencedirect.com/science/article/pii/S1071581903000235) göreve geri dönmeye hazırlığı inceliyor. Buradan türettiğim hipotez, kullanıcı geri geldiğinde aynı yakınlaştırma ve bekleyen hareket bilgisinin işi hatırlamayı kolaylaştıracağı. GameArtCraft için süre kazanımı henüz ölçülmedi.

## 11 · Uygulama sırası ve tasarım yönü

| Sıra | Karar ve kullanıcı faydası | Etki alanı | Kimliğe uyum | Değişiklik |
|---|---|---|---|---|
| P0 | İkinci taslak, taban değişimi, arama ve kapatmada emeği koru | Editör + kabuk | Yüksek | Büyük |
| P0 | Gerçek piksel oranını ortaklaştır, sığmayan önizlemeyi doğru adlandır | Inspect, onay, Library | Yüksek | Orta |
| P0 | Hata özetini Apply ile görünür tut | Ortak araç paneli | Yüksek | Küçük–orta |
| P1 | Scale uygunluğunu işlemden önce bildir | Çekirdek, sözleşme, panel | Yüksek | Orta |
| P1 | AI edit metnini hedefe bağla | Generate ve Library | Yüksek | Orta |
| P1 | Aramayı açık hedefe götür, makbuzu geçmiş zamanla göster | Kabuk ve Export | Yüksek | Orta |
| P2 | Aynı ölçüde bakış konumunu ve insan tarafından okunur adı taşı | Araçlar arası geçiş | Yüksek | Küçük–orta |

**Görsel yön.** Koyu, nötr çalışma alanı ile mevcut turuncu işlem düğmesi kalsın. Örneğin Red potion üzerinde kullanıcı silerken başlıktaki gerçek küçük resim, “Red potion · R1” ve “Eraser · 1 unsaved stroke” birlikte okunsun. İncelemeye geçince o satır durup görüntünün kayıtlı hâle döndüğünü söylesin. Yeni aday kaydedilince aynı yerde küçük resim ve ölçü değişsin. Kalıcı ikinci durum çubuğu, yeni vurgu rengi ve sürekli animasyon gerekmiyor. Kullanıcı yaptığı işin izini görerek ilerlesin. Bu, ilk rapordaki daha canlı raf ve sonuç önerisini üretim sırasında da sürdürür.

**Sonraki karar deneyi.** Yeni başlayanlara aynı isimli iki R1, deneyimli kullanıcılara peş peşe 20 küçük sprite verin. Her kayıttan önce hangi iki pikselin değişeceğini, 1:1’de hangi resmin teslim ölçüsünde olduğunu ve teslim sonrası hangi dosyanın güncel olduğunu sorun. Başarıyı son dosyanın piksel kontrolüyle karşılaştırın. İlk prototipte ikinci değişikliği başlatırken açıklama gösterin. İkinci prototipte iki ayrı taslağı birlikte inceletin. İkisi de taslak kaybetmemeli. İkincisi yanlış kaydı azaltmadan daha çok geri dönüş gerektiriyorsa basit yolu seçin. Katılımcıların zaten doğru tahmin ettiği yerlerde ek metni kaldırın. Bunlar planlanan kullanıcı testleri, gerçekleşmiş sonuçlar değil.
