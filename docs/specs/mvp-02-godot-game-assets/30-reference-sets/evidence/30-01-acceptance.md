# 30.01 referans setleri kabul kaydı

29 Aralık 2026. macOS arm64, derlenmiş Electron uygulaması, gizli pencere, sahte Codex. Adımlar [tek koşuda](../../../../../.claude/skills/verify-gameartcraft/journeys/reference-sets.verify.ts) yapıldı.

## Saklama

- **Forest cast** setine Library'den üç görsel eklendi: Knight, Knight, thrust ve Ranger. Amaçları Character, Pose ve Style olarak kaydedildi.
- Set dosyası her görselin sonuç kimliğini, amacını ve SHA-256 değerini tutuyor. Görselin kopyası yok.
- Uygulama kapatılıp açıldı. Set, sırası ve amaçlarıyla geri geldi. [Ekran](30-01-reference-set.png)

## Yeni Asset oluşmaması

- Diskten eklenen orman ruhu PNG'si sette **Not an Asset** olarak göründü.
- Koşudan önceki ve sonraki onaylı Revision sayısı aynı kaldı.

## Hata yolları

Rust testleri geçici proje klasöründe şunları sınadı: aynı görsel iki kez eklenemez, eksik veya değişmiş görsel kullanılamaz görünür, okunamayan set dosyasının üzerine yazılmaz, yarım kalan yazma temizlenir. [Testler](../../../../../crates/core/tests/reference_sets.rs)

## Sonuç

İki kabul ölçütü geçti. Paketlenmiş kurulum denenmedi.
