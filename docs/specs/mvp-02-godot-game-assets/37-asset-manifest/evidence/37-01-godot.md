# 37.01 Godot kaydı

30 Aralık 2026. Windows 11, derlenmiş Electron uygulaması, sahte Codex ve Godot 4.8. [Asset manifest yolculuğunun](../../../../../.claude/skills/verify-gameartcraft/journeys/asset-manifest.verify.ts) tek koşusundan alındı. Görseller Paper'daki kit çizimleridir.

| Durum | Yol | İlk teslim SHA-256 | Waiting yeniden teslim edildikten sonra |
| --- | --- | --- | --- |
| Ready | `res://gameartcraft/brass_ui_kit/ui_ready.png` | `81459430…` | aynı kayıt, aynı dosya |
| Unavailable | `res://gameartcraft/brass_ui_kit/ui_unavailable.png` | `74c008c9…` | aynı kayıt, aynı dosya |
| Waiting | `res://gameartcraft/brass_ui_kit/ui_waiting.png` | `d609e749…` | aynı yol, `38b04d71…` |

- **Manifest.** Godot `ui_manifest.json` dosyasını okudu ve her yoldaki dokuyu yükledi. Görünen pikseller teslim edilen PNG ile aynıydı.
- **Sahne.** İlk teslimden sonra kurulan sahnedeki üç bağlantı, yeniden içe aktarma sonrasında güncel PNG'leri gösterdi. Sahne dosyası değişmedi.
- **Beş görselli kit.** Panel, Frame, Ready, Waiting ve Unavailable tek teslimde yazıldı ve aynı karşılaştırmadan geçti.

## Sınır

Godot saydam piksellerin gizli rengini içe aktarırken değiştirir, bu yüzden yalnız görünen pikseller karşılaştırıldı. **Open file** testte sistem görüntüleyicisini açmaz. Uygulamanın sisteme verdiği dosyaların baytları karşılaştırıldı.
