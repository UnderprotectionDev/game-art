# 38.01 Godot kaydı

31 Aralık 2026. macOS, derlenmiş Electron uygulaması, sahte Codex ve Godot 4.8.stable. [Theme yolculuğunun](../../../../../.claude/skills/verify-gameartcraft/journeys/godot-theme.verify.ts) tek koşusundan alındı. Görseller Paper'daki kit çizimleridir. Theme'i uygulama yazdı, sahne ona yalnız yoluyla bağlandı.

![Uygulamadaki önizleme: aynı panel 64 ve 112 px genişlikte](38-01-app-preview.png)

![Godot'da ilk teslim: iki panel, iki başlık, Ready, Unavailable ve Waiting](38-01-godot-first.png)

![Godot'da Waiting yeniden teslim edildikten sonra](38-01-godot-waiting-updated.png)

| Ne sınandı | Sonuç |
| --- | --- |
| Aynı panel, iki genişlik ve iki başlık | 64 × 60 px'de "Eşyalar", 160 × 60 px'de "Görev eşyaları". İki başlık da kenar paylarının içinde kaldı. |
| Köşe ve kenarlar | İki genişlikte dört köşenin pikselleri PNG ile aynı, dört kenar korunuyor. |
| Kenar payları | Nine-slice ekranında kaydedilen 8 px, Godot'nun okuduğu `StyleBoxTexture` paylarıyla aynı. |
| Durumlar | `normal`, `hover` ve `pressed` Ready'yi, `disabled` Unavailable'ı gösteriyor. |
| Waiting'in yeniden teslimi | Yalnız `ui_waiting.png` ve `ui_manifest.json` değişti. Theme ile diğer dört PNG'nin baytları ve değişme zamanı aynı kaldı. |
| Aynı sahne, yeniden içe aktarma sonrası | Waiting yeni resmi gösterdi. Panel ve düğme bağlantıları ile sahne dosyası değişmedi. |
| Yeni kenar payı | Yukarı ve aşağı pay 10 px yapıldı. PNG yazılmadan yalnız Theme ile sahneye ulaştı. Theme'e elle eklenen yazı rengi yerinde kaldı. |

## Sınır

Godot saydam piksellerin gizli rengini içe aktarırken değiştirir, bu yüzden görünen pikseller karşılaştırıldı. Godot editörü elle açılmadı. İçe aktarma ve çizim, ekran dışındaki Godot sürecinde yapıldı.
