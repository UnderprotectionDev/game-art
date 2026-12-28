# 04 · Generation Composer

Ortak: [DS](../design-system.md) · [Shell](00-shared-shell.md) · [AI Connection](02-ai-connection.md) · [Durumlar](10-shared-dialogs-and-states.md).

**Yüzey sınırı:** 04.1 ve 04.2 aynı üretim formunun farklı amaçlarıdır; 04.3 formdaki yetenek/gönderim durumlarıdır. Bağlantı tanısı 02, seçili Palette/Style Profile 03, hedef ölçü/grid araçları 06 ile ortak tanımdan gelir. Formda iş öncesi niyet seçilir; gerçek görselin grid/palet düzeltmesi ayrı formda yeniden tasarlanmaz.

| Ekran | Ne çizilir |
| --- | --- |
| 04.1 · Generate composer | Metinden / referanstan yeni Candidate |
| 04.2 · AI prompt edit | Aynı formda kaynak Revision ve düzeltme amacı |
| 04.3 · Capabilities & submit | Gerçek yetenekler, uygunluk ve arka plan gönderimi |

## 04.1 · Generate composer

**Artboard’lar**

- [x] `04.1 · Generate · Pixel art text · 1440`
- [x] `04.1 · Generate · Reference selected · 1440`
- [x] `04.1 · Generate · Style disabled HD · 1440`
- [x] `04.1 · Generate · HD target and aspect · 1440`

### İçerik ve eylemler

Öneri: tarif ve referans alanı ile üretim ayarları, kaynak ve yerel hazırlık kontrol grupları. Kullanıcı işe gidecek girdileri Generate öncesinde görür.

**Üretim şekli (Paper önerisi, 00 Shell · Generate active):** formun en üstünde tek seçimli `Start from` kontrolü: **Text only** · **From reference** · **AI edit**. Seçim, gönderilecek girdileri ve sonucun kimliğini belirler; altındaki tek satır sonucu söyler.

| Şekil | Zorunlu girdi | Sonuç | Giriş yolu |
| --- | --- | --- | --- |
| Text only | Prompt | Yeni Asset adayı | Generate sekmesi |
| From reference | Prompt + tek onaylı Revision | Yeni, bağımsız Asset (ör. alternate pose); referans değişmez | Generate veya Asset Detail › Use as reference |
| AI edit | Prompt + kaynak Revision (salt okunur) | Aynı Asset için yeni Revision adayı (04.2) | Generate veya Asset Detail › AI edit |

Background (saydamlık), Art type, Target Size, Style Profile ve Palette Lock üretim şekli değildir; üç şeklin ortak çıktı ayarlarıdır. Text only seçiliyken referans satırı gizlenir; From reference/AI edit'te referans seçilmeden Generate devre dışıdır. Kontrol edilemeyen sağlayıcı ayarları (quality, AI seed, mask, exact source size) formda değil, "Before you spend" özetinin altında bilgi satırıdır.

| Alan | Kontrol / anlam |
| --- | --- |
| Prompt | Serbest tarif: şövalye, yaratık, NPC, eşya, sandık; zorunlu ayrı kategori seçimi yok |
| Reference | İsteğe bağlı tek görsel; onaylı Asset/Revision seçicisi, thumbnail, revision/ölçü; kaldır/değiştir. Profil referansından ayrılır, fiilen gönderilecek görsel açık; çoklu rol/set yok; profil referansı da seçiliyse tek fiili girdinin öncelik/seçim kuralı bu form Paper’da çizilirken belirlenir, sessizce iki görsel gönderilmez |
| Art type | Pixel art / HD; profil önerisiyle kullanıcı seçimi görünür |
| Target Size | Pixel art 16/32/64/128, W×H ve grid; HD source-size veya W×H/2K/4K yerel hedef. Native kaynak ölçüsü değil; henüz bilinmeyen Source tahmin edilmez |
| Pixel grid / HD resize | Pixel art hedef grid yerel düzeltmesi; HD oran koruma ve pad/crop seçenekleri. HD'ye önceki grid/kilit aktarılmaz |
| Style Profile | Alevli / Off; seçili kural, referans, Palette ve lock özeti. Off'ta profil girdileri gönderilmez |
| Palette Lock | İsteğe bağlı kayıtlı Palette; pozitif teknik kısıt, prompt vaadi değil; HD ancak açık seçim |
| Background | Saydam sonuç isteği ve yerel temizliğe dair açıklama; gerçek alfa sonuçtan doğrulanır |
| Candidate count | Örneğin 4; dört ayrı sağlayıcı isteği olabileceği gösterilir, native batch değil; izinli sayı aralığı, varsayılan ve seçim kontrolü bu form Paper’da çizilirken değerlendirilir |

