#![cfg(any(unix, windows))]

use gameartcraft_core::{
    assets::{self, ProjectAssetsInput},
    editing::{self, ApplyPixelGridInput, GridFit},
    generation::TargetSize,
    projects::Projects,
};
use std::fs;

#[test]
fn native_size_pixel_art_imports_and_same_size_edits_can_scale_directly() {
    use gameartcraft_core::{
        assets::ConfirmImportInput,
        editing::{
            AlphaProfile, AlphaThresholdInput, ApplyBackgroundInput, ApplyIntegerScaleInput,
            ApplyPaletteRemapInput, BackgroundMethod, CleanupInput, CleanupPoint,
            IntegerScaleError, PaletteRemapInput, SaveCleanupInput,
        },
        generation::ArtType,
        library::{GalleryPreviewInput, Library},
        styles::{self, SavePaletteInput},
    };
    use image::{Rgba, RgbaImage};

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    RgbaImage::from_fn(32, 16, |x, y| match (x, y) {
        (0, 0) => Rgba([0; 4]),
        (1, 0) => Rgba([220, 50, 25, 90]),
        _ => Rgba([220, 50, 25, 255]),
    })
    .save(&external)
    .unwrap();
    let mut projects = Projects::default();
    let project_id = projects.create(&folder, "Scale").unwrap().id;
    let scope = ProjectAssetsInput { project_id };
    let library = Library::new(&root.path().join("device"));
    let source = |art_type, target_size| {
        let hash = assets::inspect_import_png(&projects, scope, &external)
            .unwrap()
            .metadata
            .sha256;
        assets::import_confirmed_png(
            &projects,
            ConfirmImportInput {
                project_id,
                art_type,
                target_size,
            },
            &external,
            &hash,
        )
        .unwrap()
    };
    let assert_can_scale = |projects: &Projects, candidate: &assets::Candidate| {
        let record = library
            .record(
                projects,
                GalleryPreviewInput {
                    project_id,
                    result_id: candidate.result_id,
                },
            )
            .unwrap();
        let scale_input = record.scale_input.unwrap();
        assert_eq!(scale_input.base, *candidate);
        assert_eq!(scale_input.saved_factor, None);
        let scaled = editing::apply_integer_scale(
            projects,
            ApplyIntegerScaleInput {
                project_id,
                result_id: candidate.result_id,
                factor: 3,
            },
        )
        .unwrap();
        assert_eq!(scaled.settings.input_result_id, candidate.result_id);
        assert_eq!((scaled.candidate.width, scaled.candidate.height), (96, 48));
        let base = image::open(folder.join(&candidate.image_path))
            .unwrap()
            .into_rgba8();
        let output = image::open(folder.join(&scaled.candidate.image_path))
            .unwrap()
            .into_rgba8();
        for (x, y, pixel) in output.enumerate_pixels() {
            assert_eq!(pixel, base.get_pixel(x / 3, y / 3));
        }
    };
    let native = source(
        Some(ArtType::PixelArt),
        Some(TargetSize {
            width: 32,
            height: 16,
        }),
    );
    assert_can_scale(&projects, &native);
    let cutout = editing::apply_background(
        &projects,
        ApplyBackgroundInput {
            project_id,
            result_id: native.result_id,
            method: BackgroundMethod::NativeAlpha,
            profile: AlphaProfile::SingleObject,
        },
    )
    .unwrap()
    .candidate;
    assert_can_scale(&projects, &cutout);
    let alpha = editing::apply_candidate_alpha_threshold(
        &projects,
        AlphaThresholdInput {
            project_id,
            result_id: cutout.result_id,
            threshold: 128,
        },
    )
    .unwrap()
    .candidate;
    assert_can_scale(&projects, &alpha);
    let cleanup = CleanupInput {
        project_id,
        result_id: alpha.result_id,
        strokes: vec![vec![vec![CleanupPoint { x: 2, y: 0 }]].into()],
    };
    let preview = editing::preview_cleanup(&projects, cleanup.clone()).unwrap();
    let erased = editing::apply_cleanup(
        &projects,
        SaveCleanupInput {
            input: cleanup,
            expected_sha256: preview.metadata.sha256,
        },
    )
    .unwrap();
    assert_can_scale(&projects, &erased);
    let palette = styles::save_palette(
        &projects,
        SavePaletteInput {
            project_id,
            editing_id: None,
            name: "Blue".into(),
            colors: vec!["#0000FF".into(), "#0088FF".into()],
        },
    )
    .unwrap();
    let remap = PaletteRemapInput {
        project_id,
        result_id: erased.result_id,
        palette_id: palette.id,
    };
    let preview = editing::preview_palette_remap(&projects, remap).unwrap();
    let recolored = editing::apply_palette_remap(
        &projects,
        ApplyPaletteRemapInput {
            remap,
            expected_sha256: preview.sha256,
        },
    )
    .unwrap()
    .candidate;
    assert_can_scale(&projects, &recolored);

    let wrong_target = source(
        Some(ArtType::PixelArt),
        Some(TargetSize {
            width: 16,
            height: 8,
        }),
    );
    let hd = source(Some(ArtType::Hd), None);
    let untyped = source(None, None);
    RgbaImage::from_pixel(129, 16, Rgba([220, 50, 25, 255]))
        .save(&external)
        .unwrap();
    let too_wide = source(Some(ArtType::PixelArt), None);
    for ineligible in [wrong_target, hd, untyped, too_wide] {
        assert!(
            library
                .record(
                    &projects,
                    GalleryPreviewInput {
                        project_id,
                        result_id: ineligible.result_id,
                    }
                )
                .unwrap()
                .scale_input
                .is_none()
        );
        assert_eq!(
            editing::apply_integer_scale(
                &projects,
                ApplyIntegerScaleInput {
                    project_id,
                    result_id: ineligible.result_id,
                    factor: 3,
                }
            ),
            Err(IntegerScaleError::PreparationRequired)
        );
    }
    projects.close();
    projects.open(&folder).unwrap();
    assert_can_scale(&projects, &recolored);
}

