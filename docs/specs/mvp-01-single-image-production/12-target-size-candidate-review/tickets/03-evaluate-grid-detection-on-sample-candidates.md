# 03 — Evaluate Grid Detection on Sample Candidates

**What to build:** Codex yolundan gelen GPT Image adaylarında otomatik grid tespitinin doğru piksel ölçüsünü bulup bulmadığı, yumuşak kenarlı adaylarda önizlemenin güvenilirliği ve belirsiz tespitin işaretlenme ölçütü (EDIT-008, GEN-026) örnek adaylarla karara bağlanır.

**Blocked by:**

- [06.02 Generate Multiple Candidates from Text](../../06-generation/tickets/02-generate-multiple-candidates-from-text.md) — gerçek Codex yolundan gelen örnek adaylar.
- [10.01 Correct the Pixel Grid](../../10-pixel-grid-scaling/tickets/01-correct-the-pixel-grid.md) — otomatik grid düzeltmesi.

**Status:** kalibrasyon ve yerel Grid kılavuzu doğrulandı, gerçek sağlayıcıyla bütünleşik kabul açık

- [x] Codex yolundan gelen en az 4 adaylık örnek sette otomatik tespitin bulduğu piksel ölçüsü ve kayma, elle belirlenen doğru değerlerle karşılaştırılıp kaydedilir.
- [x] Yumuşak kenarlı adaylarda hedef ölçü önizlemesinin güvenilirliği değerlendirilir; 4 adayın önizlemesinin yeni AI işi açmadan hazırlandığı doğrulanır.
- [x] Belirsiz tespitin işaretlenme ölçütü ve elle girilen piksel ölçüsüyle önizlemenin yenilenmesi örnek adaylarla sınanır; sonuç yazılı karar olarak kaydedilir ve açık kararlar belgesindeki madde güncellenmek üzere işaretlenir.
- [x] Grid guide kullanılan ve kullanılmayan örneklerde iki eksen güveni, exact hedef ölçü ve manuel düzeltme sonucu karşılaştırılır.

## Karar ve yerel kanıt (10 Aralık 2026)

