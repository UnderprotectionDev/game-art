# 25.02 kabul ve uyumluluk kaydı

26 Aralık 2026. Kabul koşusu `491a527c0a49090adaf09397e175e91a075ec2ad` commit'indeki derlenmiş Windows geliştirme sürümüyle yapıldı. Electron, yerel ekran görüntüsü alan test başlatıcısıyla gizli çalıştı. Açık Godot editörü odaktaydı ve doğrulanan hedef `4.8.stable.official.6b1d9928d` Standard, Windows x86_64 ve Compatibility (OpenGL 3.3) idi. Kapsam tek görsel PNG teslimidir. macOS paketi ve diğer motor, sürüm, işleme profili ve formatlar doğrulama kapsamı dışında kaldı. [25.01 uyumluluk kaydı](25-01-acceptance.md)

## Kabul sonuçları

1. **Aynı yola açık kullanıcı eylemiyle yeniden teslim.** **Deliver R1 to Godot**, onaylı PNG'yi `res://gameartcraft/knight.png` yoluna yazdı. R2 onaylandığında dosyada R1 kaldı. **Redeliver R2 to Godot** sonrasında aynı dosyanın baytları R2 ile eşleşti. Önceki teslim makbuzu korundu ve R2 için ayrı makbuz oluştu. [Masaüstü kabul senaryosu](../../../../../.claude/skills/verify-gameartcraft/journeys/godot-delivery.verify.ts)
2. **Açık Godot editöründe otomatik içe aktarım.** Godot aynı yolda iki içe aktarım olayı kaydetti. `proof.tscn` içindeki `DeliveredSprite` aynı kaynak yolundan R2 dokusunu gösterdi. Kaynak UID'si korundu. `knight.png.import` ve `proof.tscn` dosyaları bayt düzeyinde aynı kaldı. Godot'un dosya listesinde aday ve geçici PNG'ler görünmedi. Godot gözlemcisi ve gizli Electron koşusu `0` çıkış koduyla tamamlandı. [Godot editöründe yeniden teslim](25-02-redelivery.png)

Rust entegrasyon testleri, taşınıp yeniden seçilen Godot kökünde aynı yolun korunmasını ve benzetilmiş kesinti sonrası GameArtCraft projesi yeniden açıldığında teslim kaydının çözümlenmesini de kapsar. [Çekirdek testleri](../../../../../crates/core/tests/godot_delivery.rs)

Teslim klasörünün veya yeni klasör için Godot kökünün değişiklik zamanını güncelleme izni yoksa Godot'un taraması bekleyebilir. Uygulama PNG'yi yazdıktan sonra bu zamanları güncelleyemeden kapanırsa da tarama bekleyebilir.