fn import_grid(
    root: &std::path::Path,
    projects: &Projects,
    project_id: uuid::Uuid,
) -> (assets::Candidate, assets::Candidate) {
    let external = root.join("source.png");
    fs::write(&external, include_bytes!("fixtures/pixel-grid-soft.png")).unwrap();
    let scope = ProjectAssetsInput { project_id };
    let source = assets::import_png(projects, scope, &external).unwrap();
    let grid = editing::apply_pixel_grid(
        projects,
        ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
            colors: None,
            trim: false,
            project_id,
            result_id: source.result_id,
            target_size: TargetSize {
                width: 32,
                height: 32,
            },
            manual_grid: None,
            fit: GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
        },
    )
    .unwrap()
    .candidate;
    (source, grid)
}

#[test]
fn integer_scale_repeats_every_corrected_rgba_pixel_without_changing_inputs() {
    use gameartcraft_core::assets::ImportedSourceInput;
    use gameartcraft_core::editing::{ApplyIntegerScaleInput, IntegerScaleError};
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Scale").unwrap();
    let (source, grid) = import_grid(root.path(), &projects, project.id);
    let grid_bytes = fs::read(folder.join(&grid.image_path)).unwrap();
    let grid_record = fs::read(folder.join(&grid.record_path)).unwrap();
    let source_bytes = fs::read(folder.join(&source.image_path)).unwrap();
    let source_record = fs::read(folder.join(&source.record_path)).unwrap();
    let input = ApplyIntegerScaleInput {
        project_id: project.id,
        result_id: grid.result_id,
        factor: 2,
    };
    let scaled = editing::apply_integer_scale(&projects, input).unwrap();
    let decoded = image::open(folder.join(&scaled.candidate.image_path))
        .unwrap()
        .into_rgba8();
    let original = image::load_from_memory(&grid_bytes).unwrap().into_rgba8();
    assert_eq!(decoded.dimensions(), (64, 64));
    for (x, y, p) in original.enumerate_pixels() {
        for (dx, dy) in [(0, 0), (0, 1), (1, 0), (1, 1)] {
            assert_eq!(decoded.get_pixel(2 * x + dx, 2 * y + dy), p);
        }
    }
    assert_eq!(scaled.candidate.source_id, source.source_id);
    assert_ne!(scaled.candidate.result_id, grid.result_id);
    assert_ne!(scaled.candidate.result_id, source.result_id);
    assert_eq!(scaled.settings.input_result_id, grid.result_id);
    let repeated = editing::apply_integer_scale(&projects, input).unwrap();
    assert_eq!(repeated.candidate.sha256, scaled.candidate.sha256);
    assert_eq!(
        editing::apply_integer_scale(&projects, ApplyIntegerScaleInput { factor: 1, ..input }),
        Err(IntegerScaleError::InvalidFactor)
    );
    assert_eq!(
        editing::apply_integer_scale(
            &projects,
            ApplyIntegerScaleInput {
                factor: 16384,
                ..input
            }
        ),
        Err(IntegerScaleError::ProcessingLimit)
    );
    assert_eq!(
        editing::apply_integer_scale(
            &projects,
            ApplyIntegerScaleInput {
                result_id: source.result_id,
                ..input
            }
        ),
        Err(IntegerScaleError::PreparationRequired)
    );
    assert_eq!(fs::read(folder.join(&grid.image_path)).unwrap(), grid_bytes);
    assert_eq!(
        fs::read(folder.join(&grid.record_path)).unwrap(),
        grid_record
    );
    assert_eq!(
        fs::read(folder.join(&source.image_path)).unwrap(),
        source_bytes
    );
    assert_eq!(
        fs::read(folder.join(&source.record_path)).unwrap(),
        source_record
    );
    projects.close();
    assert_eq!(projects.open(&folder).unwrap().generation_records.len(), 4);
    let results = editing::list_integer_scale_results(
        &projects,
        ImportedSourceInput {
            project_id: project.id,
            result_id: grid.result_id,
        },
    )
    .unwrap();
    assert_eq!(results.len(), 2);
    assert!(results.contains(&scaled));
    assert!(
        editing::prepare_integer_scale_preview(
            &projects,
            ImportedSourceInput {
                project_id: project.id,
                result_id: scaled.candidate.result_id
            }
        )
        .unwrap()
        .run()
        .is_ok()
    );
    // A valid scaled result larger than a gallery thumbnail must still be
    // available at its actual size in the editor.
    let large = editing::apply_integer_scale(
        &projects,
        ApplyIntegerScaleInput {
            factor: 10,
            ..input
        },
    )
    .unwrap();
    let preview = editing::prepare_integer_scale_preview(
        &projects,
        ImportedSourceInput {
            project_id: project.id,
            result_id: large.candidate.result_id,
        },
    )
    .unwrap()
    .run()
    .unwrap();
    let actual = image::load_from_memory(&preview).unwrap().into_rgba8();
    assert_eq!(actual.dimensions(), (320, 320));
    assert!(
        actual
            == image::open(folder.join(&large.candidate.image_path))
                .unwrap()
                .into_rgba8()
    );
}

