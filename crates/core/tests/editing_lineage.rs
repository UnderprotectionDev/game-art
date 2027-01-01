#![cfg(any(unix, windows))]

use gameartcraft_core::{
    assets::{self, ApprovalInput, ImportedSourceInput, PreparedApproval, ProjectAssetsInput},
    editing::{
        self, AlphaThresholdInput, ApplyIntegerScaleInput, ApplyPixelGridInput, CleanupInput,
        CleanupPoint, GridFit, SaveCleanupInput,
    },
    generation::TargetSize,
    library::{GalleryPreviewInput, Library},
    projects::Projects,
    styles::{self, SavePaletteInput},
};
use image::{Rgba, RgbaImage};
use std::{fs, path::Path};
use uuid::Uuid;

fn project(root: &Path) -> (Projects, ProjectAssetsInput, std::path::PathBuf) {
    let folder = root.join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let scope = ProjectAssetsInput {
        project_id: projects.create(&folder, "Local edits").unwrap().id,
    };
    (projects, scope, folder)
}

fn sprite() -> RgbaImage {
    RgbaImage::from_fn(96, 96, |x, y| {
        let alpha = match (x, y) {
            (24..72, 34..72) => 255,
            (72, 45..50) => 64,
            _ => 0,
        };
        Rgba([59, 103, 201, alpha])
    })
}

fn grid(project_id: Uuid, result_id: Uuid) -> ApplyPixelGridInput {
    ApplyPixelGridInput {
        project_id,
        result_id,
        target_size: TargetSize {
            width: 64,
            height: 64,
        },
        manual_grid: None,
        fit: GridFit::Pad,
        palette_id: None,
        alpha_threshold: None,
        guide_revision_id: None,
        colors: None,
        trim: false,
        sampling: None,
    }
}

fn approval(project_id: Uuid, candidate: &assets::Candidate) -> ApprovalInput {
    ApprovalInput {
        project_id,
        result_id: candidate.result_id,
        expected_sha256: candidate.sha256.clone(),
        prepared: None,
        correction_parent: None,
        name: Some("Sprite".into()),
        tags: vec![],
        operation_id: None,
    }
}

fn assert_grid_works(
    projects: &Projects,
    project_id: Uuid,
    opened: &assets::Candidate,
    base: &assets::Candidate,
    expected_start: Option<&editing::PixelGridRecipe>,
) {
    let selection = ImportedSourceInput {
        project_id,
        result_id: opened.result_id,
    };
    let inspection = editing::inspect_pixel_grid(projects, selection).unwrap();
    assert_eq!(inspection.starting_settings.as_ref(), expected_start);
    let input = editing::prepare_grid_source(projects, selection)
        .unwrap()
        .preview()
        .unwrap();
    let request = grid(project_id, opened.result_id);
    let preview = editing::preview_pixel_grid(projects, request).unwrap();
    assert_eq!(preview.metadata.input_candidate, *base);
    assert_eq!(preview.metadata.settings.input_result_id, base.result_id);
    assert_eq!(
        image::load_from_memory(&input).unwrap().into_rgba8(),
        image::load_from_memory(&preview.input_png)
            .unwrap()
            .into_rgba8(),
    );
    let saved = editing::apply_pixel_grid(projects, request).unwrap();
    assert_eq!(saved.settings.input_result_id, base.result_id);
    assert_eq!(saved.candidate.sha256, preview.metadata.target_sha256);
}

