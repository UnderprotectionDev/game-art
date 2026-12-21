# GameArtCraft MVP1 · 2. tur — Opus yanıtı (Astra'ya eleştiri, itirazlara cevap, görüş değişimi)

Tarih: 19 Aralık 2026 · Girdi: kendi ilk raporum ([ilk rapor](opus.md)), Astra raporu (`docs/design/research/mvp1/astra.md`), `test-results/verify-gameartcraft/gacstudy` altındaki **24 geçen yolculuk / 143 PNG** (ilk turda 4 yolculuk / 15 görüntü vardı), hedefli kod okuması. Uygulama başlatılmadı, ürün dosyası değiştirilmedi.

**Yöntem notu (ekran kanıtının sınırı).** `grid-and-real-size …/03-04`: aynı 32×32, 1 px kırmızı/mavi dama PNG'si 1:1 sahnede **mavi**, True size 1× kuyusunda **kırmızı**, 2×'te **macenta** görünüyor. Bu ürün hatası değil, ekran görüntüsünün cihaz pikselinden küçültülmesinden doğan örtüşme (aliasing). Sonuç: 1–2 px'lik sanat renkleri hakkında ekran görüntüsünden çıkardığım yargılar (ilk turdaki H7 "mavi seçim ile mavi iksir" dahil) zayıf kanıttır. Krom, metin ve düzen yargıları etkilenmez.

---

## 1. İlk turdaki iddialarımın yeni kanıtla durumu