#[test]
fn scaling_a_reopened_revision_approves_and_exports_exact_blocks_on_the_same_asset() {
    use gameartcraft_core::{
        assets::ImportedSourceInput,
        editing::ApplyIntegerScaleInput,
        exports::{self, WritePngInput},
        generation::RevisionReference,
    };

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Scale").unwrap();
    let (_, grid) = import_grid(root.path(), &projects, project.id);
    let grid_bytes = fs::read(folder.join(&grid.image_path)).unwrap();
    let approved = assets::approve(
        &projects,
        assets::ApprovalInput {
            project_id: project.id,
            result_id: grid.result_id,
            expected_sha256: grid.sha256,
            correction_parent: None,
            name: Some("Sprite".into()),
            tags: vec![],
            operation_id: None,
            prepared: None,
        },
    )
    .unwrap();
    let revision = &approved.revision;
    projects.close();
    projects.open(&folder).unwrap();
    let from_revision = editing::apply_integer_scale(
        &projects,
        ApplyIntegerScaleInput {
            project_id: project.id,
            result_id: revision.result_id,
            factor: 2,
        },
    )
    .unwrap();
    assert_eq!(from_revision.settings.input_result_id, revision.result_id);
    assert_eq!(
        fs::read(folder.join(&revision.image_path)).unwrap(),
        grid_bytes
    );
    let corrected = assets::approve(
        &projects,
        assets::ApprovalInput {
            project_id: project.id,
            result_id: from_revision.candidate.result_id,
            expected_sha256: from_revision.candidate.sha256.clone(),
            correction_parent: Some(RevisionReference {
                asset_id: approved.asset_id,
                revision_id: approved.revision_id,
                source_id: revision.source_id,
                sha256: revision.sha256.clone(),
            }),
            name: None,
            tags: vec![],
            operation_id: None,
            prepared: None,
        },
    )
    .unwrap();
    assert_eq!(corrected.asset_id, approved.asset_id);
    assert_ne!(corrected.revision_id, approved.revision_id);
    projects.close();
    projects.open(&folder).unwrap();
    assert!(
        editing::list_integer_scale_results(
            &projects,
            ImportedSourceInput {
                project_id: project.id,
                result_id: revision.result_id,
            }
        )
        .unwrap()
        .contains(&from_revision)
    );
    let path = root.path().join("sprite.png");
    let receipt = exports::prepare_png_export(
        &projects,
        WritePngInput {
            project_id: project.id,
            revision_id: corrected.revision_id,
        },
    )
    .unwrap()
    .run(&path, None)
    .unwrap();
    assert_eq!(receipt.validation.block_factor, Some(2));
    let original = image::load_from_memory(&grid_bytes).unwrap().into_rgba8();
    let delivered = image::open(path).unwrap().into_rgba8();
    assert_eq!(delivered.dimensions(), (64, 64));
    for (x, y, pixel) in delivered.enumerate_pixels() {
        assert_eq!(pixel, original.get_pixel(x / 2, y / 2));
    }
}

