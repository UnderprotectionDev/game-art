# Aşamalı Üretim

App-server gerçek ara model görsellerini sunmaz. Native ara görsel seçici kapalıdır. Gerçek item/turn durumları ve tamamlanan PNG gösterilir; kullanıcı ayrı taslak ve refine üretimi başlatabilir. Gerçek model partial yalnız gelecekte destek doğrulanırsa görünür.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Mevcut App-server gerçek model partial görüntülerini sunmuyor. Ara görsel kontrolü kapalı; MVP iş ilerlemesi gerçek item/turn olaylarıyla, tamamlanan araç PNG’si hazır olduğunda final olarak gösterilir. Ayrı taslak/refine mevcut üretim ve prompt düzenleme akışlarıyla yalnız kullanıcı açıkça yeni iş başlatırsa yapılır; her biri bağımsız Generation Job ve kaydedilen finaldir. Sahte ara kare veya otomatik ek AI isteği yoktur.

## Tamamlanma Ölçütleri

- Native partial kapalı ve partial_images gönderilmez. Gerçek item/turn olayları ve doğrulanmış final görünür. Turn gecikirse PNG korunur, durum ayrı; sahte ara kare/yüzde veya gizli ek istek yok. Ayrı taslak/refine kullanıcı başlatır.

## Kapsam Sınırları

- Süreç görüntüleme yalnız doğrulanan yeteneğe bağlıdır; destek yokken yapay ara görsel üretimi veya yeni AI işleri açılmaz.
