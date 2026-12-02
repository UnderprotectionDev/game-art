# 02 — Adjust an Uncertain Grid Manually

**What to build:** Belirsiz adayda piksel ölçüsü ve kayma elle değiştirilir; sadece ilgili adayın yerel önizlemesi yenilenir ve diğerleri korunur.

**Blocked by:**

- [12.01 Preview Candidates at Target Size](01-preview-candidates-at-target-size.md) — adayların hedef ölçüdeki karşılaştırması.
- [12.03 Evaluate Grid Detection on Sample Candidates](03-evaluate-grid-detection-on-sample-candidates.md) — belirsiz tespitin işaretlenme ölçütü.

**Status:** ready-for-agent

**Scope condition:** [12.03 kararı](03-evaluate-grid-detection-on-sample-candidates.md) otomatik tespiti yeterince güvenilir bulursa önizleme varsayılan olarak otomatik düzeltmeyi kullanır; bulmazsa ilgili adaylar belirsiz işaretlenir ve elle ayar yolu öne çıkar.

- [ ] Grid belirsiz aday işaretlenir ve kullanıcı o adayın piksel ölçüsü ile kaymasını değiştirince önizleme yenilenir.
- [ ] Dört adayın özgün ve düzeltilmiş 32×32 görüntüleri incelenir; bulanık aday belirsiz işaretlenip yalnız o adayın grid parametresi değiştirilir. Seçim yeni AI işi oluşturmadan doğru görsel durumu onaya taşır.

[Phase Specification](../spec.md)