#[test]
fn integer_scale_shared_contract() {
    use gameartcraft_core::editing::{
        ApplyIntegerScaleInput, IntegerScaleError, IntegerScaleResult,
    };
    let fixture: serde_json::Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/integer-scale.json"
    ))
    .unwrap();
    let input: ApplyIntegerScaleInput = serde_json::from_value(fixture["input"].clone()).unwrap();
    assert_eq!(serde_json::to_value(input).unwrap(), fixture["input"]);
    let output: IntegerScaleResult = serde_json::from_value(fixture["result"].clone()).unwrap();
    assert_eq!(serde_json::to_value(output).unwrap(), fixture["result"]);
    for error in fixture["errors"].as_array().unwrap() {
        let code: IntegerScaleError = serde_json::from_value(error.clone()).unwrap();
        assert_eq!(serde_json::to_value(code).unwrap(), *error);
    }
    let mut fractional = fixture["input"].clone();
    fractional["factor"] = serde_json::json!(1.5);
    assert!(serde_json::from_value::<ApplyIntegerScaleInput>(fractional).is_err());
}

#[test]
fn rectangular_grid_enlarges_binary_alpha_pixels_and_rejects_corruption() {
    use gameartcraft_core::editing::{ApplyIntegerScaleInput, IntegerScaleError, PixelGrid};
    use image::{Rgba, RgbaImage};
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    let literal = [
        Rgba([230, 40, 30, 255]),
        Rgba([0, 0, 0, 0]),
        Rgba([25, 90, 220, 127]),
        Rgba([9, 10, 11, 1]),
        Rgba([240, 50, 17, 200]),
        Rgba([0, 0, 0, 0]),
    ];
    RgbaImage::from_fn(3, 2, |x, y| literal[(y * 3 + x) as usize])
        .save(&external)
        .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Scale").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let grid = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
            colors: None,
            trim: false,
            project_id: project.id,
            result_id: source.result_id,
            target_size: TargetSize {
                width: 3,
                height: 2,
            },
            manual_grid: Some(PixelGrid {
                pitch_x: 1.0,
                pitch_y: 1.0,
                phase_x: 0.0,
                phase_y: 0.0,
            }),
            fit: GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
        },
    )
    .unwrap()
    .candidate;
    let input = ApplyIntegerScaleInput {
        project_id: project.id,
        result_id: grid.result_id,
        factor: 3,
    };
    let result = editing::apply_integer_scale(&projects, input).unwrap();
    let image = image::open(folder.join(&result.candidate.image_path))
        .unwrap()
        .into_rgba8();
    assert_eq!(image.dimensions(), (9, 6));
    let prepared = [
        Rgba([230, 40, 30, 255]),
        Rgba([0; 4]),
        Rgba([0; 4]),
        Rgba([0; 4]),
        Rgba([240, 50, 17, 255]),
        Rgba([0; 4]),
    ];
    for (x, y, pixel) in image.enumerate_pixels() {
        assert_eq!(*pixel, prepared[(y / 3 * 3 + x / 3) as usize]);
    }
    let bytes = fs::read(folder.join(&result.candidate.image_path)).unwrap();
    fs::write(folder.join(&grid.image_path), b"damaged").unwrap();
    assert_eq!(
        editing::apply_integer_scale(&projects, input),
        Err(IntegerScaleError::ArtifactUnavailable)
    );
    assert_eq!(
        fs::read(folder.join(&result.candidate.image_path)).unwrap(),
        bytes
    );
    assert_eq!(fs::read_dir(folder.join("assets")).unwrap().count(), 3);
    projects.close();
    assert_eq!(
        editing::apply_integer_scale(&projects, input),
        Err(IntegerScaleError::ProjectRequired)
    );
}

