# 39.04 · UI, VFX ve çevrimdışı MVP 2 kaydı

31 Aralık 2026. Windows 11, `bun run package:smoke:win` ile yerel olarak paketlenen uygulama, sahte Codex ve Godot `4.8-stable (official)`. Aşağıdaki adımlar tek GameArtCraft projesinde, tek Godot projesinde ve [tek koşuda](../../../../../.claude/skills/verify-gameartcraft/journeys/mvp2.verify.ts) yapıldı.

**MVP 2 kabulü açık.** Yayımlanan platform macOS’tur ve bu koşu paketli macOS uygulamasında henüz yapılmadı. Mac’te bekleyen koşu:

```sh
bun run package:smoke
GAC_VERIFY_PACKAGED=1 GAC_VERIFY_GODOT=<Godot 4.8> bunx playwright test \
  -c .claude/skills/verify-gameartcraft/playwright.config.ts mvp2.verify
```

## Koşu

Uygulama açıkken 12 sahte AI isteğiyle şövalye yürüyüşü, goblin ve goblin yürüyüşü, çim ve toprak, platform tileset’i, beş parçalı UI kiti ve bir büyü üretildi. Yürüyüş, arazi ve kit Godot’ya teslim edildi. Uygulama kapatıldı ve çim PNG’si dışarıdan değiştirildi. Aynı proje ağ ve Codex kapalıyken yeniden açıldı. Aşağıdaki sonuçların hepsi bu ikinci açılıştandır.

| Kontrol | Çevrimdışı sonuç |
| --- | --- |
| Timeline ve onion skin | F3’te F2 ve F4 göründü. F5 gizlendi, F1 160 ms yapıldı. [Görüntü](39-04-timeline.png) |
| Hizalama ve sprite sheet | Pivotlar ayak çizgisine alındı, R2 onaylandı. Sheet beş hücre içerir ve F5 yoktur. |
| Yürüyüş teslimi | Aynı yola yazıldı, sahne dosyası değişmedi. Godot beş kareyi 160, 80, 80, 80, 80 ms ile oynattı. Ayak bütün karelerde aynı noktada kaldı. |
| Dikişler | Platform tileset’inde 144 birleşimin 144’ü eşleşti. [Görüntü](39-04-old-atlas.png) |
| Eski atlas | Dört tileset kaydından yalnız çim ve toprak atlası **Out of date** oldu. [Görüntü](39-04-old-atlas.png) Yeniden hazırlanıp teslim edilince yalnız atlas PNG’si değişti. TileSet, sahne ve boyanmış 42 hücre aynı kaldı. |
| 9-slice | Yazısız panel 64 pikselde “Eşyalar”, 112 pikselde “Görev eşyaları” başlığını taşımadan gösterdi. [Görüntü](39-04-nine-slice.png) |
| Düğme durumu | Ready, Waiting ve Unavailable ayrı onaylandı. Waiting düzeltilip teslim edilince yalnız `ui_waiting.png` ve `ui_manifest.json` değişti. [Görüntü](39-04-waiting-updated.png) |
| Manifest | Beş yolun beşi de doğru PNG’ye çıktı. Üç düğmede **Open file** sisteme tam olarak kendi dosyasının yolunu verdi. Dosyanın açılması test sırasında engellendi. |
| Aynı Godot sahnesi | Sahne dosyası değişmeden yeni Waiting’i ve iki genişlikte paneli çizdi. [Godot görüntüsü](39-04-theme-godot.png) |
| VFX temizliği | Pembe kenar iki zeminde göründü. **Clean the rim** hiçbir pikseli silmeden kenarı temizledi. [Görüntü](39-04-effect-cleaned.png) |
| VFX teslimi | Tek şeffaf `forest_ward.png` çizimdeki 14 kısmi alfa düzeyini en çok bir basamak farkla korudu. Görünen 48.941 pikselin 8.715’i halkanın kendi rengindedir ve hiçbiri pembe değildir. 49 piksel, halka ile kıvılcımların karıştığı ara renklerdir. Godot sekiz kareyi [karda](39-04-effect-snow-godot.png) ve [mağarada](39-04-effect-cave-godot.png) çizdi. |
| AI gönderimi | Jobs veritabanındaki 12 kayıt kapanış öncesiyle aynı kaldı. İstek sayısı 12’de durdu. Codex yerine konan dosya, sürüm sorgusu dışında hiç çağrılmadı. |

