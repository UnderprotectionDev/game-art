# Ara Adım Onayı

Çok adımlı akış ara karar noktasında durur; kullanıcı sonucu inceleyip reddettiğinde sadece ilgili adım yeniden denenebilir, onay verene dek bağlı adımlar gönderilmez.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

## Tamamlanma Ölçütleri

- Ara sonuç reddedildiğinde yalnız ilgili adım yeniden denenir; kullanıcı onay verince bekleyen bağımlı işler devam eder. İş kayıtlarında onaydan önce gönderim olmadığı görülür.

## Kapsam Sınırları

- Ara adım onayı, bütün planın baştan onayı değildir. Toplu ilk örneğin pakete tek kez girme kuralı batch davranışına aittir.