#[test]
fn grid_scale_and_alpha_reopen_with_the_right_inputs() {
    let root = tempfile::tempdir().unwrap();
    let (mut projects, scope, folder) = project(root.path());
    let path = root.path().join("sprite.png");
    sprite().save(&path).unwrap();
    let source = assets::import_png(&projects, scope, &path).unwrap();
    let project_id = scope.project_id;
    let corrected =
        editing::apply_pixel_grid(&projects, grid(project_id, source.result_id)).unwrap();
    let scale = ApplyIntegerScaleInput {
        project_id,
        result_id: corrected.candidate.result_id,
        factor: 3,
    };
    let enlarged = editing::apply_integer_scale(&projects, scale).unwrap();
    // Grid leaves no soft pixel, so the cutoff changes nothing on the enlarged image.
    let unchanged = AlphaThresholdInput {
        project_id,
        result_id: enlarged.candidate.result_id,
        threshold: 128,
    };
    let preview = editing::preview_alpha_threshold(&projects, unchanged).unwrap();
    assert_eq!(
        (preview.metadata.width, preview.metadata.height),
        (192, 192)
    );
    let enlarged_png = fs::read(folder.join(&enlarged.candidate.image_path)).unwrap();
    assert_eq!(
        image::load_from_memory(&preview.png).unwrap().into_rgba8(),
        image::load_from_memory(&enlarged_png).unwrap().into_rgba8(),
    );
    assert!(matches!(
        editing::apply_candidate_alpha_threshold(&projects, unchanged),
        Err(editing::BackgroundCandidateError::NoChanges)
    ));
    let threshold = editing::apply_candidate_alpha_threshold(
        &projects,
        AlphaThresholdInput {
            result_id: source.result_id,
            ..unchanged
        },
    )
    .unwrap();
    assert!(!threshold.requires_grid_preparation);
    let cleanup = CleanupInput {
        project_id,
        result_id: enlarged.candidate.result_id,
        strokes: vec![vec![vec![CleanupPoint { x: 84, y: 110 }]].into()],
    };
    let cleanup_preview = editing::preview_cleanup(&projects, cleanup.clone()).unwrap();
    assert_eq!(
        image::load_from_memory(&cleanup_preview.png)
            .unwrap()
            .width(),
        192
    );
    let cleaned = editing::apply_cleanup(
        &projects,
        SaveCleanupInput {
            input: cleanup,
            expected_sha256: cleanup_preview.metadata.sha256,
        },
    )
    .unwrap();

    let kept = assets::approve(&projects, approval(project_id, &cleaned)).unwrap();
    assert_eq!((kept.revision.width, kept.revision.height), (192, 192));
    assert_eq!(
        fs::read(folder.join(&kept.revision.image_path)).unwrap(),
        cleanup_preview.png
    );

    projects.close();
    let reopened = projects.open(&folder).unwrap();
    assert!(
        reopened
            .generation_records
            .iter()
            .any(|entry| entry.result_id == kept.revision.result_id)
    );
    assert_grid_works(&projects, project_id, &source, &source, None);
    assert_grid_works(
        &projects,
        project_id,
        &corrected.candidate,
        &source,
        Some(&corrected.settings),
    );
    assert_grid_works(
        &projects,
        project_id,
        &enlarged.candidate,
        &source,
        Some(&corrected.settings),
    );
    assert_grid_works(
        &projects,
        project_id,
        &threshold.candidate,
        &threshold.candidate,
        None,
    );
    assert_grid_works(&projects, project_id, &cleaned, &cleaned, None);
    let record = Library::new(&root.path().join("device"))
        .record(
            &projects,
            GalleryPreviewInput {
                project_id,
                result_id: enlarged.candidate.result_id,
            },
        )
        .unwrap();
    assert!(record.has_scale_input);
    let bigger = editing::apply_integer_scale(
        &projects,
        ApplyIntegerScaleInput {
            result_id: enlarged.candidate.result_id,
            factor: 4,
            ..scale
        },
    )
    .unwrap();
    assert_eq!(
        bigger.settings.input_result_id,
        corrected.candidate.result_id
    );
    assert_eq!(
        bigger.settings.input_size,
        TargetSize {
            width: 64,
            height: 64
        }
    );
    let bigger_png = fs::read(folder.join(&bigger.candidate.image_path)).unwrap();
    let equivalent =
        editing::apply_integer_scale(&projects, ApplyIntegerScaleInput { factor: 4, ..scale })
            .unwrap();
    assert_eq!(
        bigger_png,
        fs::read(folder.join(equivalent.candidate.image_path)).unwrap()
    );

    // Prepared approval binds the review request to the opened result while its
    // recipe identifies the resolved input. Both identities survive reopening.
    let request = grid(project_id, enlarged.candidate.result_id);
    let prepared = editing::preview_pixel_grid(&projects, request).unwrap();
    let prepared_approval = assets::approve(
        &projects,
        ApprovalInput {
            prepared: Some(PreparedApproval {
                request,
                metadata: prepared.metadata,
            }),
            ..approval(project_id, &enlarged.candidate)
        },
    )
    .unwrap();
    assert_eq!(
        prepared_approval.candidate_result_id,
        enlarged.candidate.result_id
    );
    assert_eq!(
        fs::read(folder.join(&prepared_approval.revision.image_path)).unwrap(),
        prepared.target_png
    );
    projects.close();
    let reopened = projects.open(&folder).unwrap();
    assert!(
        reopened
            .generation_records
            .iter()
            .any(|entry| entry.result_id == prepared_approval.revision.result_id)
    );

    fs::write(folder.join(&enlarged.candidate.image_path), b"damaged PNG").unwrap();
    let selection = ImportedSourceInput {
        project_id,
        result_id: enlarged.candidate.result_id,
    };
    assert_eq!(
        editing::inspect_pixel_grid(&projects, selection),
        Err(editing::PixelGridError::ArtifactUnavailable)
    );
    assert!(matches!(
        editing::prepare_grid_source(&projects, selection)
            .unwrap()
            .preview(),
        Err(editing::PixelGridError::ArtifactUnavailable)
    ));
    let grid_request = grid(project_id, enlarged.candidate.result_id);
    assert!(matches!(
        editing::preview_pixel_grid(&projects, grid_request),
        Err(editing::PixelGridError::ArtifactUnavailable)
    ));
    assert_eq!(
        editing::apply_pixel_grid(&projects, grid_request),
        Err(editing::PixelGridError::ArtifactUnavailable)
    );
    assert!(matches!(
        editing::preview_alpha_threshold(&projects, unchanged),
        Err(editing::BackgroundCandidateError::ArtifactUnavailable)
    ));
    assert_eq!(
        editing::apply_integer_scale(
            &projects,
            ApplyIntegerScaleInput {
                result_id: enlarged.candidate.result_id,
                ..scale
            }
        ),
        Err(editing::IntegerScaleError::ArtifactUnavailable)
    );
}

