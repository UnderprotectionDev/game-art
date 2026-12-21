# 07.01 · Single PNG Import

> **🟡 Uygulandı, doğrulama bekliyor**
>
> Bu tamamen kurgusal biçim örneğidir; ürün kodu, gerçek SHA veya çalıştırılmış kabul testi göstermez. Varsayımsal teslimde paketlenmiş uygulama doğrulaması bekleniyor.
>
> [Spec 07 · Single PNG Import](mvp-01-single-image-production/07-png-import/spec.md) · [Ticket 07.01 · Single PNG Import](mvp-01-single-image-production/07-png-import/tickets/01-single-png-import.md)
>
> Diff · örnek başlangıç…örnek teslim (SHA'lar kurgusal olduğu için verilmedi)

---

## Neler yapıldı?

**Örnek senaryoda bir PNG'yi dış dosyaya dokunmadan açık projeye alabilirsin.**

Örneğin çizimini içe aldıktan sonra dış dosyanın yerini değiştirsen bile proje kendi kaynak kopyasından devam eder.

- **Yerel içe aktarma.** ![](report-icons/orpc.png) oRPC içe aktarma komutunu çekirdeğe taşır.
- **Bu teslimde yok.** Klasör veya arşiv taraması başka spec kapsamındadır.

---

## Nasıl test edilir?

Aşağıdaki adımlar tasarım rehberindeki önerilen etiketleri kullanır; gerçek bir çalıştırma sonucu değildir.

**Başlamadan önce**

- Geliştiricinin hazırlayacağı masaüstü test paketinde geçici bir proje aç.
- Kişisel içerik içermeyen örnek bir PNG kopyası hazırla.

### 1. Çevrimdışı içe aktar ve projeyi yeniden aç

Bu deneme internet bağlantısı olmadan çalışmayı sınar.

1. Test cihazında ağ bağlantısını geçici olarak kapat.
2. **Import PNG** eylemini seç.
3. Hazırladığın PNG'yi seç.

   > **Görmelisin**
   >
   > - Düzenleyicide seçtiğin görsel
   > - Özgün dosya kendi konumunda

4. Projeyi kapat.
5. Dışarıdaki örnek PNG'yi başka bir test klasörüne taşı.
6. Projeyi yeniden aç.

   > **Görmelisin**
   >
   > - İçe alınan kaynak hâlâ düzenlenebilir

7. Ağ bağlantısını eski durumuna getir.

---

## Teknik değişiklikler

### Kaynağın proje içinde korunması

![](report-icons/rust.png) Rust · ![](report-icons/orpc.png) oRPC

Örnek kararda çekirdek özgün PNG'nin proje kopyasını yönetir; böylece dış dosyanın taşınması iç kaynağı etkilemez.

[Spec'teki karar ve test sınırı](mvp-01-single-image-production/07-png-import/spec.md)

---

## Doğrulama

- ![](report-icons/playwright.png) **Paketlenmiş uygulama · Sınanmadı.** Örnekte Playwright koşusu ve paket SHA'sı yok.
- ![](report-icons/rust.png) **Rust entegrasyonu · Kayıt yok.** Kaynak baytlarının korunduğuna dair gerçek test sonucu sunulmamıştır.
- **Code review · Kayıt yok.** Standards ve Spec incelemesi kurgusal örnekte yapılmadı.

---

## Açık kalanlar

**Kabul için.** Geliştirici teslim sürümünde aşağıdaki kontrolleri çalıştırır.

- [ ] Paketlenmiş uygulamada çevrimdışı içe aktarma ve yeniden açma geçer.
- [ ] Rust testi özgün PNG'nin değişmediğini doğrular.
- [ ] Standards ve Spec incelemesinde açık bulgu kalmaz.

Gerçek bir teslimde bu kutular ve kalan zorunlu kontroller kapandığında durum ✅ Tamamlandı olur.
