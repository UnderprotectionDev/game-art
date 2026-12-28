# 26.01 kabul ve uyumluluk kaydı

28 Aralık 2026. Kabul koşusu `e9551379` commit'indeki derlenmiş Windows geliştirme sürümüyle yapıldı. Electron gizli çalıştı. Hedef [25.01 uyumluluk kaydındaki](../../25-godot-delivery/evidence/25-01-acceptance.md) sürümdür: `4.8.stable.official.6b1d9928d` Standard, Windows x86_64, Compatibility (OpenGL 3.3).

## Girdi

- Onaylı şövalyeden üretilen dört karelik 64 × 64 px walk klibi. Üretimi sahte Codex verdi.
- Onaylı sıra F1, F4, F2. F3 gizli. Süreler 160, 80 ve 80 ms. Pivot 32, 55.
- [Örnek Godot projesi](../../../../../apps/desktop/tests/fixtures/godot-clip). `proof.tscn` içindeki `AnimatedSprite2D`, teslimden önce de `res://gameartcraft/knight_walk.tres` yolunu gösterir.

## Kabul sonuçları

1. **Elle kurulum yok.** **Deliver 2 files**, `knight_walk.png` ile `knight_walk.tres` dosyalarını `res://gameartcraft/` klasörüne yazdı. PNG onaylı sprite sheet ile bayt bayt aynıydı. Godot iki dosyayı hatasız içe aktardı ve sahne walk klibini değişiklik yapılmadan oynattı. [Teslim önizlemesi](26-01-first-delivery-preview.png)
2. **Gizli kare ve süre.** Godot F1, F4, F2 sırasını döngüyle oynattı ve F3 yoktu. Kaynaktaki süreler 160, 80 ve 80 ms idi. Saniyede 240 sabit adımla ölçülen süreler 163, 79 ve 83 ms çıktı. Fark bir adımın (4,2 ms) altındadır.
3. **Ayak çizgisi.** Üç karede de ayakların bastığı çizgi y = 151 oldu. Bu, sahnenin beklenen ayak noktasıdır (128, 151) ve uygulamadaki pivotla aynı yere düşer. [Godot'un çizdiği ilk kare](26-01-godot-render.png)
4. **Kırpılmış kenar payı.** `AtlasTexture` bölgeleri boş kenarları keser, `margin` onları geri verir. Üç kare normal, yatay, dikey ve iki yönde çevrilmiş olarak çizildi. On iki görüntünün hiçbirinde onaylı hücreden farklı piksel yoktu.
5. **Kaydet ve yeniden aç.** Godot kaynağı kaydedip yeniden açtı. Sıra, süreler, bölgeler ve kenar payları aynı kaldı.

Denetimin hatayı yakaladığı ayrıca sınandı. Yanlış süre, yer değiştirmiş kareler, bir piksel kaymış kenar payı ve kapalı döngü denetimi düşürdü. Godot denetimi teslim edilen PNG'yi yine o PNG ile karşılaştırır. PNG'nin kendisindeki bir değişikliği yolculuğun bayt karşılaştırması yakalar.

[Kabul senaryosu](../../../../../.claude/skills/verify-gameartcraft/journeys/godot-clip.verify.ts) · [Godot denetimi](../../../../../apps/desktop/tests/fixtures/godot-clip/check.gd) · [Çekirdek testleri](../../../../../crates/core/tests/godot_clip.rs)

## Doğrulanmayanlar

- Açık Godot editöründe `.tres` dosyasının yeniden yüklenmesi. Her ölçüm yeni bir Godot süreciyle yapıldı.
- macOS, Linux, diğer Godot sürümleri ve diğer renderer profilleri.
- Paketlenmiş uygulama ve gerçek AI üretimi.
- Sekiz yönlü yürüyüş. Bu 33.02 kapsamındadır.
