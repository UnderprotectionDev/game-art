# MVP 2 Yerel Araçlarında Çevrimdışı Çalışma

MVP'nin çevrimdışı davranışı korunurken MVP 2'de eklenen dilimleme ve kalite kontrolü gibi yerel araçlar da internet veya Codex oturumu olmadan çalışır.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

## Tamamlanma Ölçütleri

- İnternet kesikken MVP'nin yerel akışı yeniden sınanır; grid, ölçek, palet, sheet dilimleme ve kalite kontrolü çalışır. Yeni yerel araçlar gereksiz AI işi veya oturum gereksinimi oluşturmaz.

- Paket kabulünde native kontrollerin kapalı davranışı ile yerel alternatiflerin başarı koşulları ayrı doğrulanır: gerçek final/turn, yerel maskeli RGBA koruma, sekiz yön, görünür ownership, BMFont, seam/nine-slice, VFX alfa, yerel büyütme ve kaydedilmiş reçete tekrarında 0 yeni AI isteği. Semantik onay kullanıcıdadır.

## Kapsam Sınırları

- AI gerektiren işlemler bağlantı gerektirir; yerel araçların çevrimdışı garantisi bulut eşitlemesi veya bağlantısız AI üretimi değildir.
