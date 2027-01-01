# 04 — Verify UI and VFX Delivery

**What to build:** Aynı örnek proje üzerinden [MVP 2 senaryosunun](../../../../prd/mvp-02-godot-game-assets.md#senaryo) paketli ve çevrimdışı kabul kaydını hazırla. İlk üç kontrolün kanıtlarını ilişkilendir.

**Blocked by:**

- [39.03 Check Color Fringing and Transparency on Two Backgrounds](03-check-color-fringing-and-transparency-on-two-backgrounds.md)
- [38.01 Godot 4 UI Theme Delivery](../../38-godot-theme/tickets/01-godot-4-ui-theme-delivery.md)

**Status:** implemented — verified on a locally packaged Windows Electron with fake Codex and Godot 4.8. The packaged macOS run and a run with every process off the network are open, so MVP 2 acceptance stays open (1 Jan 2027)

**Start condition:** Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [34.02 Verify Character Consistency Across Views and Motion](../../34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md)

- [x] İki genişlikte yazısız paneli ve başlıklarını doğrula. Üç düğme durumunu onayla, manifest yollarını aç ve yalnız değişen durumu aynı Godot sahnesine yeniden teslim et.
- [x] Tek şeffaf büyü sheet’i kar ve mağara zemininde oynatılır. Dış halkanın rengi ve kademeli saydamlığı iki zeminde de korunur.
- [ ] Ağ ve Codex oturumu kapalıyken paketli uygulamada mevcut projeyi aç. Kayıtlı girdilerden timeline/onion skin, hizalama, sprite sheet, dikiş ve eski atlas önizlemesi, 9-slice, iki zeminde VFX kontrolü ve yerel Godot teslimini doğrula. İş günlüğünde AI gönderimi yoktur.
- [x] Yürüyüş, arazi, karakter, UI, VFX ve çevrimdışı sonuçları kullanılan girdiler ve kanıt konumlarıyla kaydet. Açık koşulsuz ölçüt varsa MVP 2 kabulü açık kalır.

**Kabul kanıtı (31 Aralık 2026).** [39.04 kaydı](../evidence/39-04-acceptance.md) sonuçları, girdileri ve dört dilimin kanıtlarını içerir. Üçüncü ölçütteki işlerin hepsi paketli Windows uygulamasında geçti. Yayımlanan platform macOS olduğu için ölçüt, aynı yolculuk paketli macOS uygulamasında geçene kadar açık kalır. Bilgisayarın ağı kesilmedi, uygulama çevrimdışı moda alındı. Bu yüzden MVP 2 kabulü de açıktır.

## Windows denemesi · 31 Aralık 2026

Önceki dilimlerin kayıtları [yürüyüş](../../26-godot-clip/tickets/02-verify-the-animation-delivery-slice.md), [arazi](../../29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md) ve [karakter](../../34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md) ticket’larında. Bu denemede Windows Electron ASAR, kontrollü Codex yanıtları ve Godot 4.8 kullanıldı. Yerel kanıt dizini çalışma ağacının yanındaki `audit-b8bcb64c`. Ekranlar `Windows-evidence7.zip` içinde.

- `whole7c` projesinde Knight yürüyüşü, Goblin reskin ve sekiz yönün ardından Brass UI Kit, Forest Ward ve iki arazi oluşturuldu. `full7-direction-delivery.log` tek kuzeybatı değişimini, `full7-terrain7.log` Grass değişince Snow Stone'un güncel kaldığını gösterir. Atlaslar ayrı Godot deneme sahnelerinde kontrol edildi.
- `full7-theme7.log` ve `manifest7.txt` ile 64 × 60 ve 160 × 60 panellerde 8 piksel köşeler, ayrı başlıklar, Ready, Waiting ve Unavailable onayları ve beş PNG'nin SHA-256 değerleri doğrulandı. Waiting tesliminde yalnız o PNG ve manifest değişti. Aynı sahne güncellemeyi aldı.
- Forest Ward için üç parça ve tek üretim kullanıldı. `full7-fullfx7.log` koşusunda işlevsel adımlar bitti ancak kapanış 10 saniyeyi aştı. Aynı akışın `fx7b.log` koşusu geçti. `offline7final.log` üç adayın sekizer karesinde iki zemin için kaynak ve kare eşliğini kaydeder. `engine7.log` ayrı motor testinde 16 karşılaştırmada sıfır farklı piksel gösterir.
- `offline7final.log` iki turda 10/10 geçti. Timeline, onion skin, pivot, altı karelik sheet, iki yönde dikiş, atlas, nine-slice, VFX ve düzenlenmiş Theme'i onayla değiştirme sınandı. Her açılışta 31 işin proje, klasör, iş ve istek kimlikleri ile sağlayıcı sayacı korundu. Renderer ağı kapatıldı ve oturumsuz test sağlayıcısı kullanıldı. Sistem genelinde ağ kesilmedi.

Bu koşuda yürüyüşün tek kare yenilemesi ve aynı boyalı haritanın yeniden teslimi `whole7c` içinde tekrarlanmadı.

## Windows birleşik denemesi · 1 Ocak 2027

Yerel kanıt kökü `../audit-b8bcb64c/run3904`. Önceki örnekler korunarak `sample/project` (Approved Knight Acceptance, `aa7b730a-1cb2-4f37-b316-d7753437889f`) ve `sample/godot-clip` kullanıldı. Gizli Electron (`GAC_BACKGROUND_TEST=1`), sahte Codex ve Godot 4.8 ile çalışıldı. `bench7` paket kopyasının `app.asar` SHA-256 değeri `5c7bfca3c1e1895d6cf70a60a974bb06dedffc743f0b89f642140cc7c7d76499`. Bu kayıt arşiv paketine ait. Yerel eklenti Rust kaynaklarından eskiydi ve yeniden derlenmedi. Aşağıdaki koşu dizinleri `test-results/verify-gameartcraft/` altında.

- **Yürüyüş** · `clip2.log`, `2026-12-31T21-49-31-361Z`. Onaylı Knight için F2 yenilendi (`f2-before.png`, `f2-redrawn.png`). F3 gizlendi. Godot F1, F4, F2 sırasını ilk teslimde 160, 80, 80 ms ile oynattı. Yeniden teslimde sahne ve ayak konumu (128, 151) korundu. `r1-godot.json` ve `r4-godot-timing-godot.json` ilk ve son oynatmayı gösterir.
- **Arazi** · `terrain.log`, `2026-12-31T21-50-39-044Z`. Grass/Dirt ve Stone/Dirt için iki atlas, platform için 23 tile kullanıldı. Godot fırçasıyla Ground, Rocks ve Platform katmanlarına 42, 42 ve 31 hücre boyandı. Grass rengi değiştirildikten sonra yalnız Grass/Dirt atlası yeniden teslim edildi. `r1-*.json`, `r2-*.json`, `file-hashes.json` ve `notes.md` iki okumada da 191 bağlantıda sıfır uyumsuzluk, aynı hücreler, sahne ve TileSet kaynaklarını gösterir. Grass bölgesinde 23.353 piksel değişti, dışında fark yoktu.
- **Karakter** · `cast4.log`, `2026-12-31T21-54-29-394Z`. İlk yürüyüşün 32 × 32 Knight girdisi sekiz yön için hazırlanmış görsellerle uyuşmadı. Arazi tesliminden sonraki kayıt geri alındı. İlk karaktere Walk hero adı verildi ve aynı projeye 64 × 64 Knight eklendi. Bu Knight’ın stil referansı ve altı karelik yürüyüşüyle Goblin yürüyüşü onaylandı. Godot sekiz yönü oynattı. Hatalı kuzeybatı denemesi reddedildi. Düzeltmede yalnız `walk_nw.png` ve `knight_walk.tres` değişti. `direction-track-hashes.json`, `walk-1-godot.json` ve `walk-2-godot.json` diğer yedi yönün korunduğunu gösterir. Önceki üç deneme (`cast.log`, `cast2.log`, `cast3.log`) sırasıyla iki eşleşen klip, görsel uyumsuzluğu ve gönderim bildirimi zaman aşımı nedeniyle geçmedi. Son koşuda testin varsayılan beklenti süresi 5 saniyeden 20 saniyeye çıkarıldı.
- **UI** · `theme2.log`, `2026-12-31T21-57-08-105Z`. Brass UI Kit için 64 × 60 ve 160 × 60 panellerde 8 piksel köşeler ve ayrı başlıklar korundu. Ready, Waiting ve Unavailable onaylandı. Waiting güncellemesinde yalnız kendi PNG’si ve manifest değişti. `godot-first.png`, `notes.md` ve `manifest.txt` aynı sahnenin sonucunu, beş PNG’nin boyut ve SHA-256 denetimini ve önceki yürüyüş ile harita dosyalarının korunduğunu kaydeder. İlk çalıştırmada (`theme.log`) gizli Godot başlatıcısı JSON tırnaklarını kaybetti. Tekrarda aynı girdi dosyadan okundu.
- **VFX** · `fx2.log`, `2026-12-31T21-58-37-438Z`. Forest Ward için glow, ring ve sparks parçalarıyla tek üretim yapıldı. Sekiz karede pembe saçak temizlendi, %70 opaklık ve %80 ölçek uygulandı. Onaylı kopyanın kare özetleri ve yeniden açılışta üç aday denetlendi. İlk test (`fx.log`) onaydan sonra bekleyen Grass incelemesi nedeniyle boş iş listesi bulamadı. Tekrarda bu incelemenin hâlâ göründüğü doğrulandı.
- **Çevrimdışı deneme** · `offline2.log`, `2026-12-31T21-59-41-534Z`. Aynı kayıtlı proje altı kez açıldı ve 6/6 kontrol geçti. Knight walk zaman çizelgesi, komşu kareler, pivot ve altı karelik sheet, Dirt dokusunda iki yönde sıfır dikiş hatası, güncel Grass/Dirt atlası ve kaynak değiştiğinde eski atlasta Tile 13 seçimi doğrulandı. İlk denemede (`offline.log`, 5/6) ham Grass görseli hazır dokunun yerine kullanılamadı. Tekrarda hazır dokunun boyutu korunarak renk kanalları değiştirildi ve kontrolden sonra dosya geri yüklendi. 9-slice, Forest Ward’ın üç adayının sekizer karesinde kar ve mağara için aynı kaynak, kare ve kademeli alfa ile dışarıda düzenlenen Theme’in kullanıcı onayıyla yerel teslimi geçti.

Altı açılışta da Electron’un varsayılan oturumu ve renderer çevrimdışıydı. Oturumsuz test sağlayıcısıyla iş günlüğündeki 33 kaydın proje, klasör, iş ve istek kimlikleri ile sağlayıcı sayacı (33) değişmedi. Yeni AI gönderimi gözlenmedi. Sistem ağı açık kaldı. Electron dışındaki yerel süreçlerin ağ erişiminin engellendiği doğrulanmadı. Bu nedenle üçüncü ölçüt ve MVP 2 kabulü açık.

## Windows tekrarları · 1 Ocak 2027

Yerel kanıtlar `../audit-b8bcb64c/run39x9` altında. Aynı kabul örneğinin ayrı kopyasında paketli uygulama ile 10 turda 60/60 akış geçti (`offline.log`). Her turda hareket, iki zeminli efekt, doku, eski atlas, UI ve düzenlenmiş Theme teslimi çalıştı. 60 açılışın her birinde iş günlüğündeki 33 kayıt ve sağlayıcı sayacı korundu. Her turda üç adayın sekizer karesi kar ve mağarada aynı kaynaktan aynı kareyi gösterdi. Sistem ağı açık kaldığı için üçüncü madde açık.

Godot 4.8 ile `godot_plays_the_effect_softly_over_snow_and_cave` testi ayrıca 10 kez geçti (`engine-1.log` … `engine-10.log`, özet `results.csv`). İki zeminde toplam 160 kare karşılaştırmasında mevcut alfa toleransını aşan piksel sayısı sıfırdı. En büyük kanal farkı 11/255 idi. Bu tekrarlar aynı girdinin tutarlılığını ölçer.

[Phase Specification](../spec.md)
