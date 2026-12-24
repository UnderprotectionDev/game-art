# MVP 1 — Tekil görsel üretimi

## Amaç

Bağlan, proje aç, üret, seç, düzelt, kaydet ve dışa aktar döngüsünü uçtan uca çalıştırmak. MVP'nin sonunda kullanıcı, oyununda kullanabileceği ilk şeffaf PNG'yi GameArtCraft ile elde eder.

Yerel MVP geliştirmesi 05.12.2026’da onaylandı. Dağıtım kapalıdır ve ayrı izin gerektirir. [Ürün kararları](decisions.md) · [Kullanım izni](../references/ai-access-validation.md#kullanım-izni)

GPT Image yaratıcı üretimi yapar. Tam ölçü, piksel grid'i, palet ve şeffaflık gibi teknik doğruluk GameArtCraft'ın yerel araçlarının sorumluluğundadır.

## Kapsam

Kimlikler [özellik havuzundaki](../references/feature-catalog.md) maddelere karşılık gelir. Ortak domain terimleri [GLOSSARY.md](../../GLOSSARY.md) dosyasında tanımlıdır.

| Alan | Özellik | Kimlik |
| --- | --- | --- |
| Bağlantı | ChatGPT hesabıyla Codex girişi (`codex login`) | EXP-009 |
| Bağlantı | Codex kurulum, sürüm, oturum ve görsel aracı kontrolü | JOB-008 |
| Proje | Proje ve çalışma alanı | CTX-001 |
| Proje | İsteğe bağlı [stil profili](decisions.md) | CTX-002 |
| Proje | Kayıtlı palet ve palet kilidi | CTX-019 |
| Üretim | Metinden görsel | GEN-001 |
| Üretim | Referanstan görsel | GEN-002 |
| Üretim | Ölçü ve piksel grid'i | GEN-017 |
| Üretim | Sanat türü (pixel art, HD) | GEN-020 |
| Üretim | Çoklu aday | GEN-026 |
| Üretim | Üretim yetenek listesi | GEN-016 |
| Üretim | Karakter, yaratık ve NPC | GEN-004 |
| Üretim | Obje ve eşya | GEN-005 |
| Düzenleme | Prompt ile düzenleme | EDIT-001 |
| Düzenleme | Arka plan kaldırma | EDIT-005 |
| Düzenleme | Chroma-key ve korunan kaynaktan ayarlanabilir saydamlık eşiği | EDIT-026 |
| Düzenleme | Piksel grid düzeltme | EDIT-008 |
| Düzenleme | Tam sayı ölçekleme | EDIT-027 |
| Düzenleme | Palet ve renk araçları | EDIT-010 |
| Düzenleme | Elle temizlik (silgi, geri al) | EDIT-018 |
| Düzenleme | Mevcut yerel araçların çevrimdışı çalışması (sonraki yerel araçlar kendi MVP’sinde) | EDIT-017 |
| İşler | Arka plan kuyruğu ve durum bildirimi | JOB-001 |
| İşler | İptal, tekrar deneme ve log | JOB-002 |
| Kütüphane | Proje klasöründe yerel dosyalar ve üretim kayıtları | LIB-007 |
| Kütüphane | Aday ve onaylı asset ayrımı | LIB-010 |
| Kütüphane | Tekil PNG dosyasını içe aktarma (klasör bağlantısı MVP 4) | LIB-014 |
| Kütüphane | Galeri | LIB-001 |
| Kütüphane | Arama, etiket ve filtre | LIB-002 |
| Kütüphane | Üretim bilgisi ve soy ağacı | LIB-004 |
| Dışa aktarım | PNG ve şeffaf PNG | EXP-001 |

## Senaryo

Bu senaryo MVP'nin kabul testidir. Ayşe, tek başına 2D bir platformer geliştiriyor.

1. **Açılış.** Ayşe uygulamayı Mac'inde açar. Uygulama sırasıyla Codex CLI'nin kurulu olduğunu, protokolünün uyumlu olduğunu ve oturumun ChatGPT hesabıyla açık olduğunu kontrol eder. Oturum yoksa Ayşe uygulamanın gösterdiği `codex login` komutunu Terminal'de çalıştırır, ChatGPT hesabıyla giriş yapar ve uygulamada Recheck'i seçer. Rust, yerel App-server ile protokol bağlantısını kurar; hesap türü ve genel görsel aracı kabiliyeti sorgulanır. Genel kabiliyet her turn için garanti değildir; ilk üretimin gerçek araç olaylarıyla durum güncellenir.
2. **Proje.** "Ormancı Platformer" projesini oluşturur, proje klasörü olarak `~/Games/Ormanci/art/` klasörünü seçer.
3. **Stil (isteğe bağlı).** "Alevli" adında bir stil profili oluşturur, 16 renklik paletini kaydedip kilitler, sanat türü olarak pixel art'ı seçer. Bir üretimi bu profille, bir üretimi stil kapalıyken yapar.
4. **İlk karakter.** "Kılıçlı şövalye" yazar. Yetenek listesinden oturumunda desteklenen seçenekleri görür, hedef ölçü olarak 32×32 ve piksel grid'ini seçer, 4 aday ister. Üretim arka planda çalışır, ilerleme görünür. Bir aday hata verir; diğer üçü korunur, yalnız eksik aday yeniden üretilir. Aday ızgarasında her aday özgün görselin yanında otomatik grid düzeltmesiyle 32×32 hâliyle, 1:1 ve büyütülmüş olarak görünür. Bir adayda kılıcın ucu 32×32’de kaybolmuştur. Başka bir adayın önizlemesi bulanık çıkar ve aday "grid belirsiz" olarak işaretlenir. Ayşe yalnız o adayın piksel ölçüsünü ve grid kaymasını değiştirir; önizleme hemen yenilenir. Ayşe adayları bu hâlleriyle karşılaştırır. Karşılaştırma için yeni AI işi açılmaz.
5. **Seçme ve düzeltme.** Kılıcı 32×32’de okunan adayı onaylar. Onayla birlikte bir Asset ve ilk Revision oluşur. Bu adayın 32×32 düzeltmesi düzenlemenin başlangıç noktası olur; sonraki düzeltmeler onaylı revizyonu değiştirmez, yeni bir aday oluşturur. Ayşe adayı "kılıcı mavi yap" diye yazarak düzenler. Arka planı kaldırıp grid’i düzeltir. Ayşe uygulamada “Gerçek boyut (1:1)” görünümünü açar. Önizlenen görselden okunan ölçüyü 32×32 piksel olarak görür. Bu görünümde saydamlık eşiğini yükseltince kılıcın ince ucu kaybolur. Eşiği geri çekince uygulama temizliği eşik öncesi kaynaktan yeniden uygular. Ayşe aynı adayda kılıcın ucunu tekrar görür ve yeni üretim işi açılmadığını kontrol eder. Renkleri palete eşitler, kalan kalıntıları silgiyle temizler ve görseli 64×64’e büyütür. Sonucu onayladığında aynı Asset için yeni bir Revision oluşur; ilk revizyon ve özgün kaynak korunur.
6. **Referansla üretim.** Onaylı şövalyeyi referans vererek aynı karakteri farklı bir pozda üretir ve adayı ayrı bir Asset olarak onaylar. Sandık ve kırmızı iksir üretip onaylar. Kırmızı iksirin üç kırmızı tonunu üç mavi tonuyla eşler. Önizlemede aynı tonları taşıyan tıpa piksellerinin de seçildiğini görür ve eşlemeyi ayarlayabilir. Yeni AI işi açmadan mavi iksiri onaylar; kırmızı iksirden türetilmiş ayrı bir Asset oluşur. Mavi iksiri ayrı PNG olarak dışa aktarır. Özgün iksir, eşleme dışındaki renkler ve saydamlık korunur.
7. **Kütüphane.** Projeyi kapatıp yeniden açar. Onaylı şövalyeyi galeride bulur, arar ve etiketle filtreler, prompt, ayar ve kaynağını görür. Görseli ve yanındaki üretim kaydını Finder'da proje klasöründe görür.
8. **HD üretim ve dışa aktarım.** Ayşe stil profilini kapatır, sanat türünü HD seçip bir karakter üretir. Saydam arka plan ister ve gelen gerçek alfayı korur. Yerel silgiyle bir kenarı temizler. Görsel tamamen opak gelirse yerel araç arka planını ayırmaz. Ayşe silgiyi elle kullanır veya yeni bir AI işi başlatır. Pixel art grid düzeltmesi, tam sayı piksel blokları veya önceki pixel art palet kilidi kendiliğinden uygulanmaz. Düzenleme boyunca hedef ve kaynak ölçüleri ayrı görünür; Ayşe bu örnekte kaynak ölçüsünü hedef seçer. Onayladığı HD asset’i PNG olarak dışa aktarır, dosyanın seçilen ölçüde ve saydam olduğunu kontrol eder.
9. **Dışa aktarım.** Uygulama son PNG'de ölçüyü, piksel bloklarını, paleti ve saydamlığı kontrol eder. Ayşe şövalyeyi şeffaf PNG olarak dışa aktarır ve oyununa ekler. Kılıcın ucu 64×64 PNG’de de görünür. Ayşe onaylı şövalyeyi daha sonra düzenleyip yeni bir revizyon oluşturduğunda oyundaki teslim PNG’si değişmez; ancak yeniden dışa aktarmayı seçerse güncellenir.
10. **İçe aktarma ve çevrimdışı.** İnternet kesikken veya Codex oturumu kapalıyken Ayşe mevcut projesini açar, galeride arama yapar ve harici bir klasörden kendi PNG’sini içe aktarır. Özgün dosyaya dokunulmaz; içe aktarılan kaynak projede korunur. Yerel grid, chroma-key, saydamlık eşiği, renk eşleme, silgi/geri alma ve tam sayı ölçekleme araçlarını kullanır, sonucu onaylar ve PNG olarak dışa aktarır. Uygulama kapanıp yeniden açılınca kaynak ve onaylı asset erişilebilirdir. Bu akış için AI işi açılmaz; AI gerektiren işlemler bağlantı yokken kullanılamadığını açıkça bildirir.

## Ek kabul ölçütleri

| Konu | Ölçüt |
| --- | --- |
| Hedef ölçü | Ölçü, teslim edilen dosyada aranır. Düzeltilmiş 32×32 sprite 64×64'e büyütüldüğünde her kaynak piksel, aynı renk ve saydamlıkta 2×2 bir blok oluşturur. |
| Hedef ölçüde aday karşılaştırması | Pixel art üretimindeki her aday, onaydan önce hedef ölçüdeki otomatik grid düzeltmesiyle özgün görselinin yanında gösterilir. Grid tespiti belirsiz olan aday işaretlenir; kullanıcı o adayın piksel ölçüsünü ve kaymasını elle ayarlayıp önizlemeyi yeniler. Bu önizleme ve ayar yeni AI işi açmaz. Onaylanan adayın düzeltmesi, Ayşe’nin sonradan ayarlayabileceği başlangıç sonucudur. |
| Gerçek boyut | 1:1 görünümde bir görsel pikseli, çizim yüzeyinin bir pikselini kaplar. Ayşe yakınlaştırıp 1:1’e dönebilir. 32×32 hedefiyle hazırlanan teslim PNG’si uygulamada yeniden açıldığında gerçek dosya ölçüsü 32×32 görünür. 64×64 sürüm açıldığında ölçü 64×64 olur. |
| Yeniden deneme | Dört aday istenen tek Generation Job’da dört aday sırası izlenir. Başarısız sıra için yeniden denemeyi kullanıcı başlatır. MVP 1’de otomatik yeniden deneme yoktur. Yeniden deneme, aynı işte yalnız o sıraya bağlı yeni bir Generation Attempt açar; diğer başarılı sonuçlar korunur. Sağlayıcıya ulaşmış ancak sonucu belirsiz istek otomatik tekrarlanmaz. İptal veya uygulamanın kapanması tamamlanmış sonuçları kaybettirmez. |
| Asset yaşam döngüsü | Onaylanmamış aday kütüphanede onaylı asset olarak görünmez. Yeni adayın onayı ilk revizyonuyla yeni Asset oluşturur; mevcut asset’i düzeltmek için açılan adayın onayı aynı Asset’te yeni revizyon, bağımsız varyantın onayı ayrı Asset oluşturur. Özgün kaynak ve önceki onaylı revizyon korunur; onaylanmamış bir düzenleme veya başarısız kayıt aktif revizyonu değiştiremez. |
| İçe aktarma ve çevrimdışı | Tekil PNG içe aktarma, proje açma, galeri, yerel grid düzeltme, chroma-key, saydamlık eşiği, renk eşleme, silgi/geri alma, tam sayı ölçekleme, onay ve PNG dışa aktarımı internet veya Codex oturumu gerektirmez. Orijinal harici PNG ve kopyası ayrıdır; kaynak harici dosya taşındıktan sonra da projede erişilebilir. AI gerektiren işlemler açıkça ayrılır. |
| HD görsel | Seçilen HD hedef ölçüsündeki PNG, pixel art grid ve palet dönüşümleri açıkça istenmediği sürece bunlardan etkilenmez. Yerel araç var olan alfayı korur, tamamen opak HD görseli saydamlaştırmaz. Opak yumuşak kenarların otomatik ayrılması [açık karardır](open-decisions.md#teknik). Saydamlık ve seçilen ölçü teslim dosyasında doğrulanır; kaynak ölçüsünde teslim veya kullanıcı seçtiğinde yerel 2048×2048 ve 3840×2160 ölçüleri örnek kabul hedefleridir. Bunlar native AI kaynak çözünürlüğü veya yeni ayrıntı garantisi değil, klasik yerel yeniden örneklemedir. İsteğe bağlı öğrenilmiş super-resolution MVP 3 kapsamındadır. |
| Proje yazma sahipliği | Aynı projeye ikinci bir yazan süreç erişmeye çalıştığında ona yazma izni verilmez; mevcut onaylı dosyalar ve iş günlüğü bozulmaz, aynı aday için ikinci AI işi başlamaz. Kullanıcıya mevcut kullanım veya yazma engeli açıklanır. |
| Bağımsız dışa aktarım | Yeni revizyon onayı önceki teslimi değiştirmez. Dışa aktarımın kaynak revizyonu bilinir; kullanıcı açıkça dışa aktarmayı veya yeniden teslimi seçer. |
| Stil kapalı üretim | Stil profili kapalıyken yapılan üretime hiçbir profil kuralı veya paleti uygulanmaz. |
| Codex durumları | Codex kurulu değil, sürüm/protokol uyumsuz, oturum API anahtarıyla açık, giriş süresi dolmuş veya görsel aracı yok durumlarının her birinde kullanıcı ne yapacağını söyleyen bir mesaj görür. |
| Yerel tekrar ve hedef | 16×16, 32×32, 64×64, 128×128 PNG ölçüleri yerelde doğrulanır. Kayıtlı kaynak/seçim/açık renk eşlemesi ve algoritma sürümü (isteğe bağlı malzeme varyasyonunda varsa seed) aynı RGBA verir, AI isteği açılmaz. |
| Araç ve iş sonucu | App-server doğrulanmış final PNG ve terminal turn durumu ayrıdır. PNG hazırken terminal durum gecikirse doğrulanmış aday korunur ve onaylanabilir, tam iş başarısı gösterilmez; belirsiz istek otomatik tekrarlanmaz. |
| Kullanım limiti | Çoklu aday üretilirken ChatGPT planının limiti dolarsa biten adaylar korunur, yeni istek gönderilmez ve varsa limitin sıfırlanma zamanı gösterilir. Gönderilmemiş sıralar kullanıcının açık Continue seçimini bekler. |

## Başarı ölçütleri

Hedef değerler ilk denemelerden sonra belirlenir ([açık karar](open-decisions.md#kapsam)).

- **İlk PNG'ye kadar geçen süre:** İlk açılıştan oyunda kullanılan ilk şeffaf PNG'ye kadar geçen süre.
- **Harici araçsız kabul oranı:** Harici bir araçla düzeltilmeden oyuna alınan adayların değerlendirilen adaylara oranı. GameArtCraft içindeki yerel düzenlemeler bu ölçüte engel değildir.
- **Onaylı asset başına AI isteği:** Deneme süresindeki sağlayıcıya gönderilen toplam üretim ve AI düzenleme isteği (yeniden denemeler dahil) / AI üretiminden onaylanan yeni asset sayısı; salt yerel içe aktarımlar paydaya alınmaz.
- **Onaylı asset başına yerel düzeltme süresi:** Onaylanan asset’leri hazırlamak için harcanan etkin yerel düzenleme süresinin ortalaması; sağlayıcı bekleme süresi hariç.
- **İlk üretimde kabul oranı:** Her yeni asset ihtiyacı için kullanıcının başlattığı ilk Generation Job’lardan, başka bir AI üretim veya düzenleme işi gerekmeden en az bir adayın onaylandığı işlerin değerlendirilen tamamlanmış ilk Generation Job’lara oranı. Aynı işte başarısız aday sırasını yeniden denemek bu ölçütte yeni üretim işi sayılmaz (AI istek sayısı metriğinde sayılır).
- **Yerel düzeltmeyle çözüm oranı:** Düzeltme gerektiren ve değerlendirilen adaylar içinde yalnız GameArtCraft’ın yerel araçlarıyla onaylanabilir hâle gelenlerin oranı.

Ölçümler ilk deneme senaryolarında yerel iş kayıtları ve kullanıcı gözlemiyle yapılır; telemetri bu ölçütlerin önkoşulu değildir. Ölçüm kümesi boşsa oran raporlanmaz.

## Sonraki aşama

[MVP 2 — Godot için oyun görselleri](mvp-02-godot-game-assets.md)
