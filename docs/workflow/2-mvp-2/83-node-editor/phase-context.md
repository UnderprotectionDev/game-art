# Görsel Workflow Editörü

Kullanıcı adımları düğüm editöründe kurup çalıştırır ve kaydederken kısa formda değişecek girdileri ve teslimi seçer.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

## Alt Fazlar

### Düğümlerle Akış Kurma ve Çalıştırma

Kullanıcı üretme, temizleme ve paketleme adımlarını görsel akış olarak düzenler; çalıştırma ve bağımlılık davranışı aynı ürün çekirdeğinde kalır.

Üretme, temizleme ve paketleme adımları düğümlerle kurulup çalışır.

### Değiştirilebilir Alan ve Teslim Seçimi

Çalışan saldırı zincirini kaydederken karakter değiştirilebilir girdi, saldırı sheet'i teslim olarak seçilir. Yeni kullanım kısa formdan yürütülür.

Kaydedilen reçetenin kısa formunda seçilen girdi ve teslim görünür.

## Tamamlanma Ölçütleri

- Kullanıcı saldırı üretme, temizleme ve paketleme düğümlerini kurup çalıştırır; karakteri değiştirilebilir alan, saldırı sheet'ini teslim olarak kaydeder. Sıra değişikliği editörden yapılır.
- Kaydedilen saldırı reçetesi kısa formda goblin seçilerek çalıştırılır. Goblinin sheet’i ayrı teslim edilir. Şövalyenin önceki teslimi ve kayıtlı Recipe korunur.

## Kapsam Sınırları

- Project Canvas değildir. Düğüm arayüzü React Flow yönündedir fakat bağımlılık ve iş davranışı tek Rust çekirdeğindedir. Dış ajan skill paketi yoktur.