#[test]
fn native_cutoff_is_a_single_exact_size_edit_and_can_be_replayed_after_reopen() {
    let root = tempfile::tempdir().unwrap();
    let (mut projects, scope, folder) = project(root.path());
    let path = root.path().join("specks.png");
    let mut png = sprite();
    for i in 0..137 {
        // Isolate every speck even under eight-connected adjacency. Give
        // some specks enough opacity to exercise the old ambiguity refusal.
        png.put_pixel(2 * (i % 40), 2 * (i / 40), Rgba([22, 33, 44, 48]));
    }
    png.save(&path).unwrap();
    let source = assets::import_png(&projects, scope, &path).unwrap();
    let original = fs::read(&path).unwrap();
    let project_id = scope.project_id;
    let request = AlphaThresholdInput {
        project_id,
        result_id: source.result_id,
        threshold: 128,
    };
    let count = || fs::read_dir(folder.join("assets")).unwrap().count();
    let preview = editing::preview_alpha_threshold(&projects, request).unwrap();
    assert_eq!((preview.metadata.width, preview.metadata.height), (96, 96));
    assert_eq!(count(), 1);
    let saved = editing::apply_candidate_alpha_threshold(&projects, request).unwrap();
    assert_eq!(count(), 2);
    assert_eq!(
        preview.png,
        fs::read(folder.join(&saved.candidate.image_path)).unwrap()
    );
    assert_eq!(
        original,
        fs::read(folder.join(&saved.settings.preserved_path)).unwrap()
    );
    let high = image::load_from_memory(&preview.png).unwrap().into_rgba8();
    assert_eq!(high.pixels().filter(|p| p[3] > 0).count(), 48 * 38);

    projects.close();
    projects.open(&folder).unwrap();
    let input = ImportedSourceInput {
        project_id,
        result_id: saved.candidate.result_id,
    };
    let inspection = editing::inspect_candidate_background(&projects, input).unwrap();
    assert_eq!(inspection.threshold, Some(128));
    assert!(!inspection.alpha.has_partial_alpha);
    assert!(inspection.has_preserved_partial_alpha);
    let lowered = AlphaThresholdInput {
        result_id: input.result_id,
        threshold: 48,
        ..request
    };
    let low = editing::preview_alpha_threshold(&projects, lowered).unwrap();
    let output = image::load_from_memory(&low.png).unwrap().into_rgba8();
    assert_eq!(
        output.pixels().filter(|p| p[3] > 0).count(),
        48 * 38 + 137 + 5
    );
    let saved_low = editing::apply_candidate_alpha_threshold(&projects, lowered).unwrap();
    assert_eq!(
        low.png,
        fs::read(folder.join(&saved_low.candidate.image_path)).unwrap()
    );
    assert_eq!(original, fs::read(folder.join(&source.image_path)).unwrap());
    fs::remove_file(folder.join(&saved.settings.preserved_path)).unwrap();
    assert!(matches!(
        editing::preview_alpha_threshold(&projects, lowered),
        Err(editing::BackgroundCandidateError::ArtifactUnavailable)
    ));
}

