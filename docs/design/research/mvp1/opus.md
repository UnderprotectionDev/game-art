# GameArtCraft MVP1 — Bağımsız tasarım ve UX araştırması (Opus, ilk tur)

Tarih: 19 Aralık 2026 · Kapsam: MVP1'in tüm akışları · Yöntem: yerel ürün/tasarım belgeleri + gerçek renderer kodu + `test-results/verify-gameartcraft/gacstudy` altındaki 15 ekran görüntüsü. Başka değerlendirme veya rapor okunmadı. Uygulama başlatılmadı, ürün dosyası değiştirilmedi.

## 0. Kanıt tabanı ve sınırları

| Kaynak | Ne okundu |
| --- | --- |
| Ürün | `docs/prd/vision.md`, `docs/prd/mvp-01-single-image-production.md` (Ayşe senaryosu + ek kabul ölçütleri), `docs/design/README.md`, `docs/design/pages/design-system.md`, `00-shared-shell.md` |
| Token | `packages/ui/src/styles/globals.css` (renk, font, motion token'ları), `packages/ui/src/components/button.tsx` |
| Renderer | `apps/desktop/src/renderer/main.tsx`, `features/projects/ui/project-creation.tsx`, `create-project-form.tsx`, `library-browser.tsx`, `editor-frame.tsx`, `editor-store.ts`; tüm feature `*.tsx` dosyalarında görünür metin taraması; tüm renderer `*.css` dosyalarında renk/tipografi/hareket sayımı |
| Görüntü | `gacstudy` altında: approval (6), art-direction (9), candidate-review (4), color-tools (3+1) |

**Sınır:** gacstudy'deki 21 test klasörünün çoğu yalnız `error-context.md` içeriyor ve `Process failed to launch!` hatası veriyor. Generate composer, AI Connection, proje başlatıcı, ilk açılış Library'si, PNG Export, Import ve offline akışları için **ekran görüntüsü yok**. Bu akışlarla ilgili bulgular yalnız kod ve kopya taramasına dayanır ve aşağıda **[kod]** etiketiyle işaretlenmiştir. **[ekran]** etiketi görüntüyle doğrulanmış bulgudur.

---

## 1. Tek cümlelik teşhis

GameArtCraft **dürüst ve titiz bir sistem**. Görsel ve dil yüzeyi ise bir *oyun sanatı stüdyosundan* çok *denetim defteri* gibi konuşuyor. Kimlikler (`SRC-9E3A → C-621E → C-3DAB`), durum eksenleri (`PNG checked · turn done · approval not yet`) ve sürekli güvence cümleleri ("Source stays unchanged", "No PNG is exported") kullanıcının asıl sorusunun önüne geçiyor. Asıl soru şu: **"Bu sprite oyunuma hazır mı, bir sonraki adımım ne?"** Kasvet renkten çok bu tonun, olumlu doruk anının yokluğunun ve küçük mono metin yoğunluğunun toplamından geliyor.

---

## 2. Güçlü yönler (korunmalı)

1. **Aday karşılaştırması ürünün en iyi ekranı [ekran].** `candidate-review/01`: her slotta Source, 32×32 Prepared ve 1:1 aynı kartta gösteriliyor. "Grid uncertain" slot düzeyinde işaretleniyor ve sağ inspector seçili adayın hazırlanmış sonucunu 1:1 ve 3× gösteriyor. PRD'deki "hedef ölçüde aday karşılaştırması" ölçütü burada gerçekten görsel bir karara dönüşmüş.
2. **Gerçek boyut her yerde [ekran].** Editörde her araçta sağ altta "True size" kuyusu ve zemin seçici (checker/koyu/açık/yeşil) bulunuyor. Pixel art için bu, rakiplerin çoğunda eksik olan doğru bir refleks.
3. **Art Direction palet ekranı [ekran].** `art-direction/01`: büyük, sıralı swatch'lar, hex ve indeks. Paletin kendisi ekranın rengi oluyor; uygulamanın en sıcak ve en "zanaat" hissi veren yüzeyi bu.
4. **Yerel/AI ayrımı tutarlı.** Dock'ta `Variant` ve `AI edit` kilit ikonuyla ayrılıyor. Durum çubuğunda `Codex Offline` sarı gösteriliyor ve yerel araçlar açık kalıyor. "AI Edit is unavailable offline. Local tools keep working." (DS.10 ile uyumlu)
5. **Hata kopyası dürüst ve eyleme dönük [kod].** Örnekler: "If the earlier request finished, a retry may count twice.", "Usage is read from Codex once it runs. Unknown is not 0%." Belirsizliği saklamıyor. Para/kota harcayan bir AI ürününde bu güven sermayesi.
6. **Malzeme dili özgün.** 1 px pixel-edge çerçeve, alt bevel, basılınca içe çöken etiket (`button.tsx`). Jenerik shadcn görünümünden ayrışıyor ve pixel art bağlamına oturuyor.
7. **Reduced-motion disiplini.** Her sonsuz animasyonun (`connection-checking`, `library-progress`, `jobs-spin`) `prefers-reduced-motion` karşılığı var.

---

## 3. Kasvet ve renk algısı

### 3.1 Ölçülen veriler
- **Krom tamamen akromatik.** `--color-workbench-background #232323`, sidebar `#191919`, panel `#333333`, canvas/scene `#141414`. Yüzeylerde hiç sıcaklık/ton yok. Kontroller (`slate-600 #50545b`) çok hafif soğuk.
- **Anlamsal renk sayısı yüksek, olumlu doruk yok.** Renderer CSS/TSX'te token kullanım sayıları: `danger` **64**, `success` 37, `warning` 35, `data` 31, `selection` 18, `info` 14, `review` 13, `action` 4 (butonlar component'ten gelir), **`hero` 0**. Tanımlı violet "hero/readiness" rengi renderer'da hiç kullanılmıyor. Uygulamanın en sık konuştuğu renk tehlike rengi.
- **Küçük metin yoğunluğu.** Renderer CSS font-size dağılımı: 12 px ×104, 13 px ×96, 14 px ×73, **11 px ×52, 10 px ×10, 9 px ×3**; DS gövdesi ise 15/24. `font-mono` 210 kez geçiyor. Metadata'nın çoğu mono ve 11–12 px.
- **Hareket neredeyse yok.** Renderer CSS'inde 2 `transition` var (biri `none`). Onay, kayıt veya export başarısında giriş/çıkış ya da doğrulama animasyonu yok.

