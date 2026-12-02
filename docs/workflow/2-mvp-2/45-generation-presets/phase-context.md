# Üretim Presetleri

Kullanıcı yeniden kullanacağı ölçü ve seçenekleri 32px kahraman gibi adlandırılmış Generation Preset olarak kaydedip yükler; preset Recipe değildir.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

## Uygulama kuralları

Preset kaynak boyutu değil Target Size ve destekli seçenekleri taşır. Desteksiz native kalite/seed/mask/partial yeniden yüklenerek etkinleşmez. Yerel detay ve varyasyon ayarı ayrı isimlenir.

## Tamamlanma Ölçütleri

- 32px kahraman preset'i kaydedilir, sonraki üretimde aynı ayarlar yüklenip kullanıcı yeni aday üretimini başlatabilir.

## Kapsam Sınırları

- Generation Preset çok adımlı Recipe, stil profili veya model değildir. Önceki işin ayarını yükleme ayrı yaşam döngüsüdür.
