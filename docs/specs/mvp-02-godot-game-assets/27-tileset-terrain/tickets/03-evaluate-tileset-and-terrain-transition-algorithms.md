# 03 — Evaluate Tileset and Terrain Transition Algorithms

**What to build:** Rust çekirdeğinde tileset ve arazi geçişleri için kullanılacak yerel algoritmalar açık karardır. Platformer tileset'i ve çim–toprak geçişi üzerinde seçenekler denenip yazılı olarak karara bağlanır.

**Blocked by:**

- [06.02 Generate Multiple Candidates from Text](../../../mvp-01-single-image-production/06-generation/tickets/02-generate-multiple-candidates-from-text.md) — örnek tile adaylarını üreten üretim.
- [26.02 Verify the Animation Delivery Slice](../../26-godot-clip/tickets/02-verify-the-animation-delivery-slice.md) — önceki teslim diliminin kabul kaydı.

**Status:** verified — yerel kesim yöntemi 27.01, 27.02 ve 28.01 için seçildi (28 Dec 2026)

**Start condition:** Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [26.02 Verify the Animation Delivery Slice](../../26-godot-clip/tickets/02-verify-the-animation-delivery-slice.md)

- [x] Örnek platformer tile setinde tile bölme ve dikiş giderme seçenekleri uygulanır; döşenmiş önizlemede kalan dikişler kaydedilir.
- [x] Çim–toprak geçişi için seçenekler ortak taban tile ile denenir ve geçiş uyumu karşılaştırılır.
- [x] Yazılı karar seçilen algoritmaları ve hangi adımın yerel, hangisinin AI ile yapıldığını içerir.
- [x] Karşı kenar piksel eşitliği, geçiş atlası uyumlu komşuları ve gerçek doku tekrarını ölç; yanlış veya estetik olarak kötü dikiş onay gerektirir.

## Yerel ürün deneyi

macOS ve Codex CLI 0.179.0 ile, ürünün kendi Jobs ve App-server yolundan 11 istek yapıldı. Her Job bir Attempt ile bir PNG getirdi. Üç turn PNG geldikten sonra `interrupted` olarak bitti ve nedeni araştırılmadı. [Kaynaklar, istekler ve tekrar çalıştırma](../../../../../crates/core/tests/fixtures/tileset-strategy/README.md)

### Tile'ları tek istekte çizdirme

| Yol | Sonuç |
| --- | --- |
| Yalnız metin | Farklı boylarda 12 ayrı parça geldi. Tile'lara bölünemedi. |
| 12×6 örnek zemin kılavuzu | 23 tile'ın 23'ü tam. Tile başına 147 kaynak pikseli. |
| 5×5 halka kılavuzu | Yalnız 12 tile tam. Tile başına 250 kaynak pikseli. |
| **7×7 kılavuz** | 23 tile'ın 23'ü tam. Tile başına 179 kaynak pikseli. Dört ayrı görselde aynı sonuç alındı. |

Kılavuzlu altı görselde piksellerin %98,6–99,7'i kılavuzun istediği yerde. Hiçbirinde dış kenara taşma yok. 5×5 yolunda AI bir kareyi daha iri çizer, tile başına düşen çizilmiş piksel artmaz.

### Dikiş giderme

23 tile'ın 144 olası birleşimi (72 yan yana, 72 üst üste) ölçüldü. Dikiş kontrastı, birleşimdeki renk değişiminin tile içindeki değişime oranıdır. 1 değeri dikişin tile'ın içi gibi göründüğünü, çok düşük değer bulanıklığı gösterir.

| Seçenek | Uyan birleşim | Kontrast: orman / katmanlı kar / düz kar / HD yosun | Görsel sonuç |
| --- | --- | --- | --- |
| Yalnız böl | 0 / 144 | 0,85 / 2,11 / 1,01 / 1,55 | Örnek zeminde 67 dikiş işaretlendi. |
| Kenarları yumuşat | 144 / 144 | 0,21 / 0,51 / 0,20 / 0,19 | Dikişte bulanık şerit ve 115–177 yeni renk (piksel sanat). |
| Çeyreklerden birleştir | 144 / 144 | 0,79 / 1,28 / 0,63 / 0,75 | Dikiş temiz, ancak 23 tile yalnız 13 çizimden gelir ve tekrar artar. |
| **Ortak parça ve en az görünen kesim** | 144 / 144 | 0,80 / 1,18 / 0,59 / 0,75 | Dikiş görünmüyor. Piksel sanatta yeni renk yok ve her tile kendi çizimini korur. |

