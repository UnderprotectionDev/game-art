# 26.02 birinci dilim kabul kaydı

28 Aralık 2026. Üretimden Godot'a kadar bütün adımlar tek GameArtCraft projesinde ve tek Godot projesinde yapıldı. Ortam ve Godot sürümü [26.01 kaydındaki](26-01-acceptance.md) ile aynıdır. Üretim yanıtlarını sahte Codex verdi. Bu kayıt gerçek AI erişimini kanıtlamaz.

## Kabul sonuçları

1. **Üretimden oynatmaya.**
   - Dört karelik walk klibi üretildi ve yalnız F2 yeniden çizildi. F2'nin eski ve yeni görüntüsü farklıydı. [Tek kare yenileme](26-02-single-frame-regeneration.png)
   - F4 öne alındı, F3 gizlendi, F1 160 ms yapıldı. Pivotlar ayak tabanına getirildi, F2 pivotu ayrıca yatayda taşındı. [Düzenlenmiş yürüyüş](26-02-edited-walk.png)
   - Onaylanan R1'in sheet'i Godot'a teslim edildi. Klip elle kurulmadan oynadı.
2. **Aynı yola yeniden teslim.** Aşağıdaki her satırda sahne dosyası bayt düzeyinde aynı kaldı, F3 görünmedi ve ayak noktası 128, 151 oldu. [R2 makbuzu](26-02-redelivery.png)

   | Teslim | Godot'taki süreler (ms) |
   | --- | --- |
   | R1, ilk teslim | 160, 80, 80 |
   | R2, F2 pivotu hücreyi büyüttü | 160, 80, 80 |
   | R2, Godot'ta değiştirilen süre korundu | 240, 80, 80 |
   | R2, klibin süreleri geri yazıldı | 160, 80, 80 |
   | R3, yarım kaldı ve yeniden açılınca bitirildi | 160, 120, 80 |
   | R4, Godot'ta değiştirilen süre korundu | 240, 100, 80 |

3. **Kayıt ve sonuç.** Girdiler ile ölçümler bu iki kayıttadır. Altı teslimin altısı da Godot denetiminden geçti. Sonraki dilimi bekleten başarısız kabul yoktur.

Aynı koşuda **Stop delivery**, yazılamayan `.tres`, geri dönüş, ekran açıkken değişen dosya ve yarım teslim sırasında iki dosyanın da değişmesi denendi. Başkasının değiştirdiği dosyaya onay olmadan yazılmadı. Yazılamayan dosya Windows'un salt okunur işaretiyle üretildi.

[Kabul senaryosu](../../../../../.claude/skills/verify-gameartcraft/journeys/godot-clip.verify.ts)
