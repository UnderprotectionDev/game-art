# Geçmiş Üretim Ayarlarını Yeniden Kullanma

Önceki Generation Record’dan ayarlar yeni üretim için yüklenir; yeni üretimi kullanıcı başlatır, revizyon geri alma ile karıştırılmaz.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

## Uygulama kuralları

Önceki prompt, referans ve ayarlar yeni Generation Job oluşturmak için yeniden yüklenebilir; aynı prompt veya prompt içindeki seed metni birebir AI üretimi sağlamaz. Birebir eski çıktı için saklanan PNG/Revision seçilir. Yerel tarif tekrarında kaynak, seçim/maske, açık renk eşlemesi veya malzeme parametreleri, algoritma sürümü ve yalnız malzeme varyasyonunda varsa seed doğrulanır; decode RGBA karşılaştırılır, saklanan dosya tekrarında SHA eşitliği aranır; yeni AI üretimi yalnız kullanıcı açıkça başlatır.

## Tamamlanma Ölçütleri

- Önceki üretimin prompt ve ayarları kayıttan yüklenir, kullanıcı bunlarla açıkça yeni üretim başlatabilir; önceki çıktı korunur.

## Kapsam Sınırları

- Yeni Generation Job, önceki revizyonu geri alma veya reçete ara çıktısından devam etme değildir.