use proptest::prelude::*;

proptest! {
    #![proptest_config(ProptestConfig {
        cases: 32,
        failure_persistence: Some(Box::new(proptest::test_runner::FileFailurePersistence::WithSource("proptest-regressions"))),
        ..ProptestConfig::default()
    })]
    #[test]
    fn local_grid_and_scale_preserve_decoded_rgba_blocks(
        (width, height, pixels) in (1_u32..9, 1_u32..9).prop_flat_map(|(w, h)| {
            (Just(w), Just(h), prop::collection::vec(any::<[u8; 4]>(), (w * h) as usize))
        }).prop_filter("import refuses an image with no visible pixel", |(_, _, pixels)| {
            pixels.iter().any(|pixel| pixel[3] > 0)
        }),
        factor in 2_u32..6,
    ) {
        use gameartcraft_core::editing::{ApplyIntegerScaleInput, PixelGrid};
        use image::{Rgba, RgbaImage};
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join("art");
        fs::create_dir(&folder).unwrap();
        let external = root.path().join("source.png");
        RgbaImage::from_fn(width, height, |x, y| Rgba(pixels[(y * width + x) as usize]))
            .save(&external).unwrap();
        let mut projects = Projects::default();
        let project = projects.create(&folder, "Scale property").unwrap();
        let source = assets::import_png(&projects, ProjectAssetsInput { project_id: project.id }, &external).unwrap();
        let corrected = editing::apply_pixel_grid(&projects, ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
            colors: None,
            trim: false,
            project_id: project.id, result_id: source.result_id,
            target_size: TargetSize { width, height },
            manual_grid: Some(PixelGrid { pitch_x: 1.0, pitch_y: 1.0, phase_x: 0.0, phase_y: 0.0 }),
            fit: GridFit::Pad, palette_id: None, alpha_threshold: None,
        }).unwrap();
        let grid = image::open(folder.join(&corrected.candidate.image_path)).unwrap().into_rgba8();
        prop_assert_eq!(grid.dimensions(), (width, height));
        let scaled = editing::apply_integer_scale(&projects, ApplyIntegerScaleInput {
            project_id: project.id, result_id: corrected.candidate.result_id, factor
        }).unwrap();
        let expanded = image::open(folder.join(&scaled.candidate.image_path)).unwrap().into_rgba8();
        prop_assert_eq!(expanded.dimensions(), (width * factor, height * factor));
        for (x, y, pixel) in grid.enumerate_pixels() {
            let expected = pixels[(y * width + x) as usize];
            prop_assert_eq!(pixel.0, if expected[3] < 128 {
                [0; 4]
            } else {
                [expected[0], expected[1], expected[2], 255]
            });
            for dy in 0..factor {
                for dx in 0..factor {
                    prop_assert_eq!(expanded.get_pixel(x * factor + dx, y * factor + dy), pixel);
                }
            }
        }
    }
}