Aynı yöntem 47'lik sette 338 / 338 birleşim verdi. İnce parçalar ve altı ek tile istek yapmadan üretildi. [Orman](../../../../../crates/core/tests/fixtures/tileset-strategy/joins-platform-guide-7x7.png) · [Katmanlı kar](../../../../../crates/core/tests/fixtures/tileset-strategy/joins-platform-snow.png) · [Düz kar](../../../../../crates/core/tests/fixtures/tileset-strategy/joins-platform-snow-even.png) · [HD yosun](../../../../../crates/core/tests/fixtures/tileset-strategy/joins-platform-moss-hd.png) · [İnce parçalar ve ek tile'lar](../../../../../crates/core/tests/fixtures/tileset-strategy/local-tiles.png) · Her karşılaştırmada sol üst yalnız böl, sağ üst yumuşat, sol alt çeyrekler, sağ alt seçilen yöntemdir. Kalan dikişler kırmızıdır.

### Kesintisiz doku

64×64 dokuda karşı kenarlarda farklı kalan piksel sayısı (sol–sağ / üst–alt) ve dikiş kontrastı:

| Seçenek | Çim | Toprak | HD kaya |
| --- | --- | --- | --- |
| Yalnız istemle iste | 62 / 61, 0,58 | 61 / 61, 0,76 | 64 / 64, 2,07 |
| Düz kırp | 64 / 61, 1,05 | 63 / 58, 1,57 | 64 / 64, 1,54 |
| Yumuşat | 0 / 0, 1,00 | 0 / 0, 0,89 | 0 / 0, 0,95 |
| **En az görünen kesim** | 0 / 0, 1,04 | 0 / 0, 0,90 | 0 / 0, 0,98 |

Yumuşatma piksel sanatta 4–9 yeni renk ekledi, kesim hiç eklemedi. Işık dağılımı köşeler arasında en çok 3,8 düzey değişti, bu yüzden ışık düzeltmesi eklenmedi. [3×3 döşenmiş karşılaştırma](../../../../../crates/core/tests/fixtures/tileset-strategy/textures.png): sütunlar düz kırpma, yalnız istem, yumuşatma ve kesim.

### Çim–toprak geçişi

Üç seçenek aynı hazırlanmış çim ve toprak tile'ından 32×32 ölçüde üretildi. Her atlas 16 köşe durumu ve iki orta biçimle 32 tile içerir.

| Seçenek | Eşit komşu (yatay / dikey) | Yeni renk | Görsel sonuç |
| --- | --- | --- | --- |
| **Köşe durumundan düzensiz sınır** | 256/256 / 256/256 | 0 | Doğal, keskin sınır. |
| Saydam geçiş | 256/256 / 256/256 | 7.631 | Bulanık ve paleti bozar. |
| Çeyrek kareler | 256/256 / 256/256 | 0 | Basamaklı, yapay sınır. |

[Geçiş karşılaştırması](../../../../../crates/core/tests/fixtures/tileset-strategy/transitions.png): soldan sağa düzensiz sınır, saydam geçiş, çeyrekler.

## Karar

| Adım | Nerede |
| --- | --- |
| 7×7 kılavuzu çizme | Yerel |
| Zemin görselini veya doku kaynağını üretme | **AI**, set veya doku başına bir istek |
| Arka planı kaldırma, 23 tile'a bölme, eksik tile'ı bulma | Yerel |
| Dikişleri giderme ve birleşimleri ölçme | Yerel |
| Eksik tile'ı çeyreklerden tamamlama, ince parçalar, ek tile'lar | Yerel |
| Eksik tile'ı yeniden çizdirme | **AI**, yalnız kullanıcı isterse |
| Dokuyu kesintisiz yapma ve ölçme | Yerel |
| Arazi geçiş atlası | Yerel, 28.01 uygular |

