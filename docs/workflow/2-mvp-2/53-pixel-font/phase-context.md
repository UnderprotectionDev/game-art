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

## Tamamlanma Ölçütleri

- Görev eşyaları metnindeki eksik Türkçe glifler tamamlanır. BMFont motor import'unda harf kodu, hücre ve aralık doğru okunur; satır uzunluğu yerel önizlemeyle eşleşir.

## Kapsam Sınırları

- Yerel font algoritması doğrulanacak; kapsam BMFont teslimidir, TTF veya vektör font üretimi taahhüt edilmez.
