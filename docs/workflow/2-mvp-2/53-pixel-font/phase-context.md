# Piksel Font

Kullanıcı oyun metnini piksel fontuyla dener, eksik Türkçe glifleri tamamlar ve fontu BMFont olarak teslim eder; yerel font işlemesi örneklerde doğrulanır.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

## Alt Fazlar

### Piksel Font Üretimi

Piksel harflerden atlas hazırlanır ve kullanıcı kendi oyun metnini önizleyebilir; harf şekillerinin ve genişliğinin korunması yerel işleme deneyinde incelenir.

Oyun metnine uygun piksel font üretilir.

### Eksik Glifleri Tamamlama

Görev eşyaları örneğinde eksik Türkçe glifler listelenir; eksikler mevcut çizgi kalınlığına uygun biçimde tamamlanır ve cümle tekrar görüntülenir.

Eksik karakterler listelenir ve tamamlanınca cümle yeniden okunur.

### BMFont Teslimi

Bitmap font ile harf kodları, farklı harf genişlikleri ve boşluk bilgisi motorun okuyacağı biçimde taşınır; i ve m aynı genişliğe zorlanmaz.

Godot 4’te harf kodu, hücre, genişlik ve aralıklar doğru görünür; i ve m farklı genişliktedir, satır uzunluğu önizlemeyle aynıdır.

## Uygulama kuralları

Doğrudan görüntü modeline kusursuz alfabe çizdirmek yerine App-server metin turn’ünün belgelenmiş outputSchema alanından karakter kodu ve eşit genişlikte ikili bitmap glif satırları şemalı, gerektiğinde küçük gruplar halinde istenir. Bu ayrı metin üretim isteği üyelik kotasına tabidir; 53.04 gerçek izinli oturumda outputSchema, terminal metin ve JSON şema doğrulamasını sınar. Destek yoksa kullanıcıya sebep gösterilir; yerel bitmap düzenleyici/eksik glif tamamlama kullanılabilir, geçersiz çıktı onaylanmaz veya otomatik tekrar gönderilmez. Eksik, beklenmeyen veya yinelenen codepoint, yanlış satır boyutu ve boş glif reddedilir (space istisnası). Yerel çekirdek gerekli Unicode glif kümesini, satır genişliği, binary alpha, eksik/aynı/yakın glif, baseline, advance ve güvenli kerning değerlerini doğrular. Türkçe aksanlar ve eksik glifler kaynak stile uygun, düzenlenebilir ayrı bitmaplerle tamamlanır. BMFont atlas ve FNT kayıtları oluşturulur; 95 yazdırılabilir ASCII (space dahil) + 12 Türkçe glif profilinde 107 codepoint ve 7 örnek metnin motor genişliği ile yerel önizleme karşılaştırılır. Yakın-shape taraması olası karışıklığı işaretler; kerning yalnız raster glifler çakışmadan uygulanır, sabit kerning çifti sayısı zorunlu değil. Okunabilirlik kullanıcı onayı; native image font garantisi yok.

## Tamamlanma Ölçütleri

- Görev eşyaları metnindeki eksik Türkçe glifler tamamlanır. BMFont motor import'unda harf kodu, hücre ve aralık doğru okunur; satır uzunluğu yerel önizlemeyle eşleşir.

## Kapsam Sınırları

- Yerel font algoritması doğrulanacak; kapsam BMFont teslimidir, TTF veya vektör font üretimi taahhüt edilmez.