- **Dikiş.** Her kenar türü için görseldeki gerçek birleşimlerden en tipik olanı ortak parça seçilir. Her tile kenarda bu parçayı, içeride kendi çizimini gösterir. İkisi en az görünen yoldan kesilir. Ortak bant tile'ın altıda biri, en az 3 pikseldir.
- **Doku.** Tile'dan büyük kaynağın devamı, karşı kenara aynı kesimle bindirilir. Bant tile'ın dörtte biridir. HD'de kesim en çok 4 piksel yumuşatılır.
- **Eksik tile.** 1, 2, 12 ve 16 numaralı dış köşeler başka tile'dan tamamlanamaz. 27.01 bunlar için yeniden üretmeyi önermelidir.
- **Tek sayılı ölçüler.** Yarım aşağı yuvarlanır, fazla piksel sağ ve alt çeyreğe gider. 16–512 piksel desteklenir.
- **Geçiş.** Ortak kenar değerleri yalnız iki köşeden gelir. Orta biçim kenara dokunmaz. Deney kodu test desteğindedir, ürün kodunu 28.01 yazar.

### Ölçütler

| Ölçüt | Tanım ve neden |
| --- | --- |
| Tile eksik | Kılavuzun zemin istediği dört çeyrekten birinde görünür alan %50'nin altında. Bunun altı çizilmemiş bir deliktir. Yanlış biçim birleşim ölçümünde çıkar. |
| Dış kenar temiz | Açık kenarın en dış piksel çizgisinde alfa 0. Tek piksel bile boşluğa bitişik çizgi bırakır. |
| Birleşim uyuyor | Birbirine değen iki piksel çizgisi RGBA olarak birebir eşit ve iki tarafta da çizim var. İki saydam piksel yalnız zeminin açık olduğu uçtan başlayan bir dizide eşit sayılır; dizinin sınırını çizim belirler: iki tile'ın o yöndeki açık kenarında, kenarın orta yarısında, zeminin başladığı en derin yer, artı tile'ın onda biri (birleştirmenin dış çizgiyi kaydırabildiği en büyük adım), artı düzensiz çizim için bir piksel. Zemin olan uçta ve çizginin ortasında saydam piksel deliktir, uymuyor sayılır. Sabit bir pay yetmez. İlk kural tile'ın sekizde biriydi ve 27.02 sonrası elle denemede gelen, zemini daha aşağıdan başlayan görselde ([platform-moss-low](../../../../../crates/core/tests/fixtures/tileset-strategy/README.md), açık dizi 9 / 64) uyan 29 birleşimi kırık saydı. Dokunulmamış setler ve onaylı tasarımın çizimi bu tanımla 144 / 144 ve 338 / 338 verir. |
| Kenar reddi | Dış hat tile'ın onda birinden fazla kayıyorsa dikiş gizlenmez. Kılavuzun boşluk payı bu kadardır. Birleşim uymuyor diye bildirilir. |
| Kenar pikseli sıçraması | Dokunun karşı kenar çizgilerinde RGBA olarak eşit olmayan veya saydam olan piksel sayısı. Dokuda açık kenar yoktur, bu yüzden silinmiş her kenar pikseli sıçramadır. Eşik 0'dır, çünkü eşit çizgi her düzenlemeden sonra kesin olarak yeniden ölçülür. Bedeli tile başına bir yinelenen çizgidir. |

### Sınırlar

Eşit kenar güzel görünüm garantisi değildir. Katmanlı kar örneğinde 144 birleşimin tümü uyduğu hâlde koyu lekeler her tile'da tekrarlanıyor. Bu yüzden istem katman, şerit ve iri ayrıntı istemez. Uymayan veya çirkin bulunan dikiş, kullanıcının açık onayı olmadan geçmez. AI'ın çizdiği piksel boyu istenen ızgaraya tam uymaz. 64 piksellik tile'da yaklaşık 22–24 çizilmiş piksel vardır. Arka plan rengine yakın mor veya pembe sanat denenmedi. Geçişler yalnız çim–toprakta ve 32×32'de denendi. Taş–kar, 64×64 ve Godot arazi fırçası 28.01 ile 29'da doğrulanır.

## Doğrulama

Çevrimdışı replay sekiz testle kayıtlı görselleri ve ölçümleri yeniden üretip karşılaştırdı. On dört davranış testi 16–128 piksel ölçülerini, tek sayılı ölçüleri, eksik tile'ı, uymayan birleşimi ve iptali sınadı. `cargo fmt --check`, `cargo clippy` ve `bun run format:check` geçti. Tüm çekirdek testlerinin birlikte koşusunda ilgisiz `usage_limits` testi beş saniyelik bekleme sınırını bir kez aştı, tek başına üç koşuda da geçti. Arayüz, `bun run verify` ve paketli Electron bu ticket'ta çalıştırılmadı, çünkü ürün akışına henüz bağlanmadı.

[Phase Specification](../spec.md)