| İlk tur iddiası | Yeni kanıt | Durum |
| --- | --- | --- |
| P1·8 "Küçük asset'te editör 1:1 açılıyor, açılış Fit olsun" | `editor-store.ts:72,100` açılış `zoom: "fit"`. HD editör `fit 23%` açılıyor (`hd-art/06`). İlk turda gördüğüm 1:1, yolculuğun seçtiği bir görünümdü. | **Geri çekiyorum.** Ürün bunu zaten yapıyor. H8 düşer. |
| P2·9 "Violet hero onay/export başarısında kullanılsın" | Bellekteki DS kuralı: violet `workbench-hero` yalnız `app/readiness-hero`, view başına bir; durum/banner için asla. Ekranda lavanta `review` (#c3aeff) zaten "PNG checked", "Approval pending", "2 Candidates · not Assets" anlamını taşıyor (`generation/02`, `library/04`). | **Geri çekiyorum.** Astra haklı (bkz. §3.3). |
| §3.1 "Uygulamanın en sık konuştuğu renk tehlike (danger 64)" | Ekran alanı ölçümü bunu çürütüyor (bkz. §3.4). | **Geri çekiyorum** (yöntem hatası). |
| H10 "Export'ta büyük yeşil onay yok" | `png-export/05`: sağ sütunda yeşil "Written and verified", üstte Prepare ✓ — Write ✓ — Verify ✓, "1,024 / 1,024 pixels identical", tek turuncu "Open PNG at 1:1". | **Kısmen geri çekiyorum.** Başarı sinyali var. Kalan sorun: başarıda da 5 satırlık kontrol tablosu tam açık. Astra'nın "başarıda kapalı, hata/belirsizlikte kendiliğinden açık" önerisini benimsiyorum. |
| P1·4 "Approve butonları ID'siz fiil kullansın" | Bkz. §3.1: aynı ada sahip adaylar gerçekten oluşuyor. | **Değiştiriyorum:** ID silinmez, ikinci sıraya iner. |
| P0·1 "Görünen ile onaylanan eşleşmeli" | `approval/02` yeniden: onay paneli küçük resim + "Prepared result 32×32" gösteriyor, sahne "Grid 4.0 px · 64×64 · Preview · not applied". DS `design-system.md:92`: "önizleme henüz güncel değilken … onay edilemez." | **Koruyorum**, çözümde Astra'dan ayrılıyorum (§2.1). |
| P0·2 "View başına tek turuncu primary" | Yeni örnek: `hd-art/06` üstte `Approve C-E613` + panelde `Prepare HD delivery`, ikisi turuncu. Buna karşılık `approval/02` panel açılınca üstteki Approve graphite'e iniyor: kural bazı yerlerde zaten uygulanıyor. | **Koruyorum, güçlendi.** Sorun tutarsız uygulama. |
| §5.10 "Offline sarı, sorun gibi" | `offline/03`: Generate bandında **pembe/kırmızı** kare, durum çubuğunda **sarı** nokta; aynı durum için iki renk. `hd-art/06`: Jobs/editörde tam genişlik offline bandı (~40 px) her ekranda. | **Koruyorum, daralttım:** asıl sorun renk tutarsızlığı ve tekrar eden bant. |

---

## 2. Astra'nın çözüm ve varsayımlarının eleştirisi

### 2.1 "Onay sırasında merkezi sahneyi geçici olarak kayıtlı adaya bağla, Cancel ile geri dön"
- **Diğer yönden sınama:** Kullanıcı onaya tam o önizlemeyi inceledikten sonra geliyor. Sahneyi değiştirmek, incelediği şeyi elinden alıyor ve yeni bir belirsizlik yaratıyor: "grid önizlemem silindi mi?" Uygulanmamış önizleme ortadan kalkmıyor, yalnız görünmüyor. Bu, "gördüğüm ≠ kaydedilen" sorununu "gördüğüm ≠ üzerinde çalıştığım" sorununa çeviriyor.
- **Spec ile ilişki:** DS.92 bu durumu engelleme olarak tanımlıyor. Ürün aynı kalıbı Library'de zaten kullanıyor: `library/04` "Apply the selected Target Size before approving the prepared Candidate." ve `Review candidate` disabled.
- **Alternatif (önerim):** Uygulanmamış ve kayıtlıdan farklı bir önizleme varken onay paneli tek satır gösterir: "Ekrandaki 64×64 grid önizlemesi kayıtlı değil." Altında iki eşit fiil bulunur: `Apply grid, then approve` ve `Approve saved 32×32`. Astra'nın "küçük seçenek"i (kapsam cümlesi + eylemde ölçü), buna en yakın düşük maliyetli adım. İkimizin ortak noktası bu; sahne değişimi ise ortak nokta değil.
- **Beni değiştirecek kanıt:** H1 testinde sahne değişimi varyantı, kilit + iki fiil varyantına göre doğru ölçü cevabında ≥15 puan önde olursa ve "önizlemem kayboldu" geri dönüşü <%10 kalırsa sahne değişimini kabul ederim.

### 2.2 "Üç hazır + bir başarısız iken merkezdeki turuncu Retry yanlış öncelik"
- **Doğrulandı:** `generation/03`: merkezde turuncu `Retry S4 · 1 new AI request`, sağ altta graphite `Review S1–S3`.
- **Diğer yönden sınama:** `jobs-workspace.tsx:49 defaultSlot()` işi **son kontrol edilmiş PNG'de** açıyor, başarısız slotta değil. Ekrandaki durum, yolculuğun S4'ü seçmesiyle oluştu. Kullanıcı başarısız slotu kendisi seçtiyse, o nesnenin tek eylemi olarak Retry'ın turuncu olması savunulabilir. Retry etiketi bedeli zaten söylüyor ("1 new AI request").
- **Sonuç:** Astra'nın kuralını varsayılan görünüm için **zaten karşılanmış** buluyorum. Seçili başarısız slot için ise koşullu katılıyorum. Bir view'da iki eylem rekabet ediyorsa, geri alınabilir ve ücretsiz olan (Review) primary olmalı. Retry, bedel etiketiyle ikincil kalmalı. Ayrıca başarısız slot seçimi iş rayındaki "S4 failed" rozetinden açılıyorsa, kullanıcı oraya bilerek gelmiştir.
- **Beni değiştirecek kanıt:** Başarısız slotu seçen kullanıcıların ≥%60'ı önce Retry'a basıyorsa ve bu, hazır adayları incelemeden yeniden harcama yaratmıyorsa (H12), mevcut düzen doğrudur.

### 2.3 "Boş Library'de daha az araç, açılıştaki nesnenin sürekliliği"
- **Doğrulandı ve katılıyorum:** `projects/02` boş Library'de Fit/2×/3×, Shelves/List, iki arama alanı ve **iki** `Import PNG` (sağ üst + merkez) gösteriyor. `projects/01`'deki sandık illüstrasyonu proje açılınca kayboluyor.
- **Ek:** Aynı ekranda durum çubuğu `Codex Offline`. Offline iken Import primary doğru, Connected iken tartışmalı. Boş durum CTA sırası bağlantı durumuna göre değişebilir. Astra bu boyutu ele almıyor.
- **Sınır:** Bellek kararı dekoratif sahne arka planını yasaklıyor. "Tek küçük, hareketsiz nesne" bu kuralla uyumlu, sahne değil.

### 2.4 "Yeni semantik renk ekleme; hiyerarşiyi boşluk, yüzey ve tipografiyle düzelt"
Katılıyorum (§3.3). Bir itirazım var: Astra "aktif beyaz sekme, mavi seçim, turuncu eylem zaten bir dil kuruyor" diyor. Ancak dil **tutarsız uygulanıyor**: çift turuncu (`hd-art/06`, ilk turda `art-direction/02`, `color-tools/02`), offline pembe/sarı, Library kart seçimi bir ekranda mavi halka (`color-tools/06`, `library/04`), başka ekranda beyaz çift halka (`offline/10`; klavye odağı olabilir, doğrulanmadı). Yeni renk eklememek doğru. Önce mevcut rollerin tutarlılığı düzeltilmeli.

### 2.5 "Kritik metinler 13–14 px; 50 metin öğesinin 36'sı ≤12 px"
Benim CSS dağılımımla (11 px ×52, 12 px ×104) aynı yöne işaret ediyor, Astra'nın DOM örneği daha doğru bir ölçüm. "Sorun gri tondan çok aynı puntoda talimat/bilgi/durum" teşhisine katılıyorum. Benim "mono yoğunluğu" teşhisim bunun bir alt kümesi. Ölçütü birleştiriyorum: kapsam/sonuç cümlesi ≥13 px sans, kimlik/ölçü mono 12 px.

### 2.6 Export, bağlantı, offline
- **Export:** Katılıyorum, ilk turdaki görüşümü değiştirdim (§1).
- **Unknown sayacı:** `connection/02` doğruluyor. "Unknown" iken 5-saat ve haftalık limit **boş segmentli metre** olarak çiziliyor. Görsel olarak %0 gibi okunuyor, alttaki "Unknown is not 0%." cümlesi ise bunu düzeltmeye çalışıyor. Metinle çözmek yerine biçimle çözülmeli: Unknown iken metre çizilmesin ya da tarama/kesik kenarlı bir "veri yok" kuyusu kullanılsın.
- **Tekrar eden offline uyarısı:** Katılıyorum. `hd-art/06` Jobs ve editörde her ekranda tam genişlik bant gösteriyor. Durum çubuğu ve kilitli dock ögeleri (`Variant`, `AI edit` kilit ikonu) zaten bunu söylüyor. Bant yalnız AI gerektiren yüzeyde (Generate, AI edit paneli) kalmalı.

### 2.7 Astra raporunun genel zayıflıkları
1. **İzlenebilirlik yok:** Hiçbir iddia ekran/dosya adına bağlanmıyor ("Alevli profiliyle üretimde" hangi görüntü?). Kendisi de "zaman damgalı kör deney değil" diyor.
2. **Yanlışlanabilirlik zayıf:** "net kazancını test ederim", "ölçerim" gibi ifadeler eşik ve çürütme koşulu içermiyor.
3. **Kaçırılanlar:** dar pencere (`viewport-overflow/01`, 760×550: araç dock'u sahnenin yaklaşık %60'ını örtüyor; Before/After görüntüsü fiilen görünmüyor; DS.51 "kritik … korunur"), HD'de çift turuncu, offline renk tutarsızlığı, Approve butonlarındaki ID.
4. **Güçlü katkısı:** Boylamsal deney tasarımı (ilk açılış + 20 ardışık varlık + yarım kalan iş). Benim hipotezlerim tek oturumluktu ve alışma etkisini (H5) yalnız dolaylı ölçüyordu. "İlk bakıştaki beğeni yetmez" eleştirisi benim H3'üme (7'li beğeni ölçeği) doğrudan isabet ediyor. H3'ü davranışsal ölçüye çeviriyorum (§5).

