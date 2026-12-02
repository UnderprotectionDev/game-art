# Maskeli Bölge Düzenleme

App-server native maske desteklemiyor; native kontrol kullanılamaz gösterilir. Tam görsel prompt edit ayrı sunulur; hizalanmış adayla seçim içini birleştiren yerel maske işlemi ve RGB-only gradyan düzeltmesi ayrı özellik olarak uygulanır. Seçim dışı RGBA birebir korunur; seçim içi semantik/hizalama onay ister.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Yerel maske ikili seçim veya seçim içinde yumuşak geçiş ağırlığı taşır. Hizalanmış adayın seçili RGB değerleri, gerektiğinde kaynak kenar koşullarına bağlı screened gradient düzeltmesiyle birleştirilir; maskenin dışında kaynak RGBA aynen kopyalanır. RGB-only profili opak seçime sınırlıdır; alfa ve kaynak silueti değişmez. Geometri/semantik kullanıcı onayı ister.

## Tamamlanma Ölçütleri

- Native destek gelecekte doğrulanırsa 32×32 miğfer düzenlemesi konum kayması olmadan yerleşir ve yüz, kalkan, tüm seçim dışı RGBA pikselleri özgün sprite ile birebir karşılaştırılır. Native destek yoksa seçici kapalı, tam görsel düzenleme ve yerel maskeli birleştirme ayrı görünür.

## Kapsam Sınırları

- Native mask komutu gönderilmez. Yerel maskeli birleştirme native inpainting değildir; otomatik geometri/semantik doğruluk garanti edilmez. Native kalite ve partial ayrı yeteneklerdir.
