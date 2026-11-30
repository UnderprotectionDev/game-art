# PRD 1 — MVP

## Amaç

Bağlan, proje aç, üret, seç, düzelt, kaydet ve dışa aktar döngüsünü uçtan uca çalıştırmak. MVP'nin sonunda kullanıcı, oyununda kullanabileceği ilk şeffaf PNG'yi GameArtCraft ile elde eder.

Önkoşul: [PRD 0 — AI erişim doğrulaması](0-ai-access.md) başarılı olmalıdır.

GPT Image yaratıcı üretimi yapar. Tam ölçü, piksel grid'i, palet ve şeffaflık gibi teknik doğruluk GameArtCraft'ın yerel araçlarının sorumluluğundadır.

## Kapsam

Kimlikler [özellik havuzundaki](../references/feature-catalog.md) maddelere karşılık gelir.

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
| İşler | Arka plan kuyruğu ve durum bildirimi | JOB-001 |
| İşler | İptal, tekrar deneme ve log | JOB-002 |
| Kütüphane | Proje klasöründe yerel dosyalar ve üretim kayıtları | LIB-007 |
| Kütüphane | Aday ve onaylı asset ayrımı | LIB-010 |
| Kütüphane | Galeri | LIB-001 |
| Kütüphane | Arama, etiket ve filtre | LIB-002 |
| Kütüphane | Üretim bilgisi ve soy ağacı | LIB-004 |
| Dışa aktarım | PNG ve şeffaf PNG | EXP-001 |

## Senaryo

Bu senaryo MVP'nin kabul testidir. Ayşe, tek başına 2D bir platformer geliştiriyor.

1. **Açılış.** Ayşe uygulamayı Mac'inde açar. Uygulama sırasıyla Codex CLI'nin kurulu olduğunu, sürümünün yeterli olduğunu ve oturumun ChatGPT hesabıyla açık olduğunu kontrol eder. Oturum yoksa Ayşe tarayıcıdan ChatGPT hesabıyla giriş yapar. Uygulama, görsel aracının bu oturumda kullanılabildiğini doğrular; önceden sorgulanamıyorsa ilk üretimin sonucuna bakar.
2. **Proje.** "Ormancı Platformer" projesini oluşturur, proje klasörü olarak `~/Games/Ormanci/art/` klasörünü seçer.
3. **Stil (isteğe bağlı).** "Alevli" adında bir stil profili oluşturur, 16 renklik paletini kaydedip kilitler, sanat türü olarak pixel art'ı seçer. Bir üretimi bu profille, bir üretimi stil kapalıyken yapar.
4. **İlk karakter.** "Kılıçlı şövalye" yazar. Yetenek listesinden oturumunda desteklenen seçenekleri görür, hedef ölçü olarak 32×32 ve piksel grid'ini seçer, 4 aday ister. Üretim arka planda çalışır, ilerleme görünür. Bir aday hata verir; diğer üçü korunur, yalnız eksik aday yeniden üretilir. Aday ızgarasında her aday özgün görselin yanında otomatik grid düzeltmesiyle 32×32 hâliyle, 1:1 ve büyütülmüş olarak görünür. Bir adayda kılıcın ucu 32×32’de kaybolmuştur. Başka bir adayın önizlemesi bulanık çıkar ve aday "grid belirsiz" olarak işaretlenir. Ayşe yalnız o adayın piksel ölçüsünü ve grid kaymasını değiştirir; önizleme hemen yenilenir. Ayşe adayları bu hâlleriyle karşılaştırır. Karşılaştırma için yeni AI işi açılmaz.
5. **Seçme ve düzeltme.** Kılıcı 32×32’de okunan adayı onaylar. Bu adayın 32×32 düzeltmesi düzenlemenin başlangıç noktası olur. Ayşe adayı "kılıcı mavi yap" diye yazarak düzenler. Arka planı kaldırıp grid’i düzeltir. Ayşe uygulamada “Gerçek boyut (1:1)” görünümünü açar. Önizlenen görselden okunan ölçüyü 32×32 piksel olarak görür. Bu görünümde saydamlık eşiğini yükseltince kılıcın ince ucu kaybolur. Eşiği geri çekince uygulama temizliği eşik öncesi kaynaktan yeniden uygular. Ayşe aynı adayda kılıcın ucunu tekrar görür ve yeni üretim işi açılmadığını kontrol eder. Renkleri palete eşitler, kalan kalıntıları silgiyle temizler ve görseli 64×64’e büyütür.
6. **Referansla üretim.** Onaylı şövalyeyi referans vererek aynı karakteri farklı bir pozda üretir. Sandık ve kırmızı iksir üretir. İksirin üç kırmızı tonunu üç mavi tonuyla eşler. Önizlemede aynı tonları taşıyan tıpa piksellerinin de seçildiğini görür ve eşlemeyi ayarlayabilir. Yeni AI işi açmadan mavi iksiri ayrı PNG olarak kaydeder. Özgün iksir, eşleme dışındaki renkler ve saydamlık korunur.
7. **Kütüphane.** Projeyi kapatıp yeniden açar. Onaylı şövalyeyi galeride bulur, arar ve etiketle filtreler, prompt, ayar ve kaynağını görür. Görseli ve yanındaki üretim kaydını Finder'da proje klasöründe görür.
8. **Dışa aktarım.** Uygulama son PNG'de ölçüyü, piksel bloklarını, paleti ve saydamlığı kontrol eder. Ayşe şövalyeyi şeffaf PNG olarak dışa aktarır ve oyununa ekler. Kılıcın ucu 64×64 PNG’de de görünür.

