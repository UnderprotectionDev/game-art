# Kapsam dışı

MVP 1–5 kapsamına alınmayan maddeler.

## Sonra değerlendirilecek

| Özellik | Kimlik | Not |
| --- | --- | --- |
| Görselden video | ANI-003 | Video modeli gerekir. |
| Uzman hareket aktarımı | ANI-004 | Animasyon/video hareketini özel bir model veya iskelet sistemiyle aktarma kapsam dışıdır. Mevcut görsel kare ve hareket tarifiyle yeni karakter animasyonu üretme, ANI-019 kapsamında MVP 2’de yer alır. |
| Gövde şablonu ve iskelet | ANI-006 | Uzman model veya iskelet sistemi gerekir. |
| Dudak senkronu | ANI-014 | Uzman model gerekir. |
| Ara kare üretimi | ANI-021 | Uzman model gerekir. |
| Spine çıktısı | ANI-022 | Kemik, mesh ve ağırlık verisi gerekir. |
| Teknik doku haritaları | GEN-012 | Görüntü işleme veya uzman model gerekir. |
| AI harita üretimi | GEN-029 | Yapısal harita verisi gerekir. |
| Katmanlı çizim editörü | EDIT-007 | |
| Piksel çizim yardımcıları | EDIT-023 | |
| Elle harita editörü | EDIT-014 | |
| Collider ve hitbox | EDIT-029 | Godot 4 tesliminde Ayşe gövde sınırını Godot’da ayarlar. |
| SVG dönüşümü | EDIT-025 | |
| Yorum ve iş birliği | CTX-014 | |
| Stil alternatifleri | CTX-015 | |
| Hazır tema şablonları | CTX-020 | |
| Hazır asset kütüphanesi | LIB-015 | |
| Topluluk galerisi | LIB-016 | |
| Ayrı üretim istekleri arasında tekrar üretimi önleme | JOB-003 | Kaydedilmiş aynı reçeteye geçerli ara çıktılardan devam etme [MVP 5](mvp-05-automation-and-delivery.md) kapsamındadır. |
| Sihirbaz | JOB-006 | Ayrı ekran yerine hazır reçetelerin kısa formu kullanılır ([MVP 5](mvp-05-automation-and-delivery.md)). |
| Plan onayı | JOB-018 | |
| Maliyet ve bütçe | JOB-009 | Yalnız ChatGPT planının Codex limitleri gösterilebilir. |
| Kota takibi | JOB-013 | Yalnız ChatGPT planının Codex limitleri gösterilebilir. |
| Yetki görünürlüğü | JOB-015 | |
| Dış ajan skill paketleri | EXP-016 | |
| Harici editör entegrasyonu | EXP-008 | |
| Oyun motoru eklentisi | EXP-015 | |
| Lottie | EXP-011 | |
| Windows ve Linux | Kullanıcı kararı | |
| Bulut senkronizasyonu ve yedekleme | Kullanıcı kararı | |

## Kararlarla çelişen

Bu maddeler ancak ilgili [vizyon kararı](vision.md#yapay-zekâ) değişirse gündeme gelir.

| Özellik | Kimlik | Çeliştiği karar |
| --- | --- | --- |
| Farklı model seçimi | GEN-025 (model kısmı) | Görseller GPT Image ile üretilir. |
| Özel model eğitimi | CTX-005 | Görseller GPT Image ile üretilir. |
| Ayrı ajan ve medya sağlayıcısı | JOB-016 | Görseller GPT Image ile üretilir. |
| Sağlayıcı eklentileri | JOB-020 | Görseller GPT Image ile üretilir. |

## Vizyon dışı

GameArtCraft 2D oyun görsellerine odaklanır. Şunlar kapsam dışıdır:

| Alan | Kimlik |
| --- | --- |
| 3D model ve doku | ADJ-001 |
| 3D'den 2D sprite | ADJ-002 |
| Ses efekti ve ortam sesi | ADJ-003 |
| Müzik | ADJ-004 |
| Seslendirme | ADJ-005 |
| Oyun geliştirme ajanı | ADJ-006 |
| Yayın ve canlı servisler | ADJ-007 |
| Trailer ve reklam | ADJ-008 |
| Skybox ve panorama | ADJ-009 |
| Oyun fikri ve eğitim içeriği | ADJ-010 |