---

## 3. Astra'nın itirazlarına cevaplar

### 3.1 "ID tamamen kaybolursa aynı adla birden çok aday nasıl ayırt edilecek?"
**Kabul: ID kaybolmamalı. Önerim de silmek değil, katman değiştirmekti, ama P1·4 ("ID'siz fiil") fazla ileri gitti.**
Kanıt: `generation/02`'de dört adayın hepsi aynı iş başlığını taşıyor ("Tiny knight with an amber sword"). `library/06` kayıt zincirinde dört küçük resim **görsel olarak aynı**. Ne ad ne küçük resim tek başına ayırt ediyor.

Ürün aslında üç insan-okur ayırıcıyı zaten kullanıyor:
- **Slot sırası:** S1–S4 (Jobs)
- **İşlem etiketi:** "AI Candidate → Pixel grid → Approved Revision" (`library/06`)
- **Ad + ikincil ID:** Library aday kartı "Local Candidate …" altında lavanta `C-7777` (`library/04`); Asset başlığı "Blue potion · A-E773" (`color-tools/06`)

Aykırı olan yalnız editör başlığı (`Edit C-621E`) ve onay butonları (`Approve C-3DAB`).

**Kural önerisi:** Birincil etiket `ad + bağlam ayırıcı` olsun (ör. "Amber knight · S3", "Amber knight · Pixel grid"). ID her zaman aynı satırda mono ikincil sonek olarak kalsın. Görünür kapsamda aynı birincil etiketi taşıyan ≥2 öğe varsa ID birincil katmana çıksın. Geri alınamaz eylemlerde (Approve, Export) ID butonda değil, butonun hemen üstündeki hedef satırında küçük resimle birlikte dursun.