#[test]
fn reversing_scale_preserves_native_rgba_and_previews_mixed_blocks() {
    use gameartcraft_core::{
        ActionId,
        assets::{ConfirmImportInput, ImportedSourceInput},
        editing::{
            ApplyIntegerScaleInput, CleanupInput, CleanupPoint, IntegerScaleError, SaveCleanupInput,
        },
        generation::ArtType,
        library::{GalleryPreviewInput, Library},
    };
    use image::{ImageBuffer, Rgba};

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    let partial = Rgba([65530, 400, 255, 22000]);
    let solid = Rgba([177, 38000, 51000, u16::MAX]);
    let source_image: ImageBuffer<Rgba<u16>, Vec<u16>> =
        ImageBuffer::from_fn(3, 2, |x, _| if x == 0 { partial } else { solid });
    source_image.save(&external).unwrap();
    let mut projects = Projects::default();
    let project_id = projects.create(&folder, "Scale removal").unwrap().id;
    let inspection =
        assets::inspect_import_png(&projects, ProjectAssetsInput { project_id }, &external)
            .unwrap();
    let imported = assets::import_confirmed_png(
        &projects,
        ConfirmImportInput {
            project_id,
            art_type: Some(ArtType::PixelArt),
            target_size: None,
        },
        &external,
        &inspection.metadata.sha256,
    )
    .unwrap();
    let remove = |projects: &Projects, result_id| {
        editing::prepare_scale_removal(
            projects,
            ImportedSourceInput {
                project_id,
                result_id,
            },
        )
        .unwrap()
    };
    let scaled = editing::apply_integer_scale(
        &projects,
        ApplyIntegerScaleInput {
            project_id,
            result_id: imported.result_id,
            factor: 2,
        },
    )
    .unwrap()
    .candidate;
    let untouched = remove(&projects, scaled.result_id).preview().unwrap();
    assert_eq!(untouched.metadata.mixed_pixels, 0);
    assert_eq!(
        image::load_from_memory(&untouched.png)
            .unwrap()
            .into_rgba16(),
        source_image
    );

    let erased = |points: Vec<CleanupPoint>| {
        let input = CleanupInput {
            project_id,
            result_id: scaled.result_id,
            strokes: vec![
                points
                    .into_iter()
                    .map(|point| vec![point])
                    .collect::<Vec<_>>()
                    .into(),
            ],
        };
        let preview = editing::preview_cleanup(&projects, input.clone()).unwrap();
        editing::apply_cleanup(
            &projects,
            SaveCleanupInput {
                input,
                expected_sha256: preview.metadata.sha256,
            },
        )
        .unwrap()
    };
    let whole = erased(vec![
        CleanupPoint { x: 2, y: 0 },
        CleanupPoint { x: 3, y: 0 },
        CleanupPoint { x: 3, y: 1 },
        CleanupPoint { x: 2, y: 1 },
    ]);
    let preview = remove(&projects, whole.result_id).preview().unwrap();
    assert_eq!(preview.metadata.mixed_pixels, 0);
    let reduced = image::load_from_memory(&preview.png).unwrap().into_rgba16();
    assert_eq!(*reduced.get_pixel(0, 0), partial);
    assert_eq!(reduced.get_pixel(1, 0)[3], 0);

    // One mixed block has a tie with the center erased; the other has
    // an erased center but a clear majority for the original color.
    let mixed = erased(vec![
        CleanupPoint { x: 3, y: 0 },
        CleanupPoint { x: 3, y: 1 },
        CleanupPoint { x: 5, y: 1 },
    ]);
    let action = ActionId::new();
    let preview = remove(&projects, mixed.result_id).preview().unwrap();
    assert_eq!(preview.metadata.mixed_pixels, 2);
    let reduced = image::load_from_memory(&preview.png).unwrap();
    assert_eq!(reduced.color(), image::ColorType::Rgba16);
    let reduced = reduced.into_rgba16();
    assert_eq!(*reduced.get_pixel(0, 0), partial);
    assert_eq!(reduced.get_pixel(1, 0)[3], 0);
    assert_eq!(*reduced.get_pixel(2, 0), solid);
    assert_eq!(
        remove(&projects, mixed.result_id).run(action, &untouched.metadata.sha256),
        Err(IntegerScaleError::PreviewChanged)
    );
    let saved = remove(&projects, mixed.result_id)
        .run(action, &preview.metadata.sha256)
        .unwrap();
    assert_eq!(
        fs::read(folder.join(&saved.image_path)).unwrap(),
        preview.png
    );

    projects.close();
    projects.open(&folder).unwrap();
    assert_eq!(
        remove(&projects, mixed.result_id)
            .run(action, &preview.metadata.sha256)
            .unwrap(),
        saved
    );
    let library = Library::new(&root.path().join("device"));
    let record = library
        .record(
            &projects,
            GalleryPreviewInput {
                project_id,
                result_id: saved.result_id,
            },
        )
        .unwrap();
    assert_eq!(
        record.steps[0].local.as_ref().unwrap().operation,
        "removeIntegerScale"
    );
    assert_eq!(record.steps[1].result, mixed);
    assert_eq!(record.scale_input.unwrap().base, saved);
    let rescaled = editing::apply_integer_scale(
        &projects,
        ApplyIntegerScaleInput {
            project_id,
            result_id: saved.result_id,
            factor: 3,
        },
    )
    .unwrap();
    assert_eq!(rescaled.settings.input_result_id, saved.result_id);
    assert_eq!(
        (rescaled.candidate.width, rescaled.candidate.height),
        (9, 6)
    );
}