#[test]
fn grid_keeps_palette_lock_remap_and_color_variant_pixels() {
    let root = tempfile::tempdir().unwrap();
    let (projects, scope, folder) = project(root.path());
    let path = root.path().join("sprite.png");
    sprite().save(&path).unwrap();
    let source = assets::import_png(&projects, scope, &path).unwrap();
    let project_id = scope.project_id;
    let palette = styles::save_palette(
        &projects,
        SavePaletteInput {
            editing_id: None,
            project_id,
            name: "Sprite palette".into(),
            colors: vec!["#772333".into()],
        },
    )
    .unwrap();
    let locked = editing::apply_palette_lock(
        &projects,
        editing::ApplyPaletteLockInput {
            project_id,
            result_id: source.result_id,
            palette_id: Some(palette.id),
        },
    )
    .unwrap();
    assert_grid_works(
        &projects,
        project_id,
        &locked.candidate,
        &locked.candidate,
        None,
    );
    let remap = editing::PaletteRemapInput {
        project_id,
        result_id: source.result_id,
        palette_id: palette.id,
    };
    let preview = editing::preview_palette_remap(&projects, remap).unwrap();
    let remapped = editing::apply_palette_remap(
        &projects,
        editing::ApplyPaletteRemapInput {
            remap,
            expected_sha256: preview.sha256,
        },
    )
    .unwrap();
    assert_grid_works(
        &projects,
        project_id,
        &remapped.candidate,
        &remapped.candidate,
        None,
    );
    let input =
        editing::preview_pixel_grid(&projects, grid(project_id, remapped.candidate.result_id))
            .unwrap();
    assert_eq!(
        input.input_png,
        fs::read(folder.join(&remapped.candidate.image_path)).unwrap()
    );

    let variant = editing::ColorVariantInput {
        project_id,
        result_id: source.result_id,
        mappings: vec![editing::ColorMapping {
            source: [59, 103, 201],
            target: [17, 34, 51],
        }],
        mask: None,
        material: None,
    };
    let preview = editing::preview_color_variant(&projects, variant.clone()).unwrap();
    let variant =
        editing::apply_color_variant(&projects, variant, &preview.metadata.sha256).unwrap();
    assert_grid_works(&projects, project_id, &variant, &variant, None);
    let preview =
        editing::preview_pixel_grid(&projects, grid(project_id, variant.result_id)).unwrap();
    assert_eq!(
        preview.input_png,
        fs::read(folder.join(&variant.image_path)).unwrap()
    );
}

#[test]
fn legacy_two_step_native_threshold_reopens_and_can_be_reapplied() {
    let root = tempfile::tempdir().unwrap();
    let (mut projects, scope, folder) = project(root.path());
    let path = root.path().join("sprite.png");
    sprite().save(&path).unwrap();
    let source = assets::import_png(&projects, scope, &path).unwrap();
    let project_id = scope.project_id;
    let background = editing::apply_background(
        &projects,
        editing::ApplyBackgroundInput {
            project_id,
            result_id: source.result_id,
            method: editing::BackgroundMethod::NativeAlpha,
            profile: editing::AlphaProfile::SingleObject,
        },
    )
    .unwrap();
    let request = AlphaThresholdInput {
        project_id,
        result_id: background.candidate.result_id,
        threshold: 128,
    };
    let threshold = editing::apply_candidate_alpha_threshold(&projects, request).unwrap();
    // The version 2 native-alpha recipe has the same fields. For this
    // connected input its two-step path also produces the same PNG bytes.
    for candidate in [&background.candidate, &threshold.candidate] {
        let path = folder.join(&candidate.record_path);
        let mut record: serde_json::Value =
            serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
        record["local"]["algorithmVersion"] = "2".into();
        fs::write(&path, serde_json::to_vec(&record).unwrap()).unwrap();
    }
    projects.close();
    let reopened = projects.open(&folder).unwrap();
    assert!(
        reopened
            .generation_records
            .iter()
            .any(|entry| entry.result_id == threshold.candidate.result_id)
    );
    let restored = editing::preview_alpha_threshold(
        &projects,
        AlphaThresholdInput {
            result_id: threshold.candidate.result_id,
            threshold: 32,
            ..request
        },
    )
    .unwrap();
    assert_eq!(
        (restored.metadata.width, restored.metadata.height),
        (96, 96)
    );
    assert_eq!(
        image::load_from_memory(&restored.png)
            .unwrap()
            .into_rgba8()
            .get_pixel(72, 47)[3],
        255
    );
}