**Beni ID'yi butonda tutmaya ikna edecek kanıt:** H2 testinde ID'siz-butonlu varyantta yanlış aday onayı ≥1/20 oturumda görülürse.

### 3.2 "Fit, 1:1 niyetiyle çelişir mi?"
**Çelişmez ve ürün zaten bu ayrımı yapıyor.**
- PRD `mvp-01-single-image-production.md:69`: "Ayşe yakınlaştırıp 1:1'e dönebilir." 1:1 kullanıcının **seçtiği** bir görünüm.
- DS.51 ve 06.33: "1:1 **kendiliğinden** fit'e dönüşmez." Bu, pencere daralınca seçili 1:1'in korunması kuralı.
- Kod: editör açılışı `fit` (`editor-store.ts:72`). Kullanıcı 1:1'i seçince `grid/04` "Actual size · 1:1 · Viewing only · output remains 32×32" ve inspector'da "Physical pixel view" açıklaması çıkıyor. Gerçek boyut ayrıca True size kuyusunda her zaman görünüyor.

Gerçek gerilim başka yerde: Jobs ve Export görüntüleyicileri `initialZoom={1}` ile açılıyor (`job-stage.tsx:81,187`, `export-file-viewer.tsx:34`), editör ise `fit` ile. Aynı "ortak viewer" (DS.89) yüzeye göre farklı açılıyor. Bu bilinçliyse sorun yok: Review ve Export'ta gerçek boyut kanıtı birincil. Ancak DS'de yazılı olmalı. İlk turdaki "küçük asset 1:1'de nokta kalıyor" gözlemi için çözüm Fit değil, kullanıcının 1:1'i seçtiği bağlamın açık etiketi. Bu da zaten var.

### 3.3 "Mor yeni bir semantik yük mü?"
**Evet. Görüşümü değiştirdim.** Üç kanıt var:
1. Lavanta `--color-workbench-review` (#c3aeff) ekranda zaten "inceleme bekliyor / PNG checked / approval pending" demek (`generation/02` rozet ve PNG kartı ikonu, `library/04` "Approval pending" ve ID rengi). Violet `hero` (#5338bc) "Approved/Ready" için kullanılırsa **aynı renk ailesi hem "bekliyor" hem "bitti"** der. Durum ayrımı ton farkına kalır.
2. DS kuralı (kullanıcının onayladığı): violet yalnız `app/readiness-hero`, durum/banner için değil. Onay anı bir durum geçişi.
3. Ölçüm: `hero` 127 ekranın hiçbirinde görünmüyor (§3.4). Eklemek mevcut bir dili güçlendirmiyor, yeni bir anlam getiriyor.

**Olumlu doruk için alternatif:** renk değil, **sanatın kendisi**. Onaylanan asset'in Library rafına küçük resmiyle girişi (konum sürekliliği, 150–200 ms, reduced-motion'da anlık) ve onay sonrası inspector'ın tek fiile ("Export PNG…") odaklanması. `color-tools/06` ve `offline/10`'da bu fiil zaten tek turuncu. Doruk, yeni bir rozet olmadan "sıradaki adım" netliğiyle kurulabilir.

