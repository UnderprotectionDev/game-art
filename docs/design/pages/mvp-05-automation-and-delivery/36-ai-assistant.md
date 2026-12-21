# 36 · AI Assistant

[Paper dosyası](https://app.paper.design/file/01MABXX6HV0YGTSJA7ZJTQVYPY/Pa1) hazır, ekran artboard’ları planlandı. Sohbet bağlamı uygun [Recipe Short Form](33-recipes-and-short-forms.md) veya [Generation Composer](../mvp-01-single-image-production/04-generation-composer.md) ile sonuçlanır. Üretim normal Job kaydına düşer.

## 36.1 · Fill a recipe form

**Artboard’lar**

- [ ] `36.1 · Assistant · Goblin attack maps to existing Recipe · 1440`
- [ ] `36.1 · Assistant · Review filled form before explicit Start · 1440`
- [ ] `36.1 · Assistant · Assistant connection unavailable and local forms accessible · 1440`

### İçerik ve eylemler

“Goblin için de saldırı animasyonu yap” isteği uygun Recipe’yi ve karakter alanını seçer. Doldurulmuş form gerçek gönderim bağlamını açar. Kullanıcı Başlat’a basana kadar görsel üretimi için Generation Job ya da sağlayıcı gönderimi oluşmaz.

### Durumlar

Reçete bulundu, form hazır, kullanıcı bağlamı düzenliyor veya işi başlattı. Sohbet isteğinin AI uygunluğu ve varsa gönderilecek proje bağlamı, görsel üretim formunun gönderiminden ayrı görünür.

**İlgili ticket** [87.01](../../../specs/mvp-05-automation-and-delivery/87-assistant/tickets/01-fill-in-a-recipe-form.md)

## 36.2 · Fill the generation form

**Artboard’lar**

- [ ] `36.2 · Assistant · Chest open request without a matching Recipe · 1440`
- [ ] `36.2 · Assistant · Filled composer and optional save after a successful run · 1440`

### İçerik ve eylemler

Uygun Recipe bulunmadığında normal form tarif, sandık referansı ve proje kurallarıyla açılır. Kullanıcı gönderilecek girdileri inceler ve işi kendisi başlatır. Sonuç uygunsa çalıştırılan zinciri aynı sırayla Recipe olarak kaydedebilir.

### Durumlar

Reçete eşleşmesi yok, form dolduruldu, açık kullanıcı başlatması ve isteğe bağlı reçete kaydı.

**İlgili ticket’lar** [87.02](../../../specs/mvp-05-automation-and-delivery/87-assistant/tickets/02-fill-in-the-generation-form.md) · [82.01](../../../specs/mvp-05-automation-and-delivery/82-recipes/tickets/01-save-a-generation-sequence-as-a-recipe.md)

**Spec** [82](../../../specs/mvp-05-automation-and-delivery/82-recipes/spec.md) · [87](../../../specs/mvp-05-automation-and-delivery/87-assistant/spec.md)