### 3.2 Yorum
Kasvetin kaynağı tek başına koyu tema değil. Koyu tema, sanatın öne çıkması için doğru bir seçim. **[ekran]** `candidate-review/01`'de renkli iksirler geldiğinde ekran canlanıyor. Kasveti üreten dört etken birlikte çalışıyor:
1. **Sıcaklığı olmayan nötr gri + geniş boş canvas.** `color-tools/02`'de 4×1 görsel 1:1'de açıldığı için `#141414` zeminde iki büyük boş bölme kalıyor. `approval/06` Library'de tek asset var ve ekranın yaklaşık %80'i boş grafit.
2. **Pozitif tamamlanma anının olmaması.** "Approve new Asset" sonrası kullanıcı ödülsüz bir durum değişikliği görüyor. Violet hero token'ı tam bu an için tanımlanmış ama kullanılmamış.
3. **Uyarı/tehlike ağırlıklı renk sözlüğü.** Sarı "not exported" ve "Codex Offline", turuncu çift primary, lavanta "PNG checked", yeşil "turn done": küçük, çok renkli rozetler. Sonuç bir **alarm paneli** dokusu.
4. **Mono telemetri.** `SRC-732B 128×128 → C-9499 input · 128×128 → C-F82D · 1 step Palette Lock · Ember 16 · saved` gibi satırlar üst barda sürekli duruyor.

### 3.3 Renk rolü çakışmaları [ekran]
- **Tek view'da iki turuncu primary.** DS kuralı "Primary (action): orange face, one per view" (`button.tsx` yorumu). İhlaller:
  - `art-direction/02`: `Approve C-9499` + `Preview remap`
  - `color-tools/02`: `Save remap Candidate` + `Apply remap`
  - `art-direction/05`: `Approve C-F82D` + `Apply grid`; ikincisi disabled olsa da konum olarak aynı rolde.