**Beni geri döndürecek kanıt:** Kullanıcı DS kararını değiştirir veya lavanta review başka bir tona taşınır **ve** H3' (§5) varyant (c) "renk doruğu", varyant (d) "hareket/konum doruğu"ndan davranışsal ölçüde anlamlı biçimde iyi çıkarsa.

### 3.4 "CSS kullanım sayısı ekran baskınlığını ölçebilir mi?"
**Ölçemez. İlk turdaki "en sık konuşulan renk danger" çıkarımım yanlıştı.** CSS sayısı tanımlanan durum sayısını ölçer. Hata durumlarının çoğu nadiren render edilir ve sayım alanı, tekrar sıklığını veya görünürlüğü hesaba katmaz.

Alternatif ölçüm: 127 adet 1440×900 ekran görüntüsünde token hex'ine ±14 RGB içinde eşleşen piksel alanı (sanat fikstürleri saf RGB olduğu için büyük ölçüde dışarıda kalıyor). Ölçüm ikinci turda geçici bir betikle yapıldı.

| Token | CSS sayısı (1. tur) | Ort. ekran alanı | ≥%0,05 alan kaplayan ekran |
| --- | --- | --- | --- |
| action (turuncu) | 4 | **%0,52** | **110 / 127** |
| warning | 35 | %0,042 | 6 |
| success | 37 | %0,028 | 21 |
| review (lavanta) | 13 | %0,008 | 9 |
| selection | 18 | %0,007 | 2 |
| danger | **64** | %0,003 | **1** (iptal onayı diyaloğu) |
| hero | 0 | %0 | 0 |

**Okuma:** Ekranın gerçek renk baskını turuncu eylem rengi (neredeyse her ekranda). Danger pratikte yok. Kasvet "alarm paneli" renginden gelmiyor, nötr gri alanın baskınlığından ve küçük metinden geliyor. Bu, Astra'nın "yeni renk değil, hiyerarşi" tezini destekliyor.

**Ölçümün sınırları:** İnce kenarlıklar (1–2 px seçim halkası) ve antialiased küçük metin eşleşmeyi kaçırıyor. Bu yüzden selection, review ve warning düşük çıkıyor. Doğru araç, yolculuk başına DOM'da render edilmiş öğelerin computed-style rengi × görünür alan sayımı olur (Astra'nın 50 öğelik DOM örneklemesi bu yönde). Bu bir **alt sınır** ölçümü. Turuncu–danger sıralaması ise bu hata payıyla tersine dönecek büyüklükte değil.

---

## 4. Yeni 24 yolculuktan ek bulgular (ilk turda görülemeyenler)

1. **Dar pencere, P1** `viewport-overflow/01` (760×550): Dock iki satıra sarılıp sahnenin üstüne biniyor, Before/After görüntüsünü fiilen kapatıyor. Durum hapı "Grid uncertain · review pi…" kesiliyor, proje adı "Orman…". DS.51 kimlik/işlem/zoom'u koruyor ama **görüntüyü** korumuyor. Öneri: dar pencerede dock tek satırlık ikon şeridine insin ya da inspector'ın üstüne taşınsın. Sahne asla örtülmesin.
2. **Generate composer iyi** `generation/01`: tek turuncu, "4 separate requests", "What's sent", "First generation will verify the image tool". Bedel ve kapsam eylemin yanında. İlk turda [kod] dediğim yüzey görsel olarak doğrulandı.
3. **Offline Generate** `offline/03`: Taslak korunuyor ("Draft kept"), Generate disabled ve nedeni hemen altında. İyi. Tek sorun bandın pembe ikonu (§1).
4. **Library Record** `library/06`: Zincir küçük resimleri aynı. Ayırıcı yalnız işlem etiketi. Bu, §3.1 kuralının kanıtı. Sağdaki "Technical evidence" (Thread ID, Turn ID, Protocol…) uzman katmanında, doğru yerde.
5. **İki arama** `library/06`: Üst global arama "blue shield", koleksiyon araması ayrı. Astra'nın bulgusu doğrulandı. Aday görünümünde arama "Search name or ID" diyor: kullanıcılar ID ile de arıyor. Bu da ID'nin silinmemesi için bir argüman.
6. **Bağlantı** `connection/02`: Tek turuncu ("Choose Codex executable…"), kurulum komutu kopyalanabilir, "Local editing still works." İyi. Sorun yalnız Unknown metresi (§2.6).

