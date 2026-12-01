# AI Sohbet Asistanı

Asistan sohbet isteğinden uygun reçetenin kısa formunu veya normal üretim ekranını doldurur; gönderilecek bağlamı görüp işi başlatan kullanıcıdır.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

## Alt Fazlar

### Reçete Formunu Doldurma

Goblin için de saldırı isteği doğru reçeteyi ve karakter alanını seçer, kullanıcının göndereceği bağlamı görünür kılar.

Uygun reçetenin kısa formu seçili girdilerle açılır ve iş kullanıcı başlatmadan gönderilmez.

### Üretim Ekranını Doldurma

Sandık açılması için uygun reçete yoksa normal form doldurulur; kullanıcı tarif, sandık referansı ve kuralları onaylayıp Başlat'a basmadan iş gönderilmez.

Uygun reçete yoksa üretim ekranı tarif, referans ve kurallarla dolu açılır.

## Tamamlanma Ölçütleri

- Goblin saldırı isteği doğru formu doldurur; sandık açılma isteğinde uygun reçete yoksa normal üretim formu doldurulur. Her iki durumda da Başlat öncesi iş kaydında AI üretim isteği bulunmaz.

## Kapsam Sınırları

- Sohbet asistanı kullanıcı adına başlatmaz veya görünmez bağlam eklemez. Oyun geliştirme ajanı ya da plan onay sistemi değildir.
