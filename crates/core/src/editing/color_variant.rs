//! Deterministic local color changes of the selected result, never its Source.
use crate::{
    ActionId,
    assets::{Candidate, ImportedSourceInput, LocalOperation},
    projects::{OwnedProject, Projects},
    storage::project_files,
};
use image::{DynamicImage, Rgba, RgbaImage};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{collections::BTreeMap, sync::Arc};
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ColorMapping {
    pub source: [u8; 3],
    pub target: [u8; 3],
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ColorMask {
    pub x: u32,
    pub y: u32,
    pub width: u32,
    pub height: u32,
}

impl ColorMask {
    fn valid(self, width: u32, height: u32) -> bool {
        self.width > 0
            && self.height > 0
            && self
                .x
                .checked_add(self.width)
                .is_some_and(|end| end <= width)
            && self
                .y
                .checked_add(self.height)
                .is_some_and(|end| end <= height)
    }
    fn contains(self, x: u32, y: u32) -> bool {
        x >= self.x && y >= self.y && x - self.x < self.width && y - self.y < self.height
    }
}

fn parse_seed(seed: &str) -> Option<u64> {
    seed.parse::<u64>().ok().filter(|n| n.to_string() == seed)
}

fn deserialize_seed<'de, D: serde::Deserializer<'de>>(d: D) -> Result<String, D::Error> {
    let seed = String::deserialize(d)?;
    parse_seed(&seed)
        .map(|_| seed)
        .ok_or_else(|| serde::de::Error::custom("Expected canonical decimal uint64"))
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MaterialVariation {
    pub material_id: String,
    #[serde(deserialize_with = "deserialize_seed")]
    pub seed: String,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ColorVariantInput {
    pub project_id: Uuid,
    pub result_id: Uuid,
    pub mappings: Vec<ColorMapping>,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub mask: Option<ColorMask>,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub material: Option<MaterialVariation>,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SaveColorVariantInput {
    pub input: ColorVariantInput,
    pub expected_sha256: String,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ColorVariantPreviewMetadata {
    pub width: u32,
    pub height: u32,
    pub sha256: String,
    pub matched_pixels: u32,
    pub changed_pixels: u32,
}

pub struct ColorVariantPreview {
    pub metadata: ColorVariantPreviewMetadata,
    pub png: Vec<u8>,
    pub matches_png: Vec<u8>,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ColorVariantError {
    #[error(
        "This action was already saved with different settings. Try again to save a new result."
    )]
    ActionConflict,
    #[error("Open the project first")]
    ProjectRequired,
    #[error("The saved input is unavailable")]
    ArtifactUnavailable,
    #[error("Choose unique source colors, valid mask coordinates and a valid material seed")]
    InvalidSelection,
    #[error("The image exceeds the local processing budget")]
    ProcessingLimit,
    #[error("The preview changed; review it again")]
    StalePreview,
    #[error("Could not save the color variant")]
    WriteFailed,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ColorVariantRecipe {
    pub(crate) input_result_id: Uuid,
    pub(crate) input_sha256: String,
    pub(crate) width: u32,
    pub(crate) height: u32,
    mappings: Vec<ColorMapping>,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    mask: Option<ColorMask>,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    material_id: Option<String>,
}

impl ColorVariantRecipe {
    const OPERATION: &str = "colorVariant";
    const VERSION: &str = "1";

    pub(crate) fn is_operation(record: &project_files::LocalGeneration) -> bool {
        record.operation == Self::OPERATION
    }
    fn valid(&self, seed: Option<&str>) -> bool {
        !self.input_result_id.is_nil()
            && self.input_sha256.len() == 64
            && self
                .input_sha256
                .bytes()
                .all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase())
            && (1..=256).contains(&self.mappings.len())
            && self
                .mappings
                .windows(2)
                .all(|pair| pair[0].source < pair[1].source)
            && self
                .mask
                .is_none_or(|mask| mask.valid(self.width, self.height))
            && self.width > 0
            && self.height > 0
            && match (&self.material_id, seed) {
                (None, None) => true,
                (Some(id), Some(seed)) => valid_material_id(id) && parse_seed(seed).is_some(),
                _ => false,
            }
    }
    pub(crate) fn from_record(record: &project_files::LocalGeneration) -> Option<Self> {
        if !Self::is_operation(record) || record.algorithm_version != Self::VERSION {
            return None;
        }
        let recipe: Self = serde_json::from_value(serde_json::json!(record.parameters)).ok()?;
        if !recipe.valid(record.local_seed.as_deref()) {
            return None;
        }
        let (id, hash) = recipe.selection_identity();
        (record.selection_id == id && record.selection_sha256 == hash).then_some(recipe)
    }
    fn selection_identity(&self) -> (Option<Uuid>, Option<String>) {
        // The selection is both a set of source RGBs and an optional
        // rectangular mask. Canonical sorted RGBs and dimensioned mask
        // descriptor are portable, and changing a target or seed cannot
        // alter this identity. No external mask-file pointer is needed.
        let mut bytes = b"color-selection-v1\0".to_vec();
        for value in [self.width, self.height] {
            bytes.extend(value.to_be_bytes());
        }
        bytes.push(u8::from(self.mask.is_some()));
        if let Some(mask) = self.mask {
            for value in [mask.x, mask.y, mask.width, mask.height] {
                bytes.extend(value.to_be_bytes());
            }
        }
        for mapping in &self.mappings {
            bytes.extend(mapping.source);
        }
        let digest = Sha256::digest(&bytes);
        let mut id = [0; 16];
        id.copy_from_slice(&digest[..16]);
        id[6] = (id[6] & 0x0f) | 0x80;
        id[8] = (id[8] & 0x3f) | 0x80;
        (
            Some(Uuid::from_bytes(id)),
            Some(project_files::png_hash(&bytes)),
        )
    }
    fn to_record(&self, seed: Option<String>) -> project_files::LocalGeneration {
        let (selection_id, selection_sha256) = self.selection_identity();
        project_files::LocalGeneration {
            operation: Self::OPERATION.into(),
            algorithm_version: Self::VERSION.into(),
            selection_id,
            selection_sha256,
            local_seed: seed,
            parameters: serde_json::from_value(serde_json::json!(self))
                .expect("serializable color variant recipe"),
        }
    }
}

fn valid_material_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 128
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
}

fn color_map(
    mappings: &[ColorMapping],
    material: Option<(&str, u64)>,
) -> BTreeMap<[u8; 3], [u8; 3]> {
    let offset = material.map_or(0, |(id, seed)| {
        let mut hash = Sha256::new();
        hash.update(b"color-variant-v1\0");
        hash.update(seed.to_be_bytes());
        hash.update(id.as_bytes());
        let digest = hash.finalize();
        (u64::from_be_bytes(digest[..8].try_into().expect("eight bytes")) % mappings.len() as u64)
            as usize
    });
    mappings
        .iter()
        .enumerate()
        .map(|(i, mapping)| {
            (
                mapping.source,
                mappings[(i + offset) % mappings.len()].target,
            )
        })
        .collect()
}

/// Targets are assigned in material order to the source colors sorted by RGB,
/// then rotated by the same versioned Local Seed as a single-image variant.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MaterialPalette {
    pub source_colors: Vec<[u8; 3]>,
    pub material_colors: Vec<[u8; 3]>,
    pub material: MaterialVariation,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub mask: Option<ColorMask>,
}

impl MaterialPalette {
    pub const ALGORITHM_VERSION: u32 = 1;

    /// Returns recolored pictures and their individual changed-pixel counts.
    pub fn recolor(
        &self,
        pictures: impl IntoIterator<Item = RgbaImage>,
    ) -> Result<Vec<(RgbaImage, u32)>, ColorVariantError> {
        let seed = parse_seed(&self.material.seed).ok_or(ColorVariantError::InvalidSelection)?;
        let mut sources = self.source_colors.clone();
        sources.sort_unstable();
        if !(1..=256).contains(&sources.len())
            || sources.len() != self.material_colors.len()
            || sources.windows(2).any(|pair| pair[0] == pair[1])
            || !valid_material_id(&self.material.material_id)
        {
            return Err(ColorVariantError::InvalidSelection);
        }
        let mappings: Vec<_> = sources
            .into_iter()
            .zip(self.material_colors.iter().copied())
            .map(|(source, target)| ColorMapping { source, target })
            .collect();
        let map = color_map(&mappings, Some((&self.material.material_id, seed)));
        pictures
            .into_iter()
            .map(|mut picture| {
                if self
                    .mask
                    .is_some_and(|mask| !mask.valid(picture.width(), picture.height()))
                {
                    return Err(ColorVariantError::InvalidSelection);
                }
                let mut changed = 0;
                for (x, y, pixel) in picture.enumerate_pixels_mut() {
                    let rgb = [pixel[0], pixel[1], pixel[2]];
                    if pixel[3] != 0
                        && self.mask.is_none_or(|mask| mask.contains(x, y))
                        && let Some(&target) = map.get(&rgb)
                        && target != rgb
                    {
                        pixel.0[..3].copy_from_slice(&target);
                        changed += 1;
                    }
                }
                Ok((picture, changed))
            })
            .collect()
    }
}

/// The selected result can be varied independently when it is an approved
/// Revision or an imported/grid-prepared Candidate. Storage supplies the
/// validated record facts; this policy is shared with recovery.
pub(crate) struct ColorVariantInputFacts {
    pub(crate) approved: bool,
    pub(crate) imported: bool,
    pub(crate) operation: LocalOperation,
}

impl ColorVariantInputFacts {
    pub(crate) fn eligible(&self) -> bool {
        self.approved
            || self.imported
            || matches!(
                self.operation,
                LocalOperation::Grid | LocalOperation::Scale | LocalOperation::ScaleRemoved
            )
    }
}

fn ensure_open(token: &CancellationToken) -> Result<(), ColorVariantError> {
    if token.is_cancelled() {
        Err(ColorVariantError::ProjectRequired)
    } else {
        Ok(())
    }
}

pub struct ColorVariantOperation {
    project: Arc<OwnedProject>,
    input: ColorVariantInput,
}

pub fn prepare_color_variant(
    projects: &Projects,
    input: ColorVariantInput,
) -> Result<ColorVariantOperation, ColorVariantError> {
    let project = projects
        .lease()
        .filter(|p| p.project.id == input.project_id)
        .ok_or(ColorVariantError::ProjectRequired)?;
    Ok(ColorVariantOperation { project, input })
}

pub fn preview_color_variant(
    projects: &Projects,
    input: ColorVariantInput,
) -> Result<ColorVariantPreview, ColorVariantError> {
    prepare_color_variant(projects, input)?.preview()
}

pub fn apply_color_variant(
    projects: &Projects,
    input: ColorVariantInput,
    expected_sha256: &str,
) -> Result<Candidate, ColorVariantError> {
    prepare_color_variant(projects, input)?.run(expected_sha256, ActionId::new())
}

impl ColorVariantOperation {
    fn calculate(
        &self,
        matches: bool,
    ) -> Result<(Candidate, ColorVariantRecipe, ColorVariantPreview), ColorVariantError> {
        let token = &self.project.cancellation;
        ensure_open(token)?;
        let (candidate, image) = project_files::color_variant_input(
            &self.project.project.folder,
            self.input.result_id,
            token,
        )
        .map_err(|_| ColorVariantError::ArtifactUnavailable)?;
        let (width, height) = (image.width(), image.height());
        let mut mappings = self.input.mappings.clone();
        mappings.sort_unstable_by_key(|mapping| mapping.source);
        let recipe = ColorVariantRecipe {
            input_result_id: self.input.result_id,
            input_sha256: candidate.sha256.clone(),
            width,
            height,
            mappings,
            mask: self.input.mask,
            material_id: self.input.material.as_ref().map(|m| m.material_id.clone()),
        };
        let seed = self.input.material.as_ref().map(|m| m.seed.as_str());
        if !recipe.valid(seed) {
            return Err(ColorVariantError::InvalidSelection);
        }
        let sixteen = image.color().bytes_per_pixel() > image.color().channel_count();
        let pixels = u64::from(width) * u64::from(height);
        if pixels * if sixteen { 8 } else { 4 } > project_files::MAX_PNG_OUTPUT_BYTES {
            return Err(ColorVariantError::ProcessingLimit);
        }
        let mut overlay = matches.then(|| image.to_rgba8());
        if let Some(overlay) = &mut overlay {
            // A grayscale context reserves magenta exclusively for selected
            // pixels, including when the input itself contains magenta.
            for (x, _, pixel) in overlay.enumerate_pixels_mut() {
                if x % 1024 == 0 {
                    ensure_open(token)?;
                }
                let gray =
                    ((u16::from(pixel[0]) + u16::from(pixel[1]) + u16::from(pixel[2])) / 3) as u8;
                pixel.0[..3].fill(gray);
            }
        }
        let material = recipe.material_id.as_deref().zip(seed.and_then(parse_seed));
        let color_map = color_map(&recipe.mappings, material);
        let mut matched_pixels = 0;
        let mut changed_pixels = 0;
        // All matching, visible colors are changed (or highlighted), alpha
        // and every other RGBA sample remain unmodified, even at 16 bits.
        let mut transform = |x, y, rgb: [u8; 3]| {
            let target = color_map
                .get(&rgb)
                .filter(|_| recipe.mask.is_none_or(|m| m.contains(x, y)))?;
            matched_pixels += 1;
            changed_pixels += u32::from(*target != rgb);
            if let Some(overlay) = &mut overlay {
                overlay.put_pixel(x, y, Rgba([255, 0, 255, 255]));
            }
            Some(*target)
        };
        let output = if sixteen {
            let mut rgba = image.into_rgba16();
            for (x, y, pixel) in rgba.enumerate_pixels_mut() {
                if x % 1024 == 0 {
                    ensure_open(token)?;
                }
                if pixel[3] != 0
                    && pixel.0[..3].iter().all(|v| v % 257 == 0)
                    && let Some(target) = transform(x, y, [0, 1, 2].map(|i| (pixel[i] / 257) as u8))
                {
                    pixel.0[..3].copy_from_slice(&target.map(|v| u16::from(v) * 257));
                }
            }
            DynamicImage::ImageRgba16(rgba)
        } else {
            let mut rgba = image.into_rgba8();
            for (x, y, pixel) in rgba.enumerate_pixels_mut() {
                if x % 1024 == 0 {
                    ensure_open(token)?;
                }
                if pixel[3] != 0
                    && let Some(target) = transform(x, y, [pixel[0], pixel[1], pixel[2]])
                {
                    pixel.0[..3].copy_from_slice(&target);
                }
            }
            DynamicImage::ImageRgba8(rgba)
        };
        let encode = |image: DynamicImage| {
            super::encode_verified_png(&image).map_err(|_| ColorVariantError::WriteFailed)
        };
        let png = encode(output)?;
        let matches_png = overlay
            .map(|image: RgbaImage| encode(DynamicImage::ImageRgba8(image)))
            .transpose()?
            .unwrap_or_default();
        ensure_open(token)?;
        Ok((
            candidate,
            recipe,
            ColorVariantPreview {
                metadata: ColorVariantPreviewMetadata {
                    width,
                    height,
                    sha256: project_files::png_hash(&png),
                    matched_pixels,
                    changed_pixels,
                },
                png,
                matches_png,
            },
        ))
    }

    pub fn preview(self) -> Result<ColorVariantPreview, ColorVariantError> {
        self.calculate(true).map(|(_, _, preview)| preview).inspect_err(|error|
            tracing::warn!(project_id = %self.input.project_id, input_result_id = %self.input.result_id, ?error, "Color variant preview failed"))
    }

    pub fn run(
        self,
        expected_sha256: &str,
        action_id: ActionId,
    ) -> Result<Candidate, ColorVariantError> {
        let result = (|| {
            let (input, recipe, preview) = self.calculate(false)?;
            if preview.metadata.sha256 != expected_sha256 {
                return Err(ColorVariantError::StalePreview);
            }
            ensure_open(&self.project.cancellation)?;
            let local = recipe.to_record(self.input.material.as_ref().map(|m| m.seed.clone()));
            project_files::publish_color_variant(
                &self.project,
                &input,
                &preview.png,
                local,
                action_id,
            )
            .map_err(|error| {
                if error == project_files::PublishError::ActionConflict {
                    ColorVariantError::ActionConflict
                } else if self.project.cancellation.is_cancelled() {
                    ColorVariantError::ProjectRequired
                } else {
                    ColorVariantError::WriteFailed
                }
            })
        })();
        match &result {
            Ok(saved) => {
                tracing::info!(project_id = %self.input.project_id, input_result_id = %self.input.result_id, result_id = %saved.result_id, "Color variant saved")
            }
            Err(error) => {
                tracing::warn!(project_id = %self.input.project_id, input_result_id = %self.input.result_id, ?error, "Color variant save failed")
            }
        }
        result
    }
}

pub struct ColorVariantRead {
    project: Arc<OwnedProject>,
    input: ImportedSourceInput,
}

pub fn prepare_color_variant_read(
    projects: &Projects,
    input: ImportedSourceInput,
) -> Result<ColorVariantRead, ColorVariantError> {
    let project = projects
        .lease()
        .filter(|p| p.project.id == input.project_id)
        .ok_or(ColorVariantError::ProjectRequired)
        .inspect_err(|error| tracing::warn!(project_id = %input.project_id, result_id = %input.result_id, ?error, "Color variant read unavailable"))?;
    Ok(ColorVariantRead { project, input })
}

impl ColorVariantRead {
    pub fn list(self) -> Result<Vec<Candidate>, ColorVariantError> {
        (|| {
            ensure_open(&self.project.cancellation)?;
            let results = project_files::list_color_variants(
                &self.project.project.folder,
                self.input.result_id,
                &self.project.cancellation,
            );
            ensure_open(&self.project.cancellation)?;
            results.map_err(|_| ColorVariantError::ArtifactUnavailable)
        })()
        .inspect_err(|error| tracing::warn!(project_id = %self.input.project_id, input_result_id = %self.input.result_id, ?error, "Color variant list failed"))
    }
    pub fn preview(self) -> Result<Vec<u8>, ColorVariantError> {
        (|| {
            ensure_open(&self.project.cancellation)?;
            project_files::color_variant_saved_png(
                &self.project.project.folder,
                self.input.result_id,
                &self.project.cancellation,
            )
            .map_err(|_| ColorVariantError::ArtifactUnavailable)
        })()
        .inspect_err(|error| tracing::warn!(project_id = %self.input.project_id, result_id = %self.input.result_id, ?error, "Saved color variant preview failed"))
    }
}
