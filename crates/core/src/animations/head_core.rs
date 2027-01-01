use super::*;

const KNIGHT_SHA256: &str = "df3c2d652594b5c0cc3756a99cd20c101a859483fd5881abf5ea04ebcc515d46";

pub(super) fn preview(
    pose: &RgbaImage,
    reference: &ResolvedReference,
    palette: &Palette,
    ground: u32,
    cancellation: &CancellationToken,
) -> Result<Option<HeadCorePreview>, JobError> {
    if reference.identity.sha256 != KNIGHT_SHA256 {
        return Ok(None);
    }
    let reference = decode(&reference.bytes)?;
    let head = imageops::crop_imm(&reference, 11, 1, 11, 14).to_image();
    let visor = imageops::crop_imm(&reference, 12, 8, 8, 5).to_image();
    let top = pose
        .enumerate_pixels()
        .find(|(_, _, pixel)| pixel[3] >= FOREGROUND_ALPHA)
        .map_or(0, |(_, y, _)| y);
    let trial = |mask: &RgbaImage, width, height, rows| {
        let resized = imageops::resize(mask, width, height, imageops::FilterType::Nearest);
        let mapped = constrain_colors(DynamicImage::ImageRgba8(resized), palette, cancellation)
            .map_err(|_| JobError::ArtifactUnavailable)?
            .into_rgba8();
        fit(pose, &mapped, rows)
            .map(|pixels| encode_pose(DynamicImage::ImageRgba8(pixels), ground))
            .transpose()
    };
    Ok(Some(HeadCorePreview {
        full: trial(&head, 22, 28, top..top + 7)?,
        scaled: trial(&head, 18, 23, top..top + 7)?,
        partial: trial(&visor, 16, 10, top + 7..top + 20)?,
    }))
}

fn fit(pose: &RgbaImage, mask: &RgbaImage, rows: std::ops::Range<u32>) -> Option<RgbaImage> {
    let visible: Vec<_> = mask
        .enumerate_pixels()
        .filter(|(_, _, pixel)| pixel[3] >= FOREGROUND_ALPHA)
        .collect();
    let mut best = None;
    for top in rows.filter(|top| top + mask.height() < pose.height()) {
        for left in 1..pose.width() - mask.width() {
            let mut matching = 0;
            let contained_in_silhouette = visible.iter().all(|&(x, y, pixel)| {
                let existing = pose.get_pixel(left + x, top + y);
                matching += usize::from(existing.0[..3] == pixel.0[..3]);
                existing[3] >= FOREGROUND_ALPHA
            });
            let one_third_of_colors_match = matching * 3 >= visible.len();
            if contained_in_silhouette
                && one_third_of_colors_match
                && best.is_none_or(|(score, _, _)| matching > score)
            {
                best = Some((matching, left, top));
            }
        }
    }
    let (_, left, top) = best?;
    let mut composited = pose.clone();
    for (x, y, pixel) in visible {
        composited.put_pixel(left + x, top + y, *pixel);
    }
    Some(composited)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::generation::RevisionReference;
    use uuid::Uuid;

    #[test]
    fn the_original_knight_offers_its_exact_head_when_it_fits() {
        let reference = ResolvedReference {
            identity: RevisionReference {
                asset_id: Uuid::nil(),
                revision_id: Uuid::nil(),
                source_id: Uuid::nil(),
                sha256: KNIGHT_SHA256.into(),
            },
            bytes: include_bytes!(
                "../../tests/fixtures/approved-knight/assets/knight/revision.png"
            )
            .to_vec(),
        };
        let knight = decode(&reference.bytes).unwrap();
        let head = imageops::crop_imm(&knight, 11, 1, 11, 14).to_image();
        let head = imageops::resize(&head, 22, 28, imageops::FilterType::Nearest);
        let mut pose = RgbaImage::new(64, 64);
        imageops::replace(&mut pose, &head, 20, 7);
        let palette = colors_from_reference(&reference).unwrap();
        let options = preview(&pose, &reference, &palette, 55, &CancellationToken::new())
            .unwrap()
            .unwrap();
        assert!(options.full.is_some());
    }
}