Kaynaklar: [özgün Codex PNG'leri, guide ve hash/provenance](../../../../../crates/core/tests/fixtures/real-grid/README.md) · [32×32 karşılaştırma](../../../../../crates/core/tests/fixtures/real-grid/calibration/comparison.png). Opt-in 06.02 dört şövalye denemesinin geçici Project/journal'ı yeniden başlatmadan sonra bulunamadı; arşivdeki üç gerçek App-server sonucu ve korunan Project X'in bir gerçek üç-slot pixel-art Job'undan üç özgün Source ile altı örnek kullanıldı. Bu örnekler 06.02'deki dört şövalye olarak sunulmaz. Hiçbir yeni AI isteği, kota kullanımı, varsayılan native size/quality veya dağıtım yoktur.

### Ölçüm

Kaynak koordinatlarında tam çözünürlükte sınırlar cetvelle elle incelendi; önceki guide deneyinin bağımsız ölçümü de karşılaştırıldı. Düzenli grid yoksa doğru bir global pitch/phase **yoktur**; manuel deneme değerleri gerçek grid ölçüsü veya doğrulanmış seçim olarak sunulmaz. X/Y değerleri Source pikseli, phase her eksende `[0,pitch)` aralığındadır (0 ile pitch'e yakın değerler komşu sınırı temsil eder).

- Guide'lı iksirde sol siluet sınırları yaklaşık X=157,196,235,274,313,352,392 ve üst hücre sınırları Y=39,78,117,157,196,235,274; her eksende yaklaşık 39.25 px ve phase yaklaşık 0 (veya pitch'e yakın). Arşiv bağımsız ölçümü 39.34375 / 39.34375, phase 37.0086 / 36.7726. Manuel denemede önceki ölçüm çeyrek piksele yuvarlandı.
- Guide olmayan taslakta üst kontur X=419,455,501,753,799,834; Y=109,142,180,255,328,458,485. Örneğin 36 ve 46 px'lik farklı X adımları ve gövdede yer değiştiren sınırlar tek düzenli grid olmadığını gösterir. Manuel yaklaşık değerler önceki reddedilen taslak ölçümünden alındı.
- Guide olmayan yeşil taşta sol üst kontur X≈295,322,349,375,402,432; Y≈274,302,328,358,386,414,441,472. Yerel adımlar yaklaşık 28 px; iç facet'lerde farklı ölçeklerde eğik/merdivenli çizgiler var. Global 28 px grid doğrulanamadı; X phase 12, Y phase 22 yerel kontur denemesi.
- Üç gerçek karakterde yüz, saç, kıyafet ve siluet konturları farklı genişliklerde, eğik ve anti-aliased; tekrarlanan iki eksenli hücre lattice'i yok. Elle kare pitch seçimi uzun Source ekseninin 32'ye oranının yuvarlanmasıdır; phase=0 başlangıç denemesi, doğruluk iddiası değildir. Bu seçim oranı koruyan pad için X/Y'yi eşit tutar.

| Source (guide) | Elle doğru global grid; deneme pitch X/Y; phase X/Y | Otomatik öneri pitch X/Y; phase X/Y | X/Y edge fraction | X/Y güven skoru | X/Y ayrı sınır desteği | Karar |
| --- | --- | --- | --- | --- | --- | --- |
| clean-guided (evet) | ≈39.25/39.25, phase≈0 (wrap); deneme 39.25/39.25; 37/36.75 | 39.25/39.25; 38.25/38.25 | .721/.729 | .696/.704 | 23/26 | güvenilir grid; bloklar tutarlı |
| uncertain-draft (hayır, genel referans) | global yok; 36/31; 16/21.75 | 19/20; .5/9.5 | .321/.352 | .181/.226 | 12/13 | belirsiz |
| unguided-gem (hayır) | global yok; 28/28; 12/22 | 14/27.5; 10.5/0 | .408/.364 | .229/.279 | 17/13 | belirsiz |
| character-a (hayır) | global yok; 43/43; 0/0 | 12/12; 1.5/1.5 | .341/.338 | .096/.092 | 0/0 | belirsiz |
| character-b (hayır) | global yok; 41/41; 0/0 | 12/12; .5/2.5 | .342/.340 | .098/.095 | 0/1 | belirsiz |
| character-c (hayır) | global yok; 41/41; 0/0 | 13/12; 12.5/.5 | .322/.345 | .096/.101 | 1/1 | belirsiz |

Tabloda belirsiz eksen için öneri sadece ölçüm kanıtıdır; renderer'a güvenilir grid diye aktarılmaz. Altı otomatik ve altı manuel PNG yeniden decode edildi; tamamı exact 32×32. Mevcut 10.01 regresyonu clean için 16/32/64/128, draft için 32/64 exact ölçüleri de doğrular.

### Görsel güvenilirlik / guide karşılaştırması

- Guide'lı iksirde otomatik hücre örneklemesi konturu, sıvı basamaklarını ve tıpayı okunur tutar. Manuel phase değişince alt kenar ve highlight değişir, otomatik de manuel de onay değildir. Gerçek gönderilmiş 1024×1024 guide arşivdeki 32×32 logical guide'ın exact nearest 32× kopyasıdır.
- Guide kullanılmayan kırmızı iksirde otomatik alan örneklemesi silueti korur ama kenarlar bulanıklaşır; manuel deneme daha keskin kontur ve sarı halka verir, tıpa ve highlight ayrıntısı değişir. Yeşil taşın otomatik önizlemesi formu korur ama küçük facet'ler ve ucu yumuşar; manuel kontur denemesi parlak köşeleri seçer fakat iç çizgileri kusurlu bırakır.
- Üç yumuşak kenarlı karakterde alan örneklemesi genel poz, renk ve silueti korurken yüz, ekipman ve ince uçlar kaybolur. Manuel grid bazı kenarları keskinleştirir fakat kopuk pikseller, renk değişimi ve okunabilirlik kaybı da üretir. Bu Source'larda elle 32×32 hazırlama dahi onay garantisi değildir; kullanıcı daha uygun Candidate/Target Size seçmelidir.
- Bu gözlemsel set, guide'ın düzenli lattice için yararlı bir işaret olabileceğini gösterir; farklı görseller/üretim koşulları nedeniyle guide etkisinin nedensel ölçümü veya bütün Codex çıktılarında doğruluk garantisi değildir.

### MVP güven ölçütü

Rust `editing` görünür, premultiplied RGBA kenar enerjisini her eksende ayrı katlar (tam pitch 2–128 px; 12–128 px aralığında 0.25 px kesirli pitch, olası phase). **İki eksenin her birinde** pencere içi enerji oranı ≥0.65, baseline'a göre normalize skor `(oran − pencere payı)/(1 − pencere payı)` ≥0.50, toplam enerjinin ≥0.005'ini taşıyan en az üç **ayrı** grid sınırı şarttır. Ardından görünür hücre içlerinde premultiplied fark eşiğini (tam ölçek karesinin 1/4'ü) aşan piksel oranı ≤%20 olmalıdır. Bir eksen veya blok testi başarısızsa `detectedGrid: null` → **Grid uncertain / review required**; otomatik alan örneklemesi, açık manuel pitch/phase varsa hücre merkezi ve nearest fit. Exact Target Size tek başına güven değildir. Sayılar kalite skoru veya istatistiksel doğruluk olasılığı değildir; yeni örnekler eşiği tekrar kalibre edebilir.

Kalibrasyonda bir hata bulundu: iki yumuşatılmış siluet sınırı, komşu binler iki ayrı sınır sayıldığında yanlış güvenilir grid üretebiliyordu. Önce başarısız olan regresyon (64×64 tek dikdörtgen; eski 16×16 pitch/12 phase), ayrı fiziksel sınırların sayımıyla düzeldi. Rust `inspect_pixel_grid_with_evidence` aynı ürün tespitini ölçümle birlikte verir; `inspect_pixel_grid` ve `apply_pixel_grid` aynı kararı kullanır. IPC/Zod, renderer state, native binding ve yeni bağımlılık yok; v2 algoritma sürümü yeni yerel kayda yazılır, v1 PNG/tarifler yeniden açılabilir. `image/png`, Project lease, immutable Source, Serde sürümlü tarif, mevcut SHA-256 ve SQLite journal Tech Stack sahipliğinde kalır. Sonraki 12.01/12.02 güven kararını yeniden hesaplamadan kullanır; yalnız seçili Candidate'ın manuel ayarını uygular.

**Guide önceliği.** Kullanıcı Grid aracında Project içinden açıkça onaylı bir Revision seçer. Rust PNG ve kimliği doğrular. Onaylı Grid tarifinin mantıksal ölçüsü, tarif yoksa desteklenen Revision ölçüsü kullanılır. Kaynak üzerinde bu ölçüden türeyen pitch iki eksende güven ve blok tutarlılığını geçerse öne alınır. Aksi durumda genel tespit çalışır, elle verilen pitch ve phase son sözü söyler. Grid tarifi Revision kimliğini ve mantıksal ölçüyü saklar. Arşivlenmiş gerçek AI karşılaştırması ve yerel kılavuz doğrulaması ayrı kanıtlardır. [Rust regresyonu](../../../../../crates/core/tests/pixel_grid.rs)

### Doğrulama

- [Tekrarlanabilir Rust deneyi](../../../../../crates/core/tests/fixtures/real-grid/README.md#reproduction): altı Source SHA-256, iki eksen, review/accepted kararları, decode edilen 32×32 RGBA fixture karşılaştırması, 12 ayrı yerel sonuç, değişmeyen Source'lar ve önizlemeler, boş Generation Job journal, Project yeniden açılışı.
- Doğrulama (macOS arm64): kilitli Bun kurulumu, `bun run verify` (154 Vitest, 25 rapor testi, Rust workspace/Clippy), `cargo test -p gameartcraft-core --locked --test pixel_grid` (16/16), `bun run package:smoke`, gizli `bun run test:packaged apps/desktop/tests/pixel-grid.e2e.test.ts` (1/1), `bun run knip`, `bun run workflow:lint` geçti. Paketli tüm Electron senaryoları, hosted CI, imzalı dağıtım ve Windows/Linux doğrulaması bu karar ticket’ında çalıştırılmadı.
- Yeni test seams: fazın onaylı Rust editing/Project entegrasyonu ve manuel karar kanıtı; aynı yumuşatılmış tek-siluet regresyonu. Yeni UI/IPC davranışı bu ticket kapsamında yok.

**Nihai entegrasyon:** [12.02 doğrulama kaydı](02-adjust-an-uncertain-grid-manually.md#nihai-entegrasyon-doğrulaması-10-aralık-2026) düzeltilmiş son ürün koduyla bu ticket'ın testlerini de kapsar.

## #133 ile tekrar kalibrasyon (21 Aralık 2026)

Aynı yerel Codex App-server 0.179.0 ve aynı kullanıcı tarifiyle 32×32 hedefte dörder aday üretildi. Eski prompt `ffd4b31e` üzerinden gönderildi. İlk prompt değişikliği Pixel art yönüne mantıksal ölçüyü, net silüeti, sınırlı paleti ve eşit kare pikselleri ekledi. İki işte de saydam zemin istendi. Referans, Style Profile, palet kilidi ve grid guide kullanılmadı. Sekiz turn tamamlandı. Her gerçek Source'un hash'i Generation Record ile doğrulandı.

Aynı Rust `inspect_pixel_grid_with_evidence` ve `preview_pixel_grid` işlevleriyle Pad önizlemesi alındı. Aşağıdaki ölçüler Source pikselidir. Manuel değerler eski grupta uzun kenarın 32'ye oranından, yeni grupta ölçülen kontur adımlarından seçildi. Bunlar yerel denemelerdir. Örneğin Yeni 2'nin üst konturu 60, 93, 128, 162 satırlarında basamak gösterirken gövde kenarları başka aralıklar gösterdi. İlk denemenin 3. Source'unda üst konturda 475, 495, 513 ve 531 sütunları görüldü. Hiçbir Source'ta tutarlı bir global grid doğrulanmadı.

| Source | PNG | Otomatik pitch X/Y | Otomatik phase X/Y | Enerji X/Y | Güven X/Y | Sınır X/Y | Manuel pitch X/Y | Manuel phase X/Y | 1:1 okunabilir |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Eski 1 | 1312×1199 | 16/16 | 3.5/10.5 | .312/.327 | .137/.156 | 4/7 | 41/41 | 0/0 | Evet |
| Eski 2 | 1300×1210 | 12/13 | 10.5/3.5 | .402/.355 | .179/.140 | 7/7 | 41/41 | 0/0 | Evet |
| Eski 3 | 1288×1221 | 12/13.5 | 2.5/10.5 | .362/.332 | .125/.120 | 5/6 | 40/40 | 0/0 | Evet |
| Eski 4 | 1312×1199 | 14/12 | 2.5/11.5 | .340/.387 | .140/.159 | 7/14 | 41/41 | 0/0 | Evet |
| Yeni 1 | 1261×1247 | 20/12 | 8.5/1.5 | .292/.400 | .155/.177 | 12/12 | 25.5/25.5 | 7/2.5 | Evet |
| Yeni 2 | 1254×1254 | 12/12 | 2.5/7.5 | .407/.409 | .187/.189 | 12/14 | 33/33.75 | 16/26.25 | Evet |
| Yeni 3 | 1536×1024 | 18.5/17 | 1.5/3.5 | .434/.464 | .314/.337 | 19/22 | 18.25/18.25 | .5/1.25 | Hayır |
| Yeni 4 | 1261×1247 | 13/14 | .5/11.5 | .367/.347 | .156/.149 | 11/11 | 24/30.75 | 12/15.5 | Evet |

Otomatik önizlemeler karışık sırada, açık ve koyu zeminde gerçek 32×32 ölçüde incelendi. Kask, kılıç ve kalkan silüetten ayırt edilebiliyorsa aday okunabilir sayıldı. Yeni 3'te geniş saydam kenar boşluğu karakteri küçülttü ve kılıç ayrıntısı kayboldu. Otomatik grid güven kapısı eski ve yeni örneklerde 0/4 kaldı. 1:1 okunabilirlik bu şövalye örneğinde 4/4 ve 3/4 çıktı. Her iki yöntemde de sekiz önizlemenin tümü tam 32×32. Yerel önizlemeler Source'ları değiştirmedi ve yeni AI işi açmadı. [Şövalye karşılaştırması](../evidence/issue-133-knight-comparison.png)

### 16×16 NPC karşılaştırması

İkinci örnek, sivri şapkalı, fener ve eğri asa taşıyan bir bataklık cadısı NPC'siydi. Eski prompt ve ilk değişiklik aynı tarifle, dörder bağımsız turn ve saydam arka planla sınandı. Okunabilirlik için şapkanın, asanın ve fenerin otomatik 16×16 önizlemede birbirinden ayırt edilmesi arandı. İlk karşılaştırmada iki grupta da otomatik grid geçişi ve 1:1 okunabilirlik 0/4 kaldı. İlk değişiklikte en güçlü adayın iki eksen güveni .388/.326'ya ulaştı. Manuel önizlemeler yerel hücre örneklemesinin etkisini gösterdi. [İlk NPC karşılaştırması](../evidence/issue-133-witch-first-prompt.png)

Bunun üzerine prompt, tam silüetin küçük kenar boşluğuyla kadraja yayılmasını ve ayırt edici parçaların kontrast düz renk kümeleriyle çizilmesini istedi. Sert kenar yönü antialiasing, degrade ve ince doku kısıtlarıyla açıklaştırıldı.

Son prompt aynı NPC tarifi ve ayarlarla dört yeni Source üretti. Dört turn tamamlandı. İki inceleme, grup adlarını gizleyerek otomatik önizlemeleri 1:1'de değerlendirdi. Son 4'te sivri şapka, eğri asanın ucu ve karşı taraftaki parlak fener iki incelemede de ayırt edildi. Diğer üç yeni adayda fenerin gövdeden ayrışması konusunda ortak olumlu karar çıkmadı. **Ortak 1:1 okunabilirlik sonucu eski prompt'ta 0/4, son prompt'ta 1/4.** Eski ve son grupta grid güven kapısı 0/4 kaldı. Tek tarifle yapılan bu karşılaştırma örnek düzeyinde kanıttır. [Son NPC karşılaştırması](../evidence/issue-133-witch-final-prompt.png)

| Source | PNG | Otomatik pitch X/Y | Otomatik phase X/Y | Enerji X/Y | Güven X/Y | Sınır X/Y | Manuel pitch X/Y | Ortak 1:1 kararı |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Eski 1 | 1217×1293 | 4/12 | 2/3.5 | .585/.337 | .170/.091 | 0/0 | 81/81 | Belirsiz |
| Eski 2 | 1192×1320 | 12/12 | 2.5/.5 | .339/.339 | .094/.094 | 0/0 | 83/83 | Belirsiz |
| Eski 3 | 1218×1291 | 12/4 | 9.5/1 | .338/.586 | .092/.172 | 0/0 | 81/81 | Belirsiz |
| Eski 4 | 1220×1289 | 12/12 | 1.5/9.5 | .341/.338 | .096/.092 | 0/0 | 81/81 | Belirsiz |
| Son 1 | 1254×1254 | 24/23 | 13.5/20.5 | .420/.299 | .329/.184 | 15/6 | 78/78 | Sınırda |
| Son 2 | 1254×1254 | 26/12 | 3.5/9.5 | .276/.420 | .172/.204 | 4/14 | 78/78 | Sınırda |
| Son 3 | 1254×1254 | 24.5/12 | 3.5/7.5 | .290/.378 | .181/.146 | 8/7 | 78/78 | Sınırda |
| Son 4 | 1263×1245 | 13/12 | 4.5/4.5 | .369/.393 | .159/.167 | 5/6 | 79/79 | Okunabilir |

Manuel denemede uzun Source kenarının 16'ya oranı en yakın tam piksele yuvarlandı ve iki eksende phase 0 seçildi. Bu değerler ölçülmüş bir global grid değildir. Sekiz Source'un otomatik ve manuel Pad önizlemeleri tam 16×16 olarak decode edildi. Source hash'leri ve Generation Record doğrulandı. Yerel önizleme çalıştırmaları boş bir Job journal ile tamamlandı. 12.03 güven eşiği korundu.

[Phase Specification](../spec.md)
