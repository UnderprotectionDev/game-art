# 02 — Keep Each Export Bound to Its Source Revision

**What to build:** Onaylı asset'in yeni Revision'ı önceki oynanabilir PNG'yi otomatik değiştirmez; kullanıcı dışa aktarımı yeniden başlattığında ilgili revizyon teslim edilir.

**Blocked by:**

- [18.01 Validate the Exported PNG](01-validate-the-exported-png.md) — doğrulanmış onaylı PNG teslimi.
- [13.02 Approve a Correction as a Revision](../../13-candidate-approval/tickets/02-approve-a-correction-as-a-revision.md) — aynı Asset’e ait değişmez revizyonlar.

**Status:** completed — local acceptance verified (12 Dec 2026)

- [x] Teslimin kaynak revizyonu bilinir; yeni revizyon teslimi değiştirmez, yeniden teslimi kullanıcı başlatır.
- [x] Onaylı şövalye düzenlenip yeni revizyon oluşturulduğunda oyundaki teslim PNG’si bayt düzeyinde değişmez; kullanıcı yeniden dışa aktarmayı seçerse güncellenir.

**Doğrulama:** `d68c3a7` üzerinde Rust entegrasyonu ve arka planda paketlenmiş macOS arm64 Playwright testi, yeni onayın ve iptalin ilk PNG'yi bayt düzeyinde koruduğunu doğruladı. Açık yeniden teslim dosyayı değiştirdi ve proje yeniden açıldığında iki kayıt kendi kaynak Revision kimliğiyle erişilebilir kaldı. Review düzeltmelerinden sonra (`660b4f7` üzeri) tam paketli koşuda 30 test geçti, 1 dev-only test atlandı. Başka bir export'un aldığı yola yeniden teslim artık sunulmaz.

[Phase Specification](../spec.md)
