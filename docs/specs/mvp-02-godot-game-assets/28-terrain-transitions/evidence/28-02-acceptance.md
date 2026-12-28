# 28.02 görsel uyum kaydı

28 Aralık 2026. Windows 11, derlenmiş Electron uygulaması ve Godot 4.8. Görüntüler [arazi yolculuğunun](../../../../../.claude/skills/verify-gameartcraft/journeys/terrain.verify.ts) tek koşusundan alındı. İncelemeyi implementasyonu yapan ajan yaptı. Ürün sahibinin beğeni onayı değildir.

Çim ve toprak, 27.03'te gerçek Codex'in çizdiği görsellerdir ve sahte Codex ile geri verildi. Kar ve taş, test için çizilmiş örnek dokulardır.

## Yalnız ilgili atlas eskidi

Onaylı çim PNG'sinin üstüne, uygulama kapalıyken başka tonda bir çim kaydedildi. Proje yeniden açılınca Grass Dirt **Out of date**, Snow Stone **Approved** göründü. Yeniden hazırlama kendiliğinden başlamadı. [Liste](28-02-only-one-out-of-date.png)

## Yeniden hazırlanan geçiş

- **Uygulamada.** Eski ve yeni atlas aynı zeminde yan yana incelendi. Sınır aynı yerden geçiyor. Yeni çim, kenardaki açık şeritte de kendi tonunu taşıyor. Eski tondan parça kalmadı ve tile dikişi seçilmiyor. [Eski ve yeni](28-02-rebuilt.png)
- **Godot'ta.** Arazi fırçasıyla boyanan yol ve adada dikiş veya yanlış parça görülmedi. İkisinde de 432 komşu çiftin tümü uydu ve boş hücre kalmadı. [Godot görüntüsü](28-02-rebuilt-godot.png)
- **Göze çarpan.** Uzun düz kenarlarda dişler küçük ve düzenli. Paper'daki elle çizilmiş örnek daha düzensiz. Bu bir dikiş kusuru değil, görünüm farkıdır.

## Sınır

Kenar payı bırakılmadan doldurulan 18 × 12 hücrelik alanda en dıştaki 56 hücre boş kalıyor, çünkü hiçbir tile boşluğa bitmiyor. Alan alt dokuyla doldurulunca boş hücrelerin yanında 9 komşu çift uymuyor. Godot görüntüsünün son iki bölümü bunu gösterir. Üç atlasta da sonuç aynıdır. Çözüm [29.01](../../29-godot-tileset/tickets/01-godot-4-tileset-delivery.md) kapsamındadır.