## Girdiler ve çıktılar

| Dosya | SHA-256 |
| --- | --- |
| Şövalye, onaylı girdi | `b52b9bf110490ed02897dc10846361aa4c9c4180eee675c29b0beb8eaf12ef79` |
| Goblin, onaylı girdi | `3b0c75b02534b7b37dee53b7c7fa2850ca09129b081d019b4cfe4fd45fc4d88d` |
| Platform sheet’i, `platform-guide-7x7.png` | `8d87e6592c70373f2e60db013f34e5dd3348cb39fc9f44813c14ced97d98cb2e` |
| Pembe kenarlı büyü sheet’i, `stained-sheet.png` | `9c9c930be22cb3ef30ea867620383315628daecc6fdd61c29570d39b96c050ff` |
| Yürüyüş R2, `knight_knight_walk.png` | `0b81cf36b4b2e5f4e4aa153a487944110c320dfe95f6199aae93feca469189d6` |
| Yeniden hazırlanan atlas, `grass_dirt.png` | `c4e8977a0f5c463d5c3b6690a6d8017f3f996e6a1e6b6eb7f121f8ebd1c455da` |
| Değişen durum, `ui_waiting.png` | `38b04d713f2ef39df0d4d56068debf602bcbd7c931cd8a9b94b72ed8b176f19e` |
| Büyü, `forest_ward.png` | `67f36f4058f6568f0d49b9187c8059222f93597d28bed222cb6254ce8ce07c06` |

Koşu bu dosyaları, bütün proje dosyalarının özetlerini, Godot raporlarını ve ekran görüntülerini `test-results/verify-gameartcraft/<etiket>/` altına yazar.

## Dilimler

| Dilim | Kayıt | Bu paketle yinelenen yolculuk |
| --- | --- | --- |
| Yürüyüş | [26.02](../../26-godot-clip/evidence/26-02-acceptance.md) | `godot-clip.verify.ts` |
| Arazi | [29.02](../../29-godot-tileset/evidence/29-02-acceptance.md) | `godot-tileset.verify.ts` |
| Karakter ve yönler | [34.02](../../34-animation-reskin/evidence/34-02-acceptance.md) · [33 paketli macOS koşusu](../../33-multi-direction/evidence/33-packaged-run.md) | `direction-delivery.verify.ts` |
| UI | [37.01](../../37-asset-manifest/evidence/37-01-godot.md) · [38.01](../../38-godot-theme/evidence/38-01-godot.md) | `asset-manifest`, `godot-theme`, `nine-slice`, `ui-kit` |
| VFX | [39.03](../tickets/03-check-color-fringing-and-transparency-on-two-backgrounds.md) | `vfx`, `vfx-generate` |

## Koşunun bulduğu hata

Library’de kitin manifesti açık bırakılmışsa büyüde **Approve C-…** onay ekranı yerine o eski sayfayı gösteriyordu. Bu geçiş artık açık kiti kapatır ve koşuda sınanır. Yön, karakter ve dışa aktarma sayfalarına geçişte de aynı düzeltme yapıldı. Bu üç geçiş için ayrı test yoktur.

## Sınırlar

- Dört ve sekiz yön, reddedilen yönün yenilenmesi ve tek kare yenileme bu projede yinelenmedi. Kayıtları kendi dilimlerindedir.
- Bilgisayarın ağı kesilmedi. Pencere çevrimdışı moda alındı, Codex yerine çağrılırsa iz bırakan bir dosya kondu ve iki anda uygulama süreçlerinin dışarıya IPv4 veya IPv6 TCP bağlantısı olmadığı görüldü. Bağlantı denetimi yalnız Windows’ta çalışır.
- Görseller deney dosyalarından geldi. Gerçek Codex’in renkli kenar bırakan bir sheet’i denenmedi.
- Kabul görüntülerini implementasyonu yapan ajan inceledi.
