# 30.02 karakter ve poz referansı kabul kaydı

29 Aralık 2026. İki ayrı kanıt var. Ekran ve kural denetimi derlenmiş macOS uygulamasında sahte Codex ile, görsel üretimi gerçek Codex 0.179.0 oturumuyla yapıldı. İncelemeyi implementasyonu yapan ajan yaptı. Ürün sahibinin beğeni onayı değildir.

## Derlenmiş uygulama

Bu ilk koşudaki kısmi rapordan kapasite çıkarımı inceleme sonrasında kaldırıldı. Tek görsel seçimi, güncel arayüz testinde tek girdi bildiren bağlantı tanısıyla sınanır.

[Tek koşu](../../../../../.claude/skills/verify-gameartcraft/journeys/reference-sets.verify.ts):

- Gönderilecek iki görsel, adı, amacı ve sürümüyle üretimden önce göründü. [Ekran](30-02-will-go-to-codex.png)
- Üçüncü görselde **Generate** kapandı, sınır açıklandı ve Codex hiç istek almadı. [Ekran](30-02-over-capacity.png)
- Codex iki görselden birini bildirdi. Jobs gönderileni ve doğrulananı ayrı gösterdi. [Ekran](30-02-sent-and-confirmed.png)
- Sonraki istekte tek görsel seçimi açıldı. Knight önerildi, seçim değiştirilebildi. [Ekran](30-02-one-image-choice.png)
- Poz sorusuna **No** yanıtı onayı kapattı. İki yanıt da **Yes** olunca tek yeni Revision oluştu.

## Gerçek üretim

Core testi [gerçek oturumda](../../../../../crates/core/tests/reference_roles_real.rs) iki iş gönderdi. Her işte bir aday, bir deneme vardı.

| İş | Rol | Dosya | SHA-256 (iş öncesi = iş sonrası) | Sürüm |
| --- | --- | --- | --- | --- |
| Şövalye | Karakter | knight.png | `b52b9bf110490ed02897dc10846361aa4c9c4180eee675c29b0beb8eaf12ef79` | `83f1ea8e-0e81-4c15-99e9-2424f3e435ad` |
| Şövalye | Poz | knight-thrust.png | `75f47ad2714ec8fefc23de4b56327e456b3c690611f4bbb56dbe6d733fdae192` | `28f0dcd7-26d5-4050-b946-7f8db33d360a` |
| Goblin | Stil | ranger.png | `46c0444d4e5ae8ed9ec51dfb3c1ffcfcaf65c3721516bac5c5f86b20a3670da8` | `0ab804d5-1d49-4b7c-b1e1-df6b49b9ac8b` |

Kayıtlı sonuçların SHA-256 değerleri: şövalye `0bc7a90a6fee488bedb48fec6c556425b3b6f1f2bd37353e6ecafcf11daefcfe`, goblin `4f49df40b7ac92fd2d43fcec3afc0a21559da7ff8d0a26358c67690ef5fff602`. Buradaki PNG'ler küçültülmüş kopyalardır.

Codex bu iki işte `inputImages` bildirmedi. Kayıt gönderileni yazıyor, doğrulananı boş bırakıyor. Görsellerin kullanıldığı yalnız sonuçtan anlaşılıyor.

### Ayrı değerlendirme

- **Şövalye, poz: uyuyor.** Kılıç kolu tam ileride, kalkan geride. [Aday](30-02-real-knight-thrust.png)
- **Şövalye, kimlik: uymuyor.** Kırmızı tüy, gümüş miğfer, mavi ve altın giysi ile kırmızı kalkan korundu. Referanstaki kızıl saç koyu kahverengi oldu. Aday bu yüzden onaylanmadı.
- **Goblin, stil: üretildi.** Kalın koyu dış çizgi, yeşil ve kahverengi palet ile kızıl aksan taşındı. İş HD istediği için sonuç pixel art değil. [Aday](30-02-real-goblin.png)

## Sınır

Üst sınır iki görseldir. Üç veya daha fazla görselin gerçek oturumda çalıştığı sınanmadı, bu yüzden açılmadı. Rust testleri üç görselin sahte sağlayıcıya hiç istek göndermediğini, daha düşük sınırın bekleyen adayları, **Continue** ve **Retry** eylemlerini de durdurduğunu denetler. [Testler](../../../../../crates/core/tests/reference_sending.rs)

## Sonuç

Beş kabul ölçütü geçti. Paketlenmiş kurulum denenmedi.