Generate ile kalıcı Job kimliği → [05](05-jobs-and-candidate-review.md). Girdi özeti kayda bağlanır; formdaki sonraki değişiklik eski işi değiştirmez. Referansla üretim yeni Asset amacı taşır (alternate pose); seçilmiş Revision değişmez, yeni Source ve Candidate oluşur. Gerçekten kullanılan referans metadata yoksa 08.3'te doğrulanamadı.

### Durumlar

- Pixel art/HD, metin veya sabit referans, profil etkin/Off; HD kaynak boyutu hedefi veya yerel resize. Geçersiz seçimler ve AI gönderim durumu 04.3.

Profil bir Reference taşıdığında **Reference for this job** alanı adını, görselini ve Style Profile kaynağını gösterir. Bağımsız seçim mevcutsa çakışma çözümünde **Use profile reference** sunulur. **No reference** seçeneği, işin profil kaynaklı Reference’ı olmadığı durumda kullanılabilir. Aynı kaynak ayrımı Palette seçimine uygulanır.

**İlgili ticket’lar:** [06.01](../../../specs/mvp-01-single-image-production/06-generation/tickets/01-list-supported-generation-controls.md) · [06.02](../../../specs/mvp-01-single-image-production/06-generation/tickets/02-generate-multiple-candidates-from-text.md) · [06.03](../../../specs/mvp-01-single-image-production/06-generation/tickets/03-generate-a-candidate-from-a-reference.md) · [08.02](../../../specs/mvp-01-single-image-production/08-palette-lock/tickets/02-apply-palette-lock.md) · [09.02](../../../specs/mvp-01-single-image-production/09-style-profile/tickets/02-select-or-disable-a-style-profile.md) · [13.03](../../../specs/mvp-01-single-image-production/13-candidate-approval/tickets/03-approve-an-independent-variant-as-a-separate-asset.md) · [20.01](../../../specs/mvp-01-single-image-production/20-hd-art/tickets/01-hd-artwork-preparation.md)

## 04.2 · AI prompt edit

**Artboard’lar**

- [x] `04.2 · AI Edit · Knight R1 · 1440`
- [x] `04.2 · AI Edit · Connection unavailable · 1440`

### İçerik ve eylemler

Asset Detail'den AI Edit → 04.1'in ortak formu, başlık "Edit Knight · A-01/R1", salt okunur girdi thumbnail ve ölçü, prompt “kılıcı mavi yap”, hedef ve sanat türü. Düzeltme amacı görünür (aynı Asset için yeni Revision onayı). Girdi olarak kesin onaylı Revision kullanılır; tüm görsel yeniden üretilebilir, seçilmeyen piksellerin korunacağı veya maskeli edit vaat edilmez. Gönderim yeni Job/Slot/Attempt, ayrı Candidate ve Source üretir; eski Revision ve Export değişmez. Sonuç yine 05 → 06/07.

### Durumlar

- Kaynak Revision hazır veya erişilemez, form invalid/pending, AI engeli; yerel Revision ve teslim korunur.