#[test]
fn scale_and_grid_corrections_preserve_the_opened_scaled_revision() {
    let root = tempfile::tempdir().unwrap();
    let (mut projects, scope, folder) = project(root.path());
    let path = root.path().join("sprite.png");
    sprite().save(&path).unwrap();
    let source = assets::import_png(&projects, scope, &path).unwrap();
    let project_id = scope.project_id;
    let base = editing::apply_pixel_grid(&projects, grid(project_id, source.result_id))
        .unwrap()
        .candidate;
    let input = |result_id, factor| ApplyIntegerScaleInput {
        project_id,
        result_id,
        factor,
    };
    let scaled = editing::apply_integer_scale(&projects, input(base.result_id, 3)).unwrap();
    let first = assets::approve(&projects, approval(project_id, &scaled.candidate)).unwrap();
    let first_bytes = fs::read(folder.join(&first.revision.image_path)).unwrap();
    let parent = |approved: &assets::Approval| gameartcraft_core::generation::RevisionReference {
        asset_id: approved.asset_id,
        revision_id: approved.revision_id,
        source_id: approved.revision.source_id,
        sha256: approved.revision.sha256.clone(),
    };
    let inspect = |projects: &Projects, result_id| {
        Library::new(&root.path().join("device"))
            .record(
                projects,
                GalleryPreviewInput {
                    project_id,
                    result_id,
                },
            )
            .unwrap()
    };
    projects.close();
    assert!(projects.open(&folder).unwrap().damaged_records.is_empty());
    let record = inspect(&projects, first.revision.result_id);
    let scale_input = record.scale_input.unwrap();
    assert_eq!(scale_input.base, base);
    assert_eq!(scale_input.saved_factor, Some(3));

    let gridded =
        editing::apply_pixel_grid(&projects, grid(project_id, first.revision.result_id)).unwrap();
    assert_eq!(gridded.settings.input_result_id, first.revision.result_id);
    assert_eq!(
        inspect(&projects, gridded.candidate.result_id).steps[1].revision,
        Some(parent(&first))
    );

    let rescaled =
        editing::apply_integer_scale(&projects, input(first.revision.result_id, 4)).unwrap();
    assert_eq!(rescaled.settings.input_result_id, base.result_id);
    assert_eq!(rescaled.candidate.width, 256);
    // Replacing a factor before approval still points to the opened Revision.
    let replacement =
        editing::apply_integer_scale(&projects, input(rescaled.candidate.result_id, 2)).unwrap();
    assert_eq!(replacement.settings.input_result_id, base.result_id);
    assert_eq!(replacement.candidate.width, 128);
    projects.close();
    assert!(projects.open(&folder).unwrap().damaged_records.is_empty());
    assert_eq!(
        inspect(&projects, replacement.candidate.result_id).steps[1].revision,
        Some(parent(&first))
    );

    let second = assets::approve(
        &projects,
        ApprovalInput {
            correction_parent: Some(parent(&first)),
            ..approval(project_id, &replacement.candidate)
        },
    )
    .unwrap();
    assert_eq!(second.asset_id, first.asset_id);
    let regridded =
        editing::apply_pixel_grid(&projects, grid(project_id, second.revision.result_id)).unwrap();
    let third = assets::approve(
        &projects,
        ApprovalInput {
            correction_parent: Some(parent(&second)),
            ..approval(project_id, &regridded.candidate)
        },
    )
    .unwrap();
    assert_eq!(third.asset_id, first.asset_id);
    projects.close();
    let reopened = projects.open(&folder).unwrap();
    assert!(reopened.damaged_records.is_empty());
    assert!(reopened.generation_records.iter().any(|entry| {
        entry.result_id == third.revision.result_id && entry.active_revision == Some(true)
    }));
    assert_eq!(
        fs::read(folder.join(&first.revision.image_path)).unwrap(),
        first_bytes
    );
}
