# 02 — Scale by an Integer Factor

**What to build:** Tam sayı büyütme yeni detay üretmez; her kaynak pikselin rengi ve alpha değeri çoğaltılır, ölçeklenmiş yerel PNG yeniden okunarak ölçüsü ve RGBA blokları doğrulanır. Aynı kontrol PNG dışa aktarımı hazır olduğunda teslim dosyasında tekrarlanır.

**Blocked by:**

- [10.01 Correct the Pixel Grid](01-correct-the-pixel-grid.md) — hedef grid’e oturtulmuş pikseller.

**Status:** ready-for-agent

- [ ] 32×32 sprite 64×64'e büyütüldüğünde her kaynak piksel aynı renk ve saydamlıkta 2×2 blok olur.
- [ ] 32×32 temizlenmiş sprite 64×64'e çıkarılır ve tekrar açılan PNG'de her kaynak pikselin aynı RGBA değerli 2×2 blok olduğu doğrulanır; grid ve ölçek işlemleri AI isteği oluşturmaz.

[Phase Specification](../spec.md)