## Ek kabul ölçütleri

| Konu | Ölçüt |
| --- | --- |
| Hedef ölçü | Ölçü, teslim edilen dosyada aranır. Düzeltilmiş 32×32 sprite 64×64'e büyütüldüğünde her kaynak piksel, aynı renk ve saydamlıkta 2×2 bir blok oluşturur. |
| Hedef ölçüde aday karşılaştırması | Her aday, onaydan önce hedef ölçüdeki otomatik grid düzeltmesiyle özgün görselinin yanında gösterilir. Grid tespiti belirsiz olan aday işaretlenir; kullanıcı o adayın piksel ölçüsünü ve kaymasını elle ayarlayıp önizlemeyi yeniler. Bu önizleme ve ayar yeni AI işi açmaz. Onaylanan adayın düzeltmesi, Ayşe’nin sonradan ayarlayabileceği başlangıç sonucudur. |
| Gerçek boyut | 1:1 görünümde bir görsel pikseli, çizim yüzeyinin bir pikselini kaplar. Ayşe yakınlaştırıp 1:1’e dönebilir. 32×32 hedefiyle hazırlanan teslim PNG’si uygulamada yeniden açıldığında gerçek dosya ölçüsü 32×32 görünür. 64×64 sürüm açıldığında ölçü 64×64 olur. |
| Yeniden deneme | Çoklu adayda başarılı adaylar korunur, yalnız başarısız olanlar yeniden üretilir. İptal veya uygulamanın kapanması tamamlanmış sonuçları kaybettirmez. |
| Stil kapalı üretim | Stil profili kapalıyken yapılan üretime hiçbir profil kuralı veya paleti uygulanmaz. |
| Codex durumları | Codex kurulu değil, sürüm eski, oturum API anahtarıyla açık, giriş süresi dolmuş veya görsel aracı yok durumlarının her birinde kullanıcı ne yapacağını söyleyen bir mesaj görür. |
| Kullanım limiti | Çoklu aday üretilirken ChatGPT planının limiti dolarsa biten adaylar korunur, otomatik yeniden deneme durur ve varsa limitin sıfırlanma zamanı gösterilir. |

## Başarı ölçütleri

Hedef değerler ilk denemelerden sonra belirlenir ([açık karar](open-decisions.md#kapsam)).

- **İlk PNG'ye kadar geçen süre:** İlk açılıştan oyunda kullanılan ilk şeffaf PNG'ye kadar geçen süre.
- **Düzeltmesiz kabul oranı:** Harici bir araçla düzeltilmeden oyuna alınan adayların oranı.

## Sonraki aşama

[PRD 2 — MVP 2](2-mvp-2.md)