- **Seçim mavisi ile sanat renkleri çakışıyor.** Mavi `#2563eb` seçim çerçevesi, mavi iksir veya mavi palet içeren sanatın yanında ayırt edilebilirliğini kaybediyor (`candidate-review/01`, S4 Selected). Bu yalnız bir hipotez; aşağıda H7 olarak test edilmeli.
- **Hex biçimi tutarsız.** Art Direction `1A1010` (# yok), editör `#78417D`. DS veri biçimi `#F0743A` diyor.
- **Yazım tutarsız.** Art Direction "16 colours", editör palet seçicisi "16 colors". Kodda "Enter a name and distinct RGB colours." ile "Distinct opaque colors" bir arada.

---

## 4. Sistem dili ve uygulama dili

Bu ürünün ana UX gerilimi bu. Kod, domain modelini (Source, Candidate, Revision, Asset, Job, Slot, Attempt, Generation Record) **doğrudan arayüz diline** çeviriyor.

**Kanıtlar [ekran + kod]:**
- Başlık: `Edit C-621E  Result C-3DAB ready to approve`. Kullanıcının adlandırdığı şey ("Amber knight") editör başlığında yok, yalnız ID'ler var.
- Buton etiketleri ID taşıyor: `Approve C-3DAB`, `Approve C-DEE0`, `Approve C-F82D` (`main.tsx: approveLabel → "Approve ${shortId}"`).
- Inspector'da üç ayrı durum kartı var: `PNG Checked · 1254×1254`, `Turn Done`, `Approval Not yet · ready to approve`. DS.9'un "üç bağımsız eksen" ilkesi mühendislik açısından doğru, ancak ham hâliyle kullanıcıya sunuluyor.
- Rozetler: `PNG checked`, `turn done`. "Turn" kavramı Codex App-server iç terimi.
- Güvence cümleleri hemen her eylemin altında: "Only C-3DAB is approved. Other Candidates stay unchanged. No PNG is exported.", "Source stays unchanged.", "Approving didn't change the Job." Tek tek doğrular, ama hepsi birlikte **kaygı sinyali** veriyor: uygulama sürekli bir şeyi bozmayacağına yemin ediyor.
- Büyük harfli domain terimleri cümle içinde: "Apply the selected Target Size before approval.", "Choose one Reference. Select Use profile reference, or turn Style Profile Off."

**Değerlendirme:** Kimlik zinciri (DS.9) ürünün omurgası ve **silinmemeli**. Sorun, bunun **birincil katmanda** durması. Kimlik ve eksen bilgisi uzman için *talep edilebilir* olmalı (hover, inspector'ın "Record" bölümü, `⌥` ile açılan detay). Birincil katman ise şu üç soruyu cevaplamalı:
1. Bu ne? (Asset adı ve küçük resim)
2. Hazır mı? (tek birleşik durum: *Hazır · Gözden geçir · Düzelt · Başarısız*)
3. Sıradaki adım ne? (tek turuncu buton, ID'siz fiil)

---

## 5. Akış akış bulgular

### 5.1 Başlatıcı ve proje [kod]
- `ProjectLauncher`: "Game Art Craft" başlığı, "Each project lives in a local folder." metni, Create/Open butonları. Temiz ama ürünün **ne yaptığını** söylemiyor. İlk açılışta değer önerisi (AI'dan oyuna hazır PNG) görünmüyor.
- Proje oluşturulunca Library boş: "Your Library starts here … Import PNG / Generate…". Doğru iki yol sunuluyor; **Import primary, Generate secondary**. Ürünün asıl vaadi AI üretimi olduğu için bu sıralama tartışmalı. Offline/izin durumuna göre dinamik olması daha doğru olabilir.

### 5.2 AI Connection [kod]
- Tanı satırları güçlü: "Needs Codex / Needs app-server / Needs sign-in", "Run in Terminal, then return here and recheck." Bellek kararıyla (`codex login` + Recheck) uyumlu.
- Risk: "General capability", "Last observed turn", "Reported · not yet observed", "Protocol verified" gibi satırlar uzmana yönelik. Yeni kullanıcı için tek bir "Hazır / şu komutu çalıştır" kartının tanı tablosunun **üstünde** durması gerekir.

### 5.3 Art Direction [ekran]
- En iyi görsel yüzey. Ancak alt bardaki "Save palette" disabled ve yanında "Saved to project" yazıyor. Durum doğru, fakat disabled turuncu boşluk ilk bakışta "kaydedilmedi" diye okunabilir.
- "No profile · Optional" kesik çizgili kutuda duruyor ve iyi bir boş durum. Style Profile ile Palette'in ilişkisi ise yalnız metinle anlatılıyor ("Palettes work without a profile").

### 5.4 Generate composer [kod]
- Kopya iyi: "Before you spend", "Runs in the background. Results wait in Jobs › Review.", "Makes a new Asset candidate. Nothing in the Library changes until you approve."
- Hedef ölçü, sanat türü, 1–4 aday, arka plan, palet kilidi ve referans aynı formda. Bellekteki "Output stage" kararıyla uyumlu bir sol panel + stage düzeni var.
- Risk: "Profile Palette Lock / Independent Palette Lock / Use profile palette / No palette / Off for HD" seçenekleri, Style Profile ile Palette'in kesişimini kullanıcıya bir **matris** olarak yaşatıyor.

### 5.5 Jobs ve Candidate Review [ekran]
- Compare görünümü güçlü (bkz. §2).
- **Tekrar:** Compare kartları (S1–S4) ile alttaki "Slots" şeridi (S1–S4) aynı dört öğeyi aynı bilgiyle iki kez gösteriyor. Dikey alanın yaklaşık %15'i tekrar.
- **Çelişen sinyal:** S3 kartında yeşil ✓ (PNG checked) ve sarı "Grid uncertain" birlikte duruyor. Kullanıcı hangisinin karar verdiğini bilemiyor.
- **Buton sırası tutarsız:** Jobs onay panelinde `Approve new Asset` üstte, `Cancel` altta; editör onay panelinde `Cancel | Approve new Asset` yan yana ve Cancel solda.
- Asset adı zorunlu ve boş başlıyor (placeholder "e.g. Lantern keeper"). Prompt ("Knight with a readable sword tip") veya dosya adı varsayılan önerilebilirdi. Her onay bir yazma görevi doğuruyor.

### 5.6 Image Editor [ekran]
- Dock (Inspect, Grid, Scale, Cutout, Alpha, Palette, Eraser | Variant, AI edit) okunur. Sayaç rozeti ve "review" noktası iyi mikro sinyaller.
- **Commit katmanları fazla.** Aynı ekranda dört farklı kayıt fiili var: `Apply remap` (araç), `Save remap Candidate` (taslak), `Discard draft`, `Reset`. Bunlara `Approve C-…` ekleniyor (`color-tools/02`). Kullanıcı "uygula / kaydet / onayla" farkını ezberlemek zorunda.
- **Onay ile görünen önizleme uyuşmayabiliyor (en riskli bulgu).**
  - `art-direction/05`: üst barda turuncu `Approve C-F82D` aktif. Stage ise "Grid 4.0 px · 32×32 · Preview · not applied" ve Validation "Preparing preview" gösteriyor. Onay butonu palet adımını (C-F82D) onaylıyor, ekranda görünen grid önizlemesini değil.
  - `approval/02`: onay paneli "Prepared result 32×32" diyor. Stage ise "Grid 4.0 px · 64×64 · Preview · not applied" ve True size "After · 64×64" gösteriyor.
  - Kullanıcının **gördüğü** ile **onaylayacağı** şey farklı. Kod `BlockedApprove` ile bazı durumları kilitliyor ("Apply the selected Target Size before approval."), ama bu ekranlarda onay açık.
- **Varsayılan zoom küçük asset'te 1:1.** `color-tools/02`'de 4×1 görsel 1:1'de stage'de görünmüyor. 16×16 bir sprite da 1:1'de yaklaşık 1000 px'lik zeminde nokta kadar kalır. Gerçek boyut zaten True size kuyusunda gösteriliyor; stage varsayılanı Fit olabilir (PRD "1:1 kendiliğinden fit'e dönüşmez" diyor, ama bu *açılış varsayılanı* için değil, kullanıcının seçtiği 1:1'in korunması içindir).
- **Gezinme bağlamı:** Editör içinde üst sekmede `Library` aktif kalıyor (00 katman modeliyle uyumlu). Breadcrumb `Library › pixel-grid-soft.png › Candidate` dosya adını gösteriyor, asset adını değil.

### 5.7 Approval [ekran]
- "New Asset · Revision 1 · Goes to Library · Approved Assets" kartı amacı iyi anlatıyor.
- Editörde aynı anda iki Approve var: üstte `Approve C-3DAB` (graphite), panelde `Approve new Asset` (turuncu). Hangisinin "asıl" olduğu belirsiz.

### 5.8 Library ve Asset Detail [ekran]
- Sağ inspector iyi: R2 active / R1, "not exported" rozeti, "Made with: Local fix · from R1", kayıt zinciri ve **tek turuncu Export PNG…**. Ürünün en net "sıradaki adım" ekranı burası.
- Kart etiketi "Amb…ight". 12 karakterlik "Amber knight" ortadan kısaltılmış. DS ortadan kısaltmayı *yollar* için tanımlıyor; asset adına uygulanması okunmayı bozuyor.
- Sol navigasyonda kategoriler (All assets, Candidates, Imported PNGs, Previous revisions) ile bir **araç** (Inspect PNG) aynı listede. Ayrıca "Show project in Finder" altta duruyor.
- Shelf başlığı "Untagged · 1 · 64 px": etiketsiz asset'ler varsayılan grup olarak öne çıkıyor.

### 5.9 PNG Export [kod]
- Kopya son derece titiz: "Read back from disk after writing · not from this preview", "Matches receipt hash", "Every pixel is α 0 or 255". Uzman için mükemmel bir kanıt defteri.
- Risk: "Export receipts", "Historical receipt", "Known history", "Previous vs active". Yeni kullanıcının tek sorusu "dosya oyunuma doğru gitti mi?" ve bu soru, cevabı tek bir **büyük yeşil onay** olmadan bir defterin içinde kalıyor. `export-workspace.css` 1813 satır; renderer'ın en büyük ikinci CSS dosyası. Yüzey ağırlığı ile kullanıcı değeri orantısız olabilir.

### 5.10 Import ve offline [kod]
- "Local import works offline.", "You're offline. Your local projects are available." İyi.
- Durum çubuğundaki sarı `Codex Offline`, offline çalışmayı **bir sorun** gibi gösteriyor. Offline yerel iş meşru bir mod (PRD senaryo 10); nötr ton daha doğru olabilir.

---

## 6. Mikro etkileşim

| Alan | Gözlem | Öneri |
| --- | --- | --- |
| Onay sonrası | Durum değişimi var, geri bildirim anı yok | Onaylanan kartın Library rafına uçması veya violet "Ready" mührü (120 ms, reduced-motion'da statik) |
| Önizleme hesaplanıyor | "Preparing preview" metni, statik kutu | After panelinde ince ilerleme çizgisi; onay butonu bu sürede *neden*iyle kilitli |
| Grid sürükleme | "Nudge pitch or phase until the overlay sits on pixel edges." | Overlay sürüklenirken pitch değerinin canlı mono etiketi; snap olunca kısa vurgu |
| Undo/redo | Status hapında ikonlar var, kısayol ipucu yok (kullanıcı kararı: keycap yok) | Hover tooltip'te fiil + son adım adı ("Undo: Palette remap") |
| Swatch / hex | Kopyalanabilir mi belirsiz | Tıkla-kopyala ve 1 sn "Copied" durumu (DS "tam kopyalanır" diyor) |
| Turuncu primary | Bazı view'larda iki tane | View başına tek primary; ikinci eylem Quiet yüzüne |
| Rozet yoğunluğu | `PNG checked` + `turn done` + ✓ + "Grid uncertain" | Tek birleşik durum rozeti; ayrıntı hover'da |

---

## 7. Yeni kullanıcı ve uzman

| Boyut | Yeni kullanıcı (ilk PNG) | Uzman (günlük üretim) |
| --- | --- | --- |
| Kimlikler | Gürültü; adı görmek istiyor | Değerli; denetim ve geri izleme |
| Eksen ayrımı (PNG/Turn/Approval) | Kafa karıştırıcı | Kritik (belirsiz turn, kota) |
| Güvence cümleleri | İlk 2–3 seferde rahatlatır, sonra gürültü olur | Gürültü |
| Commit katmanları | Hata kaynağı | Esneklik |
| Export defteri | "Oldu mu?" sorusunu cevaplamıyor | Kanıt ve tekrar teslim |

**Çıkarım:** Ürün bugün **uzman varsayılanıyla** tasarlanmış ve yeni kullanıcı için ayrı bir katmanı yok. Ayrı bir "kolay mod" yerine **aşamalı ifşa** daha uygun: birincil katman ad + tek durum + tek fiil; ikincil katman (inspector "Record", hover) kimlik ve eksenler.

---

## 8. Alternatif yönler ve ödünleşimler

### A · "Defteri arkaya al" (önerilen)
Kimlik zinciri ve eksenler aynen kalır, yalnız **katman** değiştirilir. Başlıkta asset adı, butonlarda fiil kullanılır ("Approve as new asset"), tek birleşik durum rozeti gösterilir, güvence cümleleri yalnız ilk kullanımda veya geri alınamaz eylemde çıkar.
- **Artı:** Domain modelini ve testleri bozmaz, düşük maliyetli.
- **Eksi:** ID'leri ezberlemiş uzman (ve verify journey'leri) kısa süre yön kaybedebilir; journey metin seçicileri güncellenmeli.

### B · "Sıcak atölye"
Krom yüzeylere düşük kroma, sıcak bir ton (ör. `oklch(0.24 0.01 60)`). Violet hero "Ready/Approved" anına, turuncu yalnız tek primary'ye ayrılır. Canvas nötr kalır, sanatın renk doğruluğu korunur.
- **Artı:** Kasveti doğrudan azaltır ve kimlik kazandırır.
- **Eksi:** Sanat renk algısını etkileyebilir (çevre rengi etkisi). Bu yüzden yalnız krom değişir, canvas/preview değişmez. Token senkronu gerekir (bellek: tüm Paper klasörü).

### C · "Tek akış şeridi"
Review → Edit → Approve → Export için yatay bir ilerleme şeridi (Library inspector'daki mantığın kabuğa taşınması). Kullanıcı her zaman zincirde nerede olduğunu görür.
- **Artı:** Yeni kullanıcı için "sıradaki adım" sorusunu kalıcı olarak çözer.
- **Eksi:** 00 kabuk kurallarına yeni bir bölge ekler. Uzman için kalabalık yaratır ve MVP2 katman modeliyle (Subject/Item) uyumu ayrıca çözülmeli.

**Öneri:** A + B'nin yalnız "violet hero + tek primary" kısmı. C, MVP2 katman modeli netleşene kadar bekletilmeli.

---

## 9. Öncelikler

**P0, güven ve doğruluk:**
1. **Görünen ile onaylanan eşleşmeli.** Stage'de uygulanmamış önizleme varken onay butonu ya kilitlensin (sebep metniyle) ya da hangi sonucu onaylayacağını küçük resim + ölçüyle butonun yanında göstersin. (`art-direction/05`, `approval/02`)
2. **View başına tek turuncu primary.** (`art-direction/02`, `color-tools/02`)

**P1, anlaşılırlık:**
3. Editör başlığı ve breadcrumb'da asset/dosya adı önde, ID'ler ikincil olsun.
4. Approve butonları ID'siz fiil kullansın; ID inspector'da kalsın.
5. Commit fiilleri sadeleşsin: *Uygula* (araç) ve *Onayla* (Revision). "Save … Candidate" ile taslak ayrımı görünürde birleşsin.
6. Asset adı prompt veya dosya adından önerilsin.
7. Compare görünümünde Slots şeridi gizlensin (Single görünümünde kalsın).
8. Küçük asset için stage açılış zoom'u Fit olsun; 1:1 True size kuyusunda zaten var.

**P2, ton ve parlatma:**
9. Violet hero onay/export başarı anında kullanılsın; tek mikro animasyon.
10. Offline durum rengi nötr olsun (uyarı değil, mod).
11. Hex `#` ile gösterilsin ve "color" yazımı tekleştirilsin (UI dili kararıyla).
12. 9–11 px metinler en az 12 px'e çekilsin; mono yalnız ölçü/kimlik için kullanılsın.
13. Asset adına ortadan kısaltma uygulanmasın, sondan kısaltılsın.
14. Library sol navigasyonundan "Inspect PNG" araç bölgesine taşınsın.

---

## 10. Yanlışlanabilir hipotezler

Her hipotez, ölçülebilir bir eşik ve onu çürütecek sonuçla birlikte verildi. Önerilen ölçüm: 5–8 kişilik görev temelli oturum (Ayşe senaryosu adımları) ve yerel iş kayıtları.

| # | Hipotez | Test | Çürütülür eğer |
| --- | --- | --- | --- |
| H1 | Uygulanmamış grid önizlemesi görünürken onaylayan kullanıcıların çoğu, onaylanan sonucun **görünen** önizleme olduğunu sanar. | `art-direction/05` durumunda onaylatıp "Library'de hangi ölçü göreceksin?" diye sor | ≥%70 doğru ölçüyü (32×32 değil, kaydedilen adım) söylerse |
| H2 | Başlık ve butonlardan ID'ler kaldırılıp asset adı konunca "Review → Approve" görev süresi kısalır ve geri dönüş sayısı azalır. | A/B, 4 adaylık job, ilk onaya kadar süre | Medyan süre farkı <%10 veya hata oranı artarsa |
| H3 | Kasvet algısı renkten çok "olumlu doruk yokluğu" ve uyarı rengi yoğunluğundan gelir. | Aynı ekranın üç varyantı: (a) mevcut, (b) sıcak krom, (c) mevcut + violet "Approved" anı. 7'li ölçekte "boğucu ↔ davetkâr" | (b), (c)'den anlamlı derecede daha iyi puan alırsa (hipotez renk lehine çürür) |
| H4 | Yeni kullanıcılar "PNG checked / Turn done / Approval" üç kartını tek bir "hazır mı?" cevabına çeviremez. | Kartları gösterip "bu aday onaylanabilir mi?" diye sor | ≥%80 3 saniye içinde doğru cevaplarsa |
| H5 | Güvence cümleleri ("Source stays unchanged" vb.) ilk 3 onaydan sonra okunmaz. | Göz izleme veya sonradan hatırlama sorusu | 5. onaydan sonra ≥%50 cümleyi hatırlarsa |
| H6 | Zorunlu ve boş başlayan Asset adı, onay başına ortalama ≥8 sn ekler ve isimlerin çoğu prompt'un kısaltmasıdır. | Yerel kayıt: ad alanına odaklanmadan onaya kadar geçen süre; ad ile prompt benzerliği | Ortalama <4 sn veya isimlerin <%40'ı prompt'a benzerse |
| H7 | Mavi seçim çerçevesi mavi tonlu sanatta seçim durumunu zayıflatır. | Mavi ağırlıklı 4 adayda "hangisi seçili?" sorusu, ilk fiksasyon süresi | Mavi ve kırmızı setler arasında doğruluk/süre farkı yoksa |
| H8 | Küçük asset'lerde (≤32 px) stage'in 1:1 açılması, kullanıcıların ilk eyleminin zoom/Fit olmasına yol açar. | Editör açılışında ilk etkileşim kaydı | <%50 kullanıcı ilk eylem olarak zoom değiştirirse |
| H9 | Commit fiillerinin sayısı (Apply / Save Candidate / Discard draft / Reset / Approve) "kaydettim mi?" belirsizliği yaratır. | Remap sonrası "şu an ne kaydedildi?" sorusu | ≥%75 doğru katmanı söylerse |
| H10 | Export'ta yeni kullanıcı "dosya doğru yazıldı mı?" sorusunu defterden 5 sn içinde cevaplayamaz. | Export receipt ekranı, zamanlı soru | ≥%80 5 sn içinde doğru cevaplarsa |
| H11 | Offline durumunun sarı gösterilmesi, yerel işi engellenmiş sanmaya yol açar. | Offline'da "şu an ne yapabilirsin?" sorusu | ≥%80 yerel araçların açık olduğunu söylerse |

---

## 11. Açık sorular ve doğrulanmamış alanlar

- Generate, AI Connection, Launcher, Export ve Import ekranları görsel olarak doğrulanmadı (test launch hatası). §5.1, 5.2, 5.4, 5.9 ve 5.10 yalnız koda dayanıyor.
- `approval/02`'de onay paneli 32×32 sonucu, stage ise 64×64 önizlemeyi gösteriyor. Bunun kodda bilinçli bir "onay mevcut kayıtlı sonuca bağlıdır" kararı olup olmadığı netleşmeli. Bilinçliyse sorun davranışta değil **sunumda**: onay kartı, stage'deki önizlemenin dahil olmadığını açıkça söylemeli.
- UI dili hâlâ TBD (DS.0). colour/colors ve hex biçimi kararları buna bağlı.
- Dar pencere (DS.3) davranışı görüntülerde yok; jobs.css'te `1733`/`1775` satırlarındaki breakpoint'ler var ama doğrulanmadı.
- Violet hero'nun renderer'da hiç kullanılmaması bilinçli bir erteleme mi, yoksa eksik mi?
