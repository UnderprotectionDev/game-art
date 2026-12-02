# 25 — Godot 4 Project Delivery and Redelivery

## Problem Statement

Yeniden teslim edilen dosyanın yolu değişirse Godot sahnesindeki bağlantılar kopabilir.

## Solution

Godot proje kökü bir kez seçilir, onaylı çıktılar sabit teslim klasörüne gider ve geçici dosyalar içe aktarmaya girmez. Kullanıcının yeniden teslimi aynı res:// yolunu ve mevcut sahne bağlantılarını korur.

## User Stories

1. Oyun geliştiricisi olarak Godot kökünde sabit teslim konumu seçmek istiyorum. Böylece onaylı dosyaları içe alabilirim.
2. Oyun geliştiricisi olarak aynı yola yeniden teslim etmek istiyorum. Böylece kurulu sahneyi koruyabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 1. teslim diliminin ürün yolculuğuna katkı verir.

### Deliver to a Fixed Location in the Godot Project

Godot proje kökü bir kez seçilir, yalnız teslimler sabit klasörde motor tarafından içe alınır. Aday ve geçici dosyalar import listesinde görünmez.

Teslimler seçilen projede sabit klasöre yazılır; aday ve geçici dosyalar içe aktarmaya girmez.

### Redeliver to the Same Path

Kullanıcı yeniden teslimi açıkça başlatır; aynı res:// yolunda güncel PNG yazılarak editörün mevcut import ayarları ve sahne bağlantıları korunur.

Yeniden teslim aynı `res://` yolunu kullanır ve mevcut sahne bağlantıları korunur.

### Uygulama kuralları

25.01 uygulamasında o günkü kararlı Godot 4 sürümlerinden projeye uygun hedef sürüm/uyum matrisi seçilip gerçek import ile kanıtlanır. MVP’de 21.03’te kullanılan gerçek sürüm kayıtlı örnektir, otomatik ürün sürüm garantisi değildir. SpriteFrames/TileSet/Theme/BMFont/Parallax2D gibi format ve özellikler için desteklenen sürüm veya gerekli özellik sınırı ilgili teslim ticket’ında doğrulanır; tek sürüm test edildiyse tüm 4.x vaat edilmez. Sonraki Godot kabul kayıtları seçilen matrisi ve gerçek motor sürümünü kaydeder; uyumsuz hedefte açıklanabilir engel, sessiz format değişimi yoktur.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Gerçek Godot 4 editörü açıkken onaylı PNG sabit klasöre yazılır, aynı yolda yeniden teslimde otomatik içe aktarım gerçekleşir; .import ayarları ve sahne bağlantıları korunur, adaylar görünmez.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `exports` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: teslim edilen dosyaların gerçek bir Godot 4 projesine içe aktarılması. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- Önceki altyapı: örnek Godot 4 projesi bu fazda kurulur.

## Out of Scope

- İlk motor Godot 4'tür, eklenti gerekmez. Godot alt sürümü, geçici klasörleri dışlama ve proje klasörünün kök dışında olması deneyle doğrulanır.

## Further Notes

- [Phase Context](../../../workflow/2-mvp-2/25-godot-delivery/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Deliver to a Fixed Location in the Godot Project](tickets/01-deliver-to-a-fixed-location-in-the-godot-project.md)
- [02 — Redeliver to the Same Path](tickets/02-redeliver-to-the-same-path.md)