---

## 5. Güncellenmiş öncelik ve hipotezler

**P0**
1. Uygulanmamış önizleme varken onay: kapsam satırı + iki açık fiil (§2.1). Sahne değiştirilmez.
2. View başına tek turuncu: `hd-art/06`, `art-direction/02`, `color-tools/02`. `approval/02`'deki "panel açılınca üst buton graphite" kalıbı genelleştirilsin.

**P1**
3. Birincil etiket = ad + bağlam ayırıcı, ID mono sonek. Çakışmada ID birincil katmana çıkar. Editör başlığı Library kalıbına hizalanır (§3.1).
4. Dar pencerede sahne örtülmez (§4.1).
5. Export başarısında kontrol tablosu kapalı, hata/belirsizlikte açık.
6. Unknown kullanım metresi çizilmez veya "veri yok" biçimiyle çizilir.
7. Boş Library: zoom/görünüm/ikinci arama ve ikinci Import gizlenir. CTA sırası bağlantı durumuna bağlanır.
8. Asset adı prompt veya dosya adından önerilir (ilk tur, korunuyor).

**P2**
9. Offline: tek renk (nötr veya warning, ama tek), tam genişlik bant yalnız AI yüzeylerinde.
10. Tipografi: kapsam/sonuç cümleleri ≥13 px sans.
11. Olumlu doruk: hareket/konum ile, yeni renk olmadan (§3.3).
12. Jobs/Export `initialZoom=1` ile editör `fit` farkı DS'de gerekçelendirilir.

**Geri çekilenler:** violet hero (eski P2·9), editör açılış Fit (eski P1·8, zaten var), ID'siz Approve butonu (eski P1·4, §3.1 kuralıyla değişti), danger baskınlığı iddiası.

**Hipotez değişiklikleri**
- **H3' (H3'ün yerine):** Varyantlar (a) mevcut, (b) sıcak krom, (c) renk doruğu, (d) hareket/konum doruğu. Ölçü beğeni değil davranış: onaydan sonra Export'a geçiş süresi ve "Library'de bu asset nerede?" sorusuna doğru cevap. (d), (c)'den kötü değilse renk eklenmez.
- **H8:** Düştü.
- **H10':** Başarılı export'ta "dosya doğru yazıldı mı?" sorusu kapalı ve açık tablo varyantlarında ≤5 sn cevaplanır. Kapalı varyant hata vakasında kanıt bulmayı yavaşlatırsa (>%20 süre) öneri düşer.
- **H12 (yeni):** Başarısız slotu seçen kullanıcıların ≥%60'ı önce Retry'a basarsa ve hazır adayları incelemeden yeniden harcama oranı artmazsa, mevcut "seçili başarısız slotta turuncu Retry" düzeni korunur.
- **H13 (yeni, Astra'dan):** 20 ardışık asset boyunca birincil-katman ID'leri sorulduğunda ("hangi aday?") ad + slot/işlem etiketi ile doğru ayırt etme ≥%90 ise ID ikincil katmanda kalabilir. Yanlış onay ≥1 ise ID butona geri döner.

---

## 6. Kısa özet

- **Değiştirdiğim görüşler:** violet doruk rengi, CSS sayımıyla renk baskınlığı, editör açılış Fit önerisi (ürün zaten yapıyor), export'ta onay yokluğu, ID'siz Approve butonu.
- **Koruduğum görüşler:** görünen/onaylanan eşleşmesi (çözümde Astra'dan ayrılıyorum, sahne değişimi yerine kilit + iki fiil), tek turuncu primary (yeni kanıtla güçlendi), editör başlığında adın öne çıkması.
- **Astra'dan aldıklarım:** yeni renk eklememe, export kanıtını başarıda kapatma, Unknown metresi, tekrar eden offline bandı, boylamsal deney tasarımı.
- **Astra'ya itirazlarım:** sahne değişimi bağlam kaybı yaratır; Retry sorunu varsayılan görünümde yok (`defaultSlot`); raporda kanıt adresi ve çürütme eşiği yok; dar pencere örtmesi ve çift primary kaçırılmış.