Generate kapalıysa altındaki tek satır eksik olanı söyler (`Write a prompt to turn on Generate.`, `Choose a Revision to edit.`). Codex hazır değilse neden ve çözüm yeri yazar (`Codex is not ready. Check AI Connection.`). İlk bağlantı denetimi sürerken satır `Checking Codex… Draft kept.` der ve uyarı kutusu çıkmaz; süren denetim henüz sorun değildir.

Biten bir işin **Reuse request** düğmesi istemi, referansı, ayarları, sanat yönünü ve aday sayısını taslağa geri doldurur. İstek gönderilmez. Farklı bir taslağın üstüne gelirse **Draft replaced** bildirimi sekiz saniye **Undo** sunar; taslak yeniden değişince bildirim kapanır. İşten sonra değişen palet veya stil profili gönder düğmesinin üstünde adıyla yazılır: güncel sürüm gönderilir.

**İlgili ticket’lar:** [19.01](../../../specs/mvp-01-single-image-production/19-ai-prompt-edit/tickets/01-prompt-based-image-editing.md) · [21.02](../../../specs/mvp-01-single-image-production/21-offline-local-work/tickets/02-identify-ai-operations-that-require-a-connection.md)

## 04.3 · Capabilities ve gönderim durumları

**Artboard’lar**

- [x] `04.3 · Capability list · Supported and unavailable · 1440`
- [x] `04.3 · Submit · First tool verification · 1440`
- [x] `04.3 · Submit · Validation or disconnected · 1440`
- [x] `04.3 · Submit · Accepted job · 1440`

### İçerik ve eylemler

| Sınıf | Sunum |
| --- | --- |
| AI desteklenen | Metin, tek referans, tam görsel prompt edit, saydamlık isteği; oturum/turn doğrulaması 02'ye bağlı |
| Yerel hazırlık | Target Size, grid, scaling, Palette Lock, alfa eşiği; AI parametresi değil |
| Native kullanılamaz / doğrulanmadı | Quality, exact source size, mask, partial images, AI seed — bilgi listesinde; seçilebilir form kontrolü/gönderilen parametre yok |

Validation: boş gerekli tarif, geçersiz hedef/aday sayısı, erişilemeyen referans, uygun olmayan kombinasyon. Bağlantı yok/araç yok/limit → AI submit disabled + neden, AI Connection'a yönlendirme; yerel eylemler aktif. Kullanıcı taslağı korunur; yeniden bağlantı otomatik submit değildir. İlk işte doğrulanacak araç durumunda açıklamayla açık gönderim; sonuç 02'yi günceller. Gönderim pending iken duplicate submit yok; kalıcı iş kabulünden sonra Job linki ve 05.1. İstek kabulü belirsizse yeni job uydurma veya kör tekrar yok, mevcut iş sorgulanır.

### Durumlar

- Geçerli/geçersiz form, ilk doğrulama, unavailable, pending submit, kabul edilen kalıcı job, belirsiz kabul.

**İlgili ticket’lar:** [03.03](../../../specs/mvp-01-single-image-production/03-codex-connection/tickets/03-verify-image-tool-availability.md) · [05.04](../../../specs/mvp-01-single-image-production/05-generation-jobs/tickets/04-stop-submissions-at-the-usage-limit.md) · [06.01](../../../specs/mvp-01-single-image-production/06-generation/tickets/01-list-supported-generation-controls.md) · [21.02](../../../specs/mvp-01-single-image-production/21-offline-local-work/tickets/02-identify-ai-operations-that-require-a-connection.md)

**Spec:** [06](../../../specs/mvp-01-single-image-production/06-generation/spec.md) · [08](../../../specs/mvp-01-single-image-production/08-palette-lock/spec.md) · [09](../../../specs/mvp-01-single-image-production/09-style-profile/spec.md) · [19](../../../specs/mvp-01-single-image-production/19-ai-prompt-edit/spec.md) · [20](../../../specs/mvp-01-single-image-production/20-hd-art/spec.md) · [21](../../../specs/mvp-01-single-image-production/21-offline-local-work/spec.md).
