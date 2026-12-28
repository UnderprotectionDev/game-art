use gameartcraft_core::editing::{
    AlphaProfile, BackgroundMethod, inspect_background, prepare_background,
};
use image::{DynamicImage, Rgba, RgbaImage};
use proptest::prelude::{Just, Strategy, any, prop_assert_eq};
use tokio_util::sync::CancellationToken;

#[test]
fn opaque_rgba_is_not_native_alpha_and_border_key_preserves_core_rgb() {
    let token = CancellationToken::new();
    let mut pixels = RgbaImage::from_pixel(32, 32, Rgba([10, 200, 40, 255]));
    for y in 12..24 {
        for x in 12..20 {
            pixels.put_pixel(x, y, Rgba([80, 90, 100, 255]));
        }
    }
    // A matching but enclosed pixel is not connected to the background.
    pixels.put_pixel(15, 15, Rgba([10, 200, 40, 255]));
    let input = DynamicImage::ImageRgba8(pixels.clone());
    assert!(!inspect_background(&input).has_transparency);
    let result = prepare_background(
        &input,
        BackgroundMethod::Auto,
        AlphaProfile::SingleObject,
        &token,
    )
    .unwrap()
    .into_rgba8();
    assert_eq!(result.get_pixel(0, 0)[3], 0);
    assert_eq!(*result.get_pixel(12, 12), Rgba([80, 90, 100, 255]));
    assert_eq!(*result.get_pixel(15, 15), Rgba([10, 200, 40, 255]));
    assert_eq!(input.into_rgba8(), pixels);
}

#[test]
fn native_alpha_remains_the_preserved_source_and_threshold_restores_tip() {
    use gameartcraft_core::editing::apply_alpha_threshold;
    let token = CancellationToken::new();
    let mut pixels = RgbaImage::from_pixel(32, 32, Rgba([0, 0, 0, 0]));
    for y in 12..24 {
        for x in 12..20 {
            pixels.put_pixel(x, y, Rgba([80, 90, 100, 255]));
        }
    }
    pixels.put_pixel(20, 11, Rgba([180, 190, 200, 96]));
    pixels.put_pixel(21, 10, Rgba([180, 190, 200, 64]));
    pixels.put_pixel(2, 2, Rgba([10, 200, 40, 12]));
    let input = DynamicImage::ImageRgba8(pixels.clone());
    let inspection = inspect_background(&input);
    assert!(inspection.has_transparency && inspection.has_partial_alpha);
    let preserved = prepare_background(
        &input,
        BackgroundMethod::Auto,
        AlphaProfile::SingleObject,
        &token,
    )
    .unwrap();
    assert_eq!(preserved.to_rgba8(), pixels);
    let clean = apply_alpha_threshold(&preserved, None, AlphaProfile::SingleObject, &token)
        .unwrap()
        .into_rgba8();
    assert_eq!(*clean.get_pixel(21, 10), Rgba([180, 190, 200, 64]));
    assert_eq!(clean.get_pixel(2, 2)[3], 0);
    let high = apply_alpha_threshold(&preserved, Some(128), AlphaProfile::SingleObject, &token)
        .unwrap()
        .into_rgba8();
    let low = apply_alpha_threshold(&preserved, Some(32), AlphaProfile::SingleObject, &token)
        .unwrap()
        .into_rgba8();
    assert_eq!(high.get_pixel(21, 10)[3], 0);
    assert_eq!(*low.get_pixel(21, 10), Rgba([180, 190, 200, 255]));
    assert_eq!(*low.get_pixel(12, 12), Rgba([80, 90, 100, 255]));
    assert_eq!(preserved.into_rgba8(), pixels);
}

#[test]
fn meaningful_separate_details_or_ambiguous_background_are_not_deleted() {
    use gameartcraft_core::editing::{BackgroundError, apply_alpha_threshold};
    let token = CancellationToken::new();
    let input = image::load_from_memory(include_bytes!(
        "fixtures/background-transparency/knight-separated.png"
    ))
    .unwrap();
    assert_eq!(
        prepare_background(
            &input,
            BackgroundMethod::Auto,
            AlphaProfile::SingleObject,
            &token
        )
        .unwrap()
        .to_rgba8(),
        input.to_rgba8()
    );
    let thresholded = apply_alpha_threshold(&input, Some(128), AlphaProfile::SingleObject, &token)
        .unwrap()
        .into_rgba8();
    for (before, after) in input.to_rgba8().pixels().zip(thresholded.pixels()) {
        assert_eq!(after[3], if before[3] >= 128 { 255 } else { 0 });
    }
    let gradient = image::load_from_memory(include_bytes!(
        "fixtures/background-transparency/gradient-background.png"
    ))
    .unwrap();
    assert_eq!(
        prepare_background(
            &gradient,
            BackgroundMethod::Auto,
            AlphaProfile::SingleObject,
            &token
        ),
        Err(BackgroundError::AmbiguousBackground)
    );
    assert_eq!(
        prepare_background(
            &gradient,
            BackgroundMethod::ChromaKey {
                color: [25, 105, 145],
                tolerance: 1,
                remove_pieces: false,
                remove_enclosed: false,
            },
            AlphaProfile::SingleObject,
            &token,
        ),
        Err(BackgroundError::AmbiguousBackground)
    );
    let keyed = prepare_background(
        &gradient,
        BackgroundMethod::ChromaKey {
            color: [40, 120, 160],
            tolerance: 16,
            remove_pieces: false,
            remove_enclosed: false,
        },
        AlphaProfile::SingleObject,
        &token,
    )
    .unwrap()
    .into_rgba8();
    assert_eq!(keyed.get_pixel(0, 0)[3], 0);
    assert_eq!(keyed.get_pixel(31, 31)[3], 0);
    assert_eq!(*keyed.get_pixel(15, 15), Rgba([250, 220, 115, 255]));
    token.cancel();
    assert_eq!(
        prepare_background(
            &gradient,
            BackgroundMethod::Auto,
            AlphaProfile::SingleObject,
            &token
        ),
        Err(BackgroundError::Cancelled)
    );
}

#[test]
fn gradual_alpha_profile_preserves_soft_edges_and_separate_glow() {
    use gameartcraft_core::editing::{BackgroundError, apply_alpha_threshold};
    let token = CancellationToken::new();
    let image = image::load_from_memory(include_bytes!(
        "fixtures/background-transparency/potion-native.png"
    ))
    .unwrap();
    let preserved = prepare_background(
        &image,
        BackgroundMethod::Auto,
        AlphaProfile::PreserveGradients,
        &token,
    )
    .unwrap();
    assert_eq!(preserved, image);
    assert_eq!(
        apply_alpha_threshold(&preserved, None, AlphaProfile::PreserveGradients, &token).unwrap(),
        image
    );
    assert_eq!(
        apply_alpha_threshold(
            &preserved,
            Some(128),
            AlphaProfile::PreserveGradients,
            &token
        ),
        Err(BackgroundError::UnsupportedProfile)
    );
    let opaque = image::load_from_memory(include_bytes!(
        "fixtures/background-transparency/potion-composited.png"
    ))
    .unwrap();
    assert_eq!(
        prepare_background(
            &opaque,
            BackgroundMethod::Auto,
            AlphaProfile::PreserveGradients,
            &token
        ),
        Err(BackgroundError::UnsupportedProfile)
    );
}

#[test]
fn native_sixteen_bit_alpha_is_not_rounded_away_in_inspection_or_preservation() {
    use image::ImageBuffer;
    let token = CancellationToken::new();
    let image = DynamicImage::ImageRgba16(ImageBuffer::from_fn(2, 1, |x, _| {
        if x == 0 {
            Rgba([1000, 2020, 3000, 65534])
        } else {
            Rgba([44, 55, 66, 0])
        }
    }));
    let inspection = inspect_background(&image);
    assert!(inspection.has_transparency && inspection.has_partial_alpha);
    assert_eq!(
        prepare_background(
            &image,
            BackgroundMethod::NativeAlpha,
            AlphaProfile::PreserveGradients,
            &token
        )
        .unwrap(),
        image
    );
}

/// This is a local decision experiment, not a background Candidate lifecycle
/// or fresh native provider acceptance. Import actual PNGs, preserve originals,
/// and exercise the existing product grid, integer scale and delivery decoder.
#[test]
#[cfg(unix)]
fn decision_fixtures_round_trip_through_product_pixels_without_ai_jobs() {
    use gameartcraft_core::{
        assets::{self, ProjectAssetsInput},
        editing::{self, ApplyIntegerScaleInput, ApplyPixelGridInput, GridFit, PixelGrid},
        exports,
        generation::TargetSize,
        jobs::Jobs,
        projects::Projects,
    };
    use std::{fs, path::Path};
    let fixtures =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/background-transparency");
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Background decision").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    assert!(jobs.list(&projects).unwrap().is_empty());
    let token = CancellationToken::new();
    let mut preserved_files = Vec::new();
    let cases = [
        (
            "knight-native",
            BackgroundMethod::NativeAlpha,
            AlphaProfile::SingleObject,
        ),
        (
            "knight-opaque",
            BackgroundMethod::Auto,
            AlphaProfile::SingleObject,
        ),
        (
            "knight-composited",
            BackgroundMethod::Auto,
            AlphaProfile::SingleObject,
        ),
        (
            "gradient-background",
            BackgroundMethod::ChromaKey {
                color: [40, 120, 160],
                tolerance: 16,
                remove_pieces: false,
                remove_enclosed: false,
            },
            AlphaProfile::SingleObject,
        ),
        (
            "potion-native",
            BackgroundMethod::NativeAlpha,
            AlphaProfile::PreserveGradients,
        ),
    ];
    for (name, method, profile) in cases {
        let external = fixtures.join(format!("{name}.png"));
        let bytes = fs::read(&external).unwrap();
        let source = assets::import_png(&projects, scope, &external).unwrap();
        let source_path = folder.join(&source.image_path);
        assert_eq!(fs::read(&source_path).unwrap(), bytes);
        let decoded = image::open(&source_path).unwrap();
        let preserved = prepare_background(&decoded, method, profile, &token).unwrap();
        let pre_path = root.path().join(format!("{name}-pre.png"));
        preserved.save(&pre_path).unwrap();
        let pre_bytes = fs::read(&pre_path).unwrap();
        let pre = image::open(&pre_path).unwrap();
        assert_eq!(pre.to_rgba8(), preserved.to_rgba8());
        if name == "knight-composited" {
            assert_eq!(*pre.to_rgba8().get_pixel(30, 6), Rgba([209, 226, 235, 64]));
            assert_eq!(*pre.to_rgba8().get_pixel(29, 7), Rgba([209, 226, 235, 95]));
            let cleaned = pre.to_rgba8();
            for (x, y, pixel) in decoded.to_rgba8().enumerate_pixels() {
                if ![(30, 6), (29, 7)].contains(&(x, y)) && pixel.0[..3] != [30, 210, 80] {
                    assert_eq!(*cleaned.get_pixel(x, y), *pixel, "{x},{y}");
                }
            }
        } else {
            evidence_png(&fixtures, &pre_path);
        }
        let cutoffs: &[(Option<u8>, &str)] = if profile == AlphaProfile::SingleObject {
            &[
                (Some(32), "low"),
                (Some(128), "high"),
                (Some(32), "restored"),
            ]
        } else {
            &[(None, "gradual")]
        };
        let mut low = None;
        for &(threshold, label) in cutoffs {
            // Always re-decode the same immutable pre-threshold PNG.
            let pre = image::open(&pre_path).unwrap();
            let thresholded =
                editing::apply_alpha_threshold(&pre, threshold, profile, &token).unwrap();
            let path = root.path().join(format!("{name}-{label}.png"));
            thresholded.save(&path).unwrap();
            let intermediate = assets::import_png(&projects, scope, &path).unwrap();
            let grid = editing::apply_pixel_grid(
                &projects,
                ApplyPixelGridInput {
                    sampling: None,
                    guide_revision_id: None,
                    colors: None,
                    trim: false,
                    project_id: project.id,
                    result_id: intermediate.result_id,
                    target_size: TargetSize {
                        width: 32,
                        height: 32,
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
            .unwrap();
            let target_path = folder.join(&grid.candidate.image_path);
            let target = image::open(&target_path).unwrap().into_rgba8();
            assert_eq!(target.dimensions(), (32, 32));
            // The pixel-grid target has binary alpha even when the input has gradients.
            for (x, y, pixel) in thresholded.to_rgba8().enumerate_pixels() {
                assert_eq!(
                    *target.get_pixel(x, y),
                    if pixel[3] < 128 {
                        Rgba([0; 4])
                    } else {
                        Rgba([pixel[0], pixel[1], pixel[2], 255])
                    }
                );
            }
            if label == "low" {
                low = Some(target.clone());
            } else if label == "restored" {
                assert_eq!(Some(&target), low.as_ref());
            }
            if name == "knight-native" {
                assert_eq!(
                    *target.get_pixel(30, 6),
                    if label == "high" {
                        Rgba([0; 4])
                    } else {
                        Rgba([209, 226, 235, 255])
                    }
                );
                assert_eq!(*target.get_pixel(15, 15), Rgba([146, 175, 192, 255]));
                assert_eq!(target.get_pixel(4, 4)[3], 0);
            }
            if name == "knight-opaque" {
                assert_eq!(*target.get_pixel(30, 6), Rgba([209, 226, 235, 255]));
                assert!(!target.pixels().any(|p| p.0 == [30, 210, 80, 255]));
            }
            if name == "knight-composited" {
                assert_eq!(
                    *target.get_pixel(30, 6),
                    if label == "high" {
                        Rgba([0; 4])
                    } else {
                        Rgba([209, 226, 235, 255])
                    }
                );
            }
            let scaled = editing::apply_integer_scale(
                &projects,
                ApplyIntegerScaleInput {
                    project_id: project.id,
                    result_id: grid.candidate.result_id,
                    factor: 2,
                },
            )
            .unwrap();
            let delivery = root.path().join(format!("{name}-{label}-64.png"));
            fs::copy(folder.join(&scaled.candidate.image_path), &delivery).unwrap();
            let inspected = exports::inspect_png(&projects, scope, &delivery).unwrap();
            assert_eq!(
                (inspected.dimensions.width, inspected.dimensions.height),
                (64, 64)
            );
            let decoded = image::load_from_memory(&inspected.png)
                .unwrap()
                .into_rgba8();
            for (x, y, pixel) in decoded.enumerate_pixels() {
                assert_eq!(pixel, target.get_pixel(x / 2, y / 2));
            }
            // Save actual product 32/64 PNGs, not a separately rendered simulation.
            let preview = root.path().join(format!("{name}-{label}-32.png"));
            fs::copy(&target_path, &preview).unwrap();
            if name != "knight-composited" {
                evidence_png(&fixtures, &preview);
                evidence_png(&fixtures, &delivery);
            }
            preserved_files.push((target_path.clone(), fs::read(&target_path).unwrap()));
        }
        assert_eq!(fs::read(&pre_path).unwrap(), pre_bytes);
        preserved_files.push((pre_path, pre_bytes));
        preserved_files.push((source_path, bytes.clone()));
        assert_eq!(fs::read(external).unwrap(), bytes);
    }
    assert!(jobs.list(&projects).unwrap().is_empty());
    projects.close();
    projects.open(&folder).unwrap();
    assert!(jobs.list(&projects).unwrap().is_empty());
    for (path, original) in preserved_files {
        assert_eq!(fs::read(path).unwrap(), original);
    }
}

#[cfg(unix)]
fn evidence_png(fixtures: &std::path::Path, path: &std::path::Path) {
    use std::fs;
    if let Some(output) = std::env::var_os("GAC_BACKGROUND_CALIBRATION_OUTPUT") {
        let target = std::path::Path::new(&output).join(path.file_name().unwrap());
        fs::copy(path, target).unwrap();
    } else {
        let expected = fixtures.join("calibration").join(path.file_name().unwrap());
        assert_eq!(
            image::open(path).unwrap().into_rgba8(),
            image::open(expected).unwrap().into_rgba8(),
            "{}",
            path.display()
        );
    }
}

#[test]
fn archived_app_server_alpha_is_inspected_without_a_new_provider_request() {
    // Historical provenance is recorded in real-grid/README.md (phase 12).
    // These are NOT fresh matching-background-removal requests for phase 14.
    let token = CancellationToken::new();
    for (name, bytes) in [
        (
            "clean-guided",
            include_bytes!("fixtures/real-grid/clean-guided.png").as_slice(),
        ),
        (
            "uncertain-draft",
            include_bytes!("fixtures/real-grid/uncertain-draft.png").as_slice(),
        ),
        (
            "character-a",
            include_bytes!("fixtures/real-grid/character-a.png").as_slice(),
        ),
    ] {
        let image = image::load_from_memory(bytes).unwrap();
        let inspection = inspect_background(&image);
        assert!(inspection.has_transparency);
        let preserved = prepare_background(
            &image,
            BackgroundMethod::NativeAlpha,
            AlphaProfile::PreserveGradients,
            &token,
        )
        .unwrap();
        assert_eq!(preserved.to_rgba8(), image.to_rgba8());
        let single = prepare_background(
            &image,
            BackgroundMethod::Auto,
            AlphaProfile::SingleObject,
            &token,
        )
        .unwrap();
        assert_eq!(single.to_rgba8(), image.to_rgba8(), "{name}");
    }
}

#[test]
#[cfg(unix)]
fn local_background_candidate_survives_reopen_and_preserves_source() {
    use gameartcraft_core::{
        assets::{self, ImportedSourceInput, ProjectAssetsInput},
        editing::{self, ApplyBackgroundInput, ApplyPixelGridInput, GridFit, PixelGrid},
        generation::TargetSize,
        jobs::Jobs,
        projects::Projects,
    };
    use std::{fs, path::Path};
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Local background").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("tests/fixtures/background-transparency/knight-opaque.png");
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    assert!(jobs.list(&projects).unwrap().is_empty());
    let source = assets::import_png(&projects, scope, &path).unwrap();
    let input = ImportedSourceInput {
        project_id: project.id,
        result_id: source.result_id,
    };
    assert!(
        !editing::inspect_candidate_background(&projects, input)
            .unwrap()
            .alpha
            .has_transparency
    );
    let result = editing::apply_background(
        &projects,
        ApplyBackgroundInput {
            project_id: project.id,
            result_id: source.result_id,
            method: BackgroundMethod::ChromaKey {
                color: [30, 210, 80],
                tolerance: 0,
                remove_pieces: false,
                remove_enclosed: false,
            },
            profile: AlphaProfile::SingleObject,
        },
    )
    .unwrap();
    assert_eq!(result.candidate.source_id, source.source_id);
    assert_ne!(result.candidate.result_id, source.result_id);
    let decoded = image::open(folder.join(&result.candidate.image_path))
        .unwrap()
        .into_rgba8();
    assert_eq!(decoded.get_pixel(0, 0)[3], 0);
    assert_eq!(*decoded.get_pixel(15, 15), Rgba([146, 175, 192, 255]));
    assert_eq!(*decoded.get_pixel(30, 6), Rgba([209, 226, 235, 255]));
    assert!(
        decoded
            .pixels()
            .all(|p| p[3] == 0 || p.0[..3] != [30, 210, 80])
    );
    let original = image::open(&path).unwrap().into_rgba8();
    for (before, after) in original.pixels().zip(decoded.pixels()) {
        if before.0[..3] == [30, 210, 80] {
            assert_eq!(after[3], 0);
        } else {
            assert_eq!(before, after);
        }
    }
    assert_eq!(
        fs::read(folder.join(&source.image_path)).unwrap(),
        fs::read(path).unwrap()
    );
    let preserved = fs::read(folder.join(&result.settings.preserved_path)).unwrap();
    assert_eq!(
        image::load_from_memory(&preserved).unwrap().into_rgba8(),
        decoded
    );
    let grid = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
            colors: None,
            trim: false,
            project_id: project.id,
            result_id: result.candidate.result_id,
            target_size: TargetSize {
                width: 32,
                height: 32,
            },
            manual_grid: Some(PixelGrid {
                pitch_x: 1.,
                pitch_y: 1.,
                phase_x: 0.,
                phase_y: 0.,
            }),
            fit: GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
        },
    )
    .unwrap();
    let gridded = image::open(folder.join(grid.candidate.image_path))
        .unwrap()
        .into_rgba8();
    for (actual, expected) in gridded.pixels().zip(decoded.pixels()) {
        assert_eq!(actual[3], expected[3]);
        if expected[3] != 0 {
            assert_eq!(actual, expected);
        }
    }
    assert!(jobs.list(&projects).unwrap().is_empty());
    projects.close();
    projects.open(&folder).unwrap();
    assert_eq!(
        editing::list_background_results(&projects, scope).unwrap(),
        vec![result.clone()]
    );
    assert_eq!(
        fs::read(folder.join(&result.settings.preserved_path)).unwrap(),
        preserved
    );
    assert!(jobs.list(&projects).unwrap().is_empty());
    projects.close();
    // A damaged preserved artifact leaves only that result out of the Project.
    fs::write(folder.join(&result.settings.preserved_path), b"invalid").unwrap();
    let reopened = projects.open(&folder).unwrap();
    assert!(reopened.damaged_records.iter().any(|record| {
        record.result_id == Some(result.candidate.result_id)
            && record.reason == gameartcraft_core::projects::DamageReason::BrokenLineage
    }));
    assert!(
        editing::list_background_results(&projects, scope)
            .unwrap()
            .is_empty()
    );
    assert_eq!(
        fs::read(folder.join(&result.settings.preserved_path)).unwrap(),
        b"invalid"
    );
}

#[test]
fn background_shared_contract_matches_rust() {
    use gameartcraft_core::editing::{
        AlphaInspection, AlphaThresholdInput, ApplyBackgroundInput, BackgroundCandidateError,
        BackgroundImagePreviewMetadata, BackgroundResult,
    };
    use serde_json::{Value, json};
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/background.json"
    ))
    .unwrap();
    let input: ApplyBackgroundInput = serde_json::from_value(fixture["input"].clone()).unwrap();
    assert_eq!(serde_json::to_value(input).unwrap(), fixture["input"]);
    for method in ["methodWithPieceRemoval", "methodWithEnclosedRemoval"] {
        let mut removal_input = fixture["input"].clone();
        removal_input["method"] = fixture[method].clone();
        let parsed: ApplyBackgroundInput = serde_json::from_value(removal_input.clone()).unwrap();
        assert_eq!(serde_json::to_value(parsed).unwrap(), removal_input);
    }
    let mut removal_result = fixture["result"].clone();
    removal_result["settings"]["method"] = fixture["methodWithPieceRemoval"].clone();
    let parsed: BackgroundResult = serde_json::from_value(removal_result.clone()).unwrap();
    assert_eq!(serde_json::to_value(parsed).unwrap(), removal_result);

    let metadata: BackgroundImagePreviewMetadata =
        serde_json::from_value(fixture["cutoutMetadata"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(metadata).unwrap(),
        fixture["cutoutMetadata"]
    );
    let mask_bytes: Vec<u8> = serde_json::from_value(fixture["pieceMaskBytes"].clone()).unwrap();
    let mask = image::load_from_memory(&mask_bytes).unwrap().into_rgba8();
    assert_eq!(mask.dimensions(), (metadata.width, metadata.height));
    assert_eq!(metadata.separate_pieces_count, Some(1));
    assert_eq!(
        mask.pixels().map(|pixel| pixel[3]).collect::<Vec<_>>(),
        [0, 0, 0, 0, 0, 255]
    );

    let result: BackgroundResult = serde_json::from_value(fixture["result"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(Ok::<_, BackgroundCandidateError>(result)).unwrap(),
        json!({"Ok": fixture["result"]})
    );
    let threshold_input: AlphaThresholdInput =
        serde_json::from_value(fixture["thresholdInput"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(threshold_input).unwrap(),
        fixture["thresholdInput"]
    );
    let metadata: BackgroundImagePreviewMetadata =
        serde_json::from_value(fixture["thresholdMetadata"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(metadata).unwrap(),
        fixture["thresholdMetadata"]
    );
    let threshold: BackgroundResult =
        serde_json::from_value(fixture["thresholdResult"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(threshold).unwrap(),
        fixture["thresholdResult"]
    );
    let mut invalid_threshold = fixture["thresholdInput"].clone();
    invalid_threshold["threshold"] = json!(256);
    assert!(serde_json::from_value::<AlphaThresholdInput>(invalid_threshold.clone()).is_err());
    invalid_threshold["threshold"] = json!(128);
    invalid_threshold["preservedPath"] = json!("other.png");
    assert!(serde_json::from_value::<AlphaThresholdInput>(invalid_threshold).is_err());
    let inspection: AlphaInspection =
        serde_json::from_value(fixture["inspection"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(inspection).unwrap(),
        fixture["inspection"]
    );
    let revision = gameartcraft_core::editing::BackgroundInspection {
        alpha: inspection,
        background_prepared: true,
        threshold: Some(32),
        has_preserved_partial_alpha: false,
        sample_color: None,
        suggested_tolerance: None,
        edge_distance: None,
        leftover: None,
        exceeds_processing_limit: false,
    };
    assert_eq!(
        serde_json::to_value(revision).unwrap(),
        fixture["revisionInspection"]
    );
    let over_limit = gameartcraft_core::editing::BackgroundInspection {
        alpha: AlphaInspection {
            has_transparency: false,
            has_partial_alpha: false,
            has_visible_pixels: true,
        },
        background_prepared: false,
        threshold: None,
        has_preserved_partial_alpha: false,
        sample_color: Some([30, 210, 80]),
        suggested_tolerance: None,
        edge_distance: None,
        leftover: None,
        exceeds_processing_limit: true,
    };
    assert_eq!(
        serde_json::to_value(&over_limit).unwrap(),
        fixture["overLimitInspection"]
    );
    let soft_edge = gameartcraft_core::editing::BackgroundInspection {
        suggested_tolerance: Some(16),
        exceeds_processing_limit: false,
        ..over_limit
    };
    assert_eq!(
        serde_json::to_value(&soft_edge).unwrap(),
        fixture["softEdgeInspection"]
    );
    let leftover = gameartcraft_core::editing::BackgroundInspection {
        background_prepared: true,
        sample_color: None,
        suggested_tolerance: None,
        edge_distance: None,
        leftover: Some(gameartcraft_core::editing::BackgroundLeftover {
            color: [30, 210, 80],
            areas: 2,
            rim: true,
            marks: vec![[0, 2]],
        }),
        ..soft_edge
    };
    assert_eq!(
        serde_json::to_value(leftover).unwrap(),
        fixture["leftoverInspection"]
    );
    for code in fixture["errors"].as_array().unwrap() {
        let error: BackgroundCandidateError = serde_json::from_value(code.clone()).unwrap();
        assert_eq!(
            serde_json::to_value(Err::<BackgroundResult, _>(error)).unwrap(),
            json!({"Err":code})
        );
    }
    let mut invalid = fixture["input"].clone();
    invalid["method"]["chromaKey"]["color"][2] = json!(256);
    assert!(serde_json::from_value::<ApplyBackgroundInput>(invalid).is_err());
}

#[test]
#[cfg(unix)]
fn native_background_preserves_gradients_and_separate_pieces() {
    use gameartcraft_core::{
        assets::{self, ProjectAssetsInput},
        editing::{self, ApplyBackgroundInput, BackgroundCandidateError},
        projects::Projects,
    };
    use std::{fs, path::Path};
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Native alpha").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let fixtures =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/background-transparency");
    let knight = assets::import_png(&projects, scope, &fixtures.join("knight-native.png")).unwrap();
    let potion = assets::import_png(&projects, scope, &fixtures.join("potion-native.png")).unwrap();
    let separated =
        assets::import_png(&projects, scope, &fixtures.join("knight-separated.png")).unwrap();
    let apply = |result_id, profile| {
        editing::apply_background(
            &projects,
            ApplyBackgroundInput {
                project_id: project.id,
                result_id,
                method: BackgroundMethod::Auto,
                profile,
            },
        )
    };
    let cleaned = apply(knight.result_id, AlphaProfile::SingleObject).unwrap();
    let preserved = fs::read(folder.join(&cleaned.settings.preserved_path)).unwrap();
    let native = image::open(fixtures.join("knight-native.png"))
        .unwrap()
        .into_rgba8();
    assert_eq!(
        image::load_from_memory(&preserved).unwrap().into_rgba8(),
        native
    );
    let output = image::open(folder.join(&cleaned.candidate.image_path))
        .unwrap()
        .into_rgba8();
    assert_eq!(*output.get_pixel(30, 6), Rgba([209, 226, 235, 64]));
    assert_eq!(output, native);
    let gradual = apply(potion.result_id, AlphaProfile::PreserveGradients).unwrap();
    assert!(gradual.alpha.has_partial_alpha);
    assert_eq!(
        image::open(folder.join(&gradual.candidate.image_path))
            .unwrap()
            .into_rgba8(),
        image::open(fixtures.join("potion-native.png"))
            .unwrap()
            .into_rgba8()
    );
    let unsupported = editing::AlphaThresholdInput {
        project_id: project.id,
        result_id: gradual.candidate.result_id,
        threshold: 128,
    };
    assert_eq!(
        editing::apply_candidate_alpha_threshold(&projects, unsupported),
        Err(BackgroundCandidateError::UnsupportedProfile)
    );
    assert!(matches!(
        editing::preview_alpha_threshold(&projects, unsupported),
        Err(BackgroundCandidateError::UnsupportedProfile)
    ));
    let pieces = apply(separated.result_id, AlphaProfile::SingleObject).unwrap();
    assert_eq!(
        image::open(folder.join(&pieces.candidate.image_path))
            .unwrap()
            .into_rgba8(),
        image::open(fixtures.join("knight-separated.png"))
            .unwrap()
            .into_rgba8()
    );
    assert_eq!(
        apply(gradual.candidate.result_id, AlphaProfile::SingleObject),
        Err(BackgroundCandidateError::UnsupportedProfile)
    );
    assert_eq!(
        editing::list_background_results(&projects, scope)
            .unwrap()
            .len(),
        3
    );
    // A crashed unpublished staging folder is invisible to project recovery.
    let staging = folder.join(".gameartcraft-interrupted.tmp");
    fs::create_dir(&staging).unwrap();
    fs::write(staging.join("result.png"), b"incomplete").unwrap();
    projects.close();
    projects.open(&folder).unwrap();
    assert_eq!(
        editing::list_background_results(&projects, scope)
            .unwrap()
            .len(),
        3
    );
}

#[test]
#[cfg(unix)]
fn prepared_background_approval_and_grid_reopen_keep_original_source() {
    use gameartcraft_core::{
        assets::{self, ApprovalInput, PreparedApproval, ProjectAssetsInput},
        editing::{
            self, ApplyBackgroundInput, ApplyPixelGridInput, GridFit, PixelGrid, PixelGridError,
        },
        generation::TargetSize,
        projects::Projects,
    };
    use std::{fs, path::Path};
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Background review").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("tests/fixtures/background-transparency/knight-opaque.png");
    let source = assets::import_png(&projects, scope, &path).unwrap();
    let background = editing::apply_background(
        &projects,
        ApplyBackgroundInput {
            project_id: project.id,
            result_id: source.result_id,
            method: BackgroundMethod::Auto,
            profile: AlphaProfile::SingleObject,
        },
    )
    .unwrap();
    let request = ApplyPixelGridInput {
        sampling: None,
        guide_revision_id: None,
        colors: None,
        trim: false,
        project_id: project.id,
        result_id: background.candidate.result_id,
        target_size: TargetSize {
            width: 32,
            height: 32,
        },
        manual_grid: Some(PixelGrid {
            pitch_x: 1.,
            pitch_y: 1.,
            phase_x: 0.,
            phase_y: 0.,
        }),
        fit: GridFit::Pad,
        palette_id: None,
        alpha_threshold: None,
    };
    assert_eq!(
        editing::apply_pixel_grid(
            &projects,
            ApplyPixelGridInput {
                alpha_threshold: Some(128),
                ..request
            }
        ),
        Err(PixelGridError::BackgroundThresholdUnsupported)
    );
    let preview = editing::preview_pixel_grid(&projects, request).unwrap();
    assert_eq!(preview.metadata.source.image_path, source.image_path);
    assert_eq!(preview.metadata.source.sha256, source.sha256);
    assert_eq!(preview.metadata.source.has_alpha, source.has_alpha);
    assert_eq!(
        preview.metadata.preparation_input.as_ref(),
        Some(&background.candidate)
    );
    assert_eq!(
        preview.input_png,
        fs::read(folder.join(&background.candidate.image_path)).unwrap()
    );

    let accepted = assets::approve(
        &projects,
        ApprovalInput {
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
            project_id: project.id,
            result_id: background.candidate.result_id,
            expected_sha256: background.candidate.sha256.clone(),
            prepared: Some(PreparedApproval {
                request,
                metadata: preview.metadata.clone(),
            }),
            correction_parent: None,
        },
    )
    .unwrap();
    assert_eq!(accepted.revision.source_id, source.source_id);
    assert_eq!(accepted.revision.sha256, preview.metadata.target_sha256);
    projects.close();
    projects.open(&folder).unwrap();
    let replay = editing::preview_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            result_id: accepted.revision.result_id,
            ..request
        },
    )
    .unwrap();
    assert_eq!(replay.target_png, preview.target_png);
    assert_eq!(
        fs::read(folder.join(source.image_path)).unwrap(),
        fs::read(path).unwrap()
    );
}

#[test]
#[cfg(unix)]
fn alpha_cutoff_recomputes_from_preserved_png_and_approves_correction() {
    use gameartcraft_core::{
        assets::{self, ApprovalInput, ImportedSourceInput, ProjectAssetsInput},
        editing::{
            self, AlphaThresholdInput, ApplyBackgroundInput, ApplyIntegerScaleInput,
            ApplyPixelGridInput, BackgroundCandidateError, GridFit, PixelGrid,
        },
        generation::TargetSize,
        jobs::Jobs,
        projects::Projects,
    };
    use std::{fs, path::Path};
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Threshold").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let fixture = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("tests/fixtures/background-transparency/knight-native.png");
    let source = assets::import_png(&projects, scope, &fixture).unwrap();
    let background = editing::apply_background(
        &projects,
        ApplyBackgroundInput {
            project_id: project.id,
            result_id: source.result_id,
            method: BackgroundMethod::Auto,
            profile: AlphaProfile::SingleObject,
        },
    )
    .unwrap();
    let request = AlphaThresholdInput {
        project_id: project.id,
        result_id: background.candidate.result_id,
        threshold: 128,
    };
    let preview = editing::preview_alpha_threshold(&projects, request).unwrap();
    let high = editing::apply_candidate_alpha_threshold(&projects, request).unwrap();
    let high_png = fs::read(folder.join(&high.candidate.image_path)).unwrap();
    assert_eq!(
        image::load_from_memory(&preview.png).unwrap().into_rgba8(),
        image::load_from_memory(&high_png).unwrap().into_rgba8()
    );
    assert_eq!(
        image::load_from_memory(&high_png)
            .unwrap()
            .into_rgba8()
            .get_pixel(30, 6)[3],
        0
    );
    assert_eq!((preview.metadata.width, preview.metadata.height), (32, 32));
    // Re-previewing the degraded Candidate uses the same source, without
    // publishing a result before Apply.
    let low_preview = editing::preview_alpha_threshold(
        &projects,
        AlphaThresholdInput {
            result_id: high.candidate.result_id,
            threshold: 32,
            ..request
        },
    )
    .unwrap();
    let restored = image::load_from_memory(&low_preview.png)
        .unwrap()
        .into_rgba8();
    assert_eq!(*restored.get_pixel(30, 6), Rgba([209, 226, 235, 255]));
    assert_eq!(
        editing::list_background_results(&projects, scope)
            .unwrap()
            .len(),
        2
    );
    let first = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: high.candidate.result_id,
            expected_sha256: high.candidate.sha256.clone(),
            prepared: None,
            correction_parent: None,
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap();
    let original_revision = fs::read(folder.join(&first.revision.image_path)).unwrap();
    projects.close();
    projects.open(&folder).unwrap();
    // Removing the background again must not replace the preserved PNG
    // with the clipped Revision's pixels.
    assert_eq!(
        editing::apply_background(
            &projects,
            ApplyBackgroundInput {
                project_id: project.id,
                result_id: first.revision.result_id,
                method: BackgroundMethod::Auto,
                profile: AlphaProfile::SingleObject,
            },
        ),
        Err(BackgroundCandidateError::BackgroundAlreadyPrepared)
    );
    assert_eq!(
        editing::list_background_results(&projects, scope)
            .unwrap()
            .len(),
        2
    );
    let low = editing::apply_candidate_alpha_threshold(
        &projects,
        AlphaThresholdInput {
            result_id: first.revision.result_id,
            threshold: 32,
            ..request
        },
    )
    .unwrap();
    let low_rgba = image::open(folder.join(&low.candidate.image_path))
        .unwrap()
        .into_rgba8();
    assert_eq!(*low_rgba.get_pixel(30, 6), Rgba([209, 226, 235, 255]));
    assert_eq!(low_rgba.get_pixel(4, 4)[3], 0);
    assert_eq!(
        fs::read(folder.join(&low.settings.preserved_path)).unwrap(),
        fs::read(folder.join(&background.settings.preserved_path)).unwrap()
    );
    // The saved restoration stays eligible for normal target-grid and
    // integer-scale preparation; the 64x64 delivery pixels are original RGB.
    let grid_request = ApplyPixelGridInput {
        sampling: None,
        guide_revision_id: None,
        colors: None,
        trim: false,
        project_id: project.id,
        result_id: low.candidate.result_id,
        target_size: TargetSize {
            width: 32,
            height: 32,
        },
        manual_grid: Some(PixelGrid {
            pitch_x: 1.,
            pitch_y: 1.,
            phase_x: 0.,
            phase_y: 0.,
        }),
        fit: GridFit::Pad,
        palette_id: None,
        alpha_threshold: None,
    };
    let grid = editing::apply_pixel_grid(&projects, grid_request).unwrap();
    let scaled = editing::apply_integer_scale(
        &projects,
        ApplyIntegerScaleInput {
            project_id: project.id,
            result_id: grid.candidate.result_id,
            factor: 2,
        },
    )
    .unwrap();
    let enlarged = image::open(folder.join(&scaled.candidate.image_path))
        .unwrap()
        .into_rgba8();
    assert_eq!(enlarged.dimensions(), (64, 64));
    for x in 60..62 {
        for y in 12..14 {
            assert_eq!(*enlarged.get_pixel(x, y), Rgba([209, 226, 235, 255]));
        }
    }
    let second = assets::approve(
        &projects,
        ApprovalInput {
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
            project_id: project.id,
            result_id: low.candidate.result_id,
            expected_sha256: low.candidate.sha256.clone(),
            prepared: None,
            correction_parent: Some(gameartcraft_core::generation::RevisionReference {
                asset_id: first.asset_id,
                revision_id: first.revision_id,
                sha256: first.revision.sha256.clone(),
                source_id: first.revision.source_id,
            }),
        },
    )
    .unwrap();
    assert_eq!(first.asset_id, second.asset_id);
    assert_ne!(first.revision_id, second.revision_id);
    let reopened_inspection = editing::inspect_candidate_background(
        &projects,
        ImportedSourceInput {
            project_id: project.id,
            result_id: second.revision.result_id,
        },
    )
    .unwrap();
    assert!(reopened_inspection.background_prepared);
    assert_eq!(reopened_inspection.threshold, Some(32));
    projects.close();
    projects.open(&folder).unwrap();
    assert_eq!(
        fs::read(folder.join(&first.revision.image_path)).unwrap(),
        original_revision
    );
    assert_eq!(
        fs::read(folder.join(&source.image_path)).unwrap(),
        fs::read(fixture).unwrap()
    );
    assert!(
        Jobs::new(&root.path().join("jobs.sqlite3"))
            .unwrap()
            .list(&projects)
            .unwrap()
            .is_empty()
    );
    // Approving a scaled grid derived from a threshold correction must also
    // retain the active Revision parent (including when recovered from disk).
    let restored = editing::apply_candidate_alpha_threshold(
        &projects,
        AlphaThresholdInput {
            result_id: second.revision.result_id,
            threshold: 80,
            ..request
        },
    )
    .unwrap();
    let corrected = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            result_id: restored.candidate.result_id,
            ..grid_request
        },
    )
    .unwrap();
    let scaled = editing::apply_integer_scale(
        &projects,
        ApplyIntegerScaleInput {
            project_id: project.id,
            result_id: corrected.candidate.result_id,
            factor: 2,
        },
    )
    .unwrap();
    let third = assets::approve(
        &projects,
        ApprovalInput {
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
            project_id: project.id,
            result_id: scaled.candidate.result_id,
            expected_sha256: scaled.candidate.sha256,
            prepared: None,
            correction_parent: Some(gameartcraft_core::generation::RevisionReference {
                asset_id: second.asset_id,
                revision_id: second.revision_id,
                sha256: second.revision.sha256.clone(),
                source_id: second.revision.source_id,
            }),
        },
    )
    .unwrap();
    assert_eq!(third.asset_id, second.asset_id);
    projects.close();
    projects.open(&folder).unwrap();
    assert_eq!(
        projects
            .reference_preview(project.id, third.revision_id)
            .unwrap(),
        fs::read(folder.join(&third.revision.image_path)).unwrap()
    );
    // Closing the Project cancels an already acquired operation lease
    // instead of publishing into the closed Project.
    let pending = editing::prepare_alpha_threshold(
        &projects,
        AlphaThresholdInput {
            result_id: low.candidate.result_id,
            threshold: 64,
            ..request
        },
    )
    .unwrap();
    let result_count = editing::list_background_results(&projects, scope)
        .unwrap()
        .len();
    projects.close();
    assert_eq!(
        pending.run(gameartcraft_core::ActionId::new()),
        Err(BackgroundCandidateError::ProjectRequired)
    );
    projects.open(&folder).unwrap();
    assert_eq!(
        editing::list_background_results(&projects, scope)
            .unwrap()
            .len(),
        result_count
    );
    // Recovery leaves out a result whose preserved threshold artifact is damaged.
    projects.close();
    fs::write(folder.join(&low.settings.preserved_path), b"broken").unwrap();
    let reopened = projects.open(&folder).unwrap();
    assert!(
        reopened
            .damaged_records
            .iter()
            .any(|record| record.result_id == Some(low.candidate.result_id))
    );
    assert!(
        !editing::list_background_results(&projects, scope)
            .unwrap()
            .contains(&low)
    );
}

#[test]
#[cfg(unix)]
fn threshold_after_grid_and_palette_approval_keeps_the_reviewed_pixels() {
    use gameartcraft_core::{
        assets::{self, ApprovalInput, PreparedApproval, ProjectAssetsInput},
        editing::{
            self, AlphaThresholdInput, ApplyBackgroundInput, ApplyPixelGridInput, GridFit,
            PixelGrid,
        },
        generation::TargetSize,
        projects::Projects,
        styles::{self, SavePaletteInput},
    };
    use std::{fs, path::Path};
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Gridded threshold").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("tests/fixtures/background-transparency/knight-native.png"),
    )
    .unwrap();
    let palette = styles::save_palette(
        &projects,
        SavePaletteInput {
            editing_id: None,
            project_id: project.id,
            name: "Knight".into(),
            colors: vec!["#112233".into()],
        },
    )
    .unwrap();
    let background = editing::apply_background(
        &projects,
        ApplyBackgroundInput {
            project_id: project.id,
            result_id: source.result_id,
            profile: AlphaProfile::SingleObject,
            method: BackgroundMethod::Auto,
        },
    )
    .unwrap();
    let high_request = AlphaThresholdInput {
        project_id: project.id,
        result_id: background.candidate.result_id,
        threshold: 128,
    };
    let high = editing::apply_candidate_alpha_threshold(&projects, high_request).unwrap();
    let grid_request = ApplyPixelGridInput {
        sampling: None,
        guide_revision_id: None,
        colors: None,
        trim: false,
        project_id: project.id,
        result_id: high.candidate.result_id,
        target_size: TargetSize {
            width: 64,
            height: 64,
        },
        manual_grid: Some(PixelGrid {
            pitch_x: 1.,
            pitch_y: 1.,
            phase_x: 0.,
            phase_y: 0.,
        }),
        fit: GridFit::Pad,
        palette_id: Some(palette.id),
        alpha_threshold: None,
    };
    let preview = editing::preview_pixel_grid(&projects, grid_request).unwrap();
    let prior = assets::approve(
        &projects,
        ApprovalInput {
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
            project_id: project.id,
            result_id: high.candidate.result_id,
            expected_sha256: high.candidate.sha256,
            prepared: Some(PreparedApproval {
                request: grid_request,
                metadata: preview.metadata,
            }),
            correction_parent: None,
        },
    )
    .unwrap();
    let request = AlphaThresholdInput {
        result_id: prior.revision.result_id,
        threshold: 32,
        ..high_request
    };
    let target_preview = editing::preview_alpha_threshold(&projects, request).unwrap();
    assert_eq!(
        (
            target_preview.metadata.width,
            target_preview.metadata.height
        ),
        (64, 64)
    );
    // Grid left only clear and solid pixels, so the reviewed picture stays and
    // no second copy of it is saved.
    assert_eq!(target_preview.metadata.changed_pixels, Some(0));
    assert_eq!(
        target_preview.png,
        fs::read(folder.join(&prior.revision.image_path)).unwrap()
    );
    assert_eq!(
        editing::apply_candidate_alpha_threshold(&projects, request).unwrap_err(),
        editing::BackgroundCandidateError::NoChanges
    );
}

#[test]
#[cfg(unix)]
fn larger_import_threshold_keeps_source_size_and_accepts_explicit_grid_preparation() {
    use gameartcraft_core::{
        assets::{self, ApprovalInput, PreparedApproval, ProjectAssetsInput},
        editing::{self, AlphaThresholdInput, ApplyBackgroundInput, ApplyPixelGridInput, GridFit},
        generation::TargetSize,
        projects::Projects,
    };
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Larger import").unwrap();
    let path = root.path().join("large.png");
    let mut image = image::RgbaImage::new(48, 48);
    for y in 12..36 {
        for x in 12..36 {
            image.put_pixel(x, y, Rgba([209, 226, 235, 255]));
        }
    }
    image.put_pixel(12, 11, Rgba([209, 226, 235, 20]));
    image.save(&path).unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let imported = assets::import_png(&projects, scope, &path).unwrap();
    let background = editing::apply_background(
        &projects,
        ApplyBackgroundInput {
            project_id: project.id,
            result_id: imported.result_id,
            method: BackgroundMethod::Auto,
            profile: AlphaProfile::SingleObject,
        },
    )
    .unwrap();
    let input = AlphaThresholdInput {
        project_id: project.id,
        result_id: background.candidate.result_id,
        threshold: 32,
    };
    let preview = editing::preview_alpha_threshold(&projects, input).unwrap();
    assert_eq!((preview.metadata.width, preview.metadata.height), (48, 48));
    let saved = editing::apply_candidate_alpha_threshold(&projects, input).unwrap();
    assert_eq!(
        preview.png,
        std::fs::read(folder.join(&saved.candidate.image_path)).unwrap()
    );
    assert!(!saved.requires_grid_preparation);
    assert!(
        !editing::list_background_results(&projects, scope)
            .unwrap()
            .iter()
            .find(|result| result.candidate == saved.candidate)
            .unwrap()
            .requires_grid_preparation
    );
    let source_size_approval = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: saved.candidate.result_id,
            expected_sha256: saved.candidate.sha256.clone(),
            correction_parent: None,
            name: Some("Source size".into()),
            tags: vec![],
            operation_id: None,
            prepared: None,
        },
    )
    .unwrap();
    assert_eq!(
        (
            source_size_approval.revision.width,
            source_size_approval.revision.height
        ),
        (48, 48)
    );
    let saved = editing::apply_candidate_alpha_threshold(&projects, input).unwrap();
    let grid = ApplyPixelGridInput {
        sampling: None,
        guide_revision_id: None,
        colors: None,
        trim: false,
        project_id: project.id,
        result_id: saved.candidate.result_id,
        target_size: TargetSize {
            width: 32,
            height: 32,
        },
        manual_grid: None,
        fit: GridFit::Pad,
        palette_id: None,
        alpha_threshold: None,
    };
    let reviewed = editing::preview_pixel_grid(&projects, grid).unwrap();
    assert_eq!(reviewed.input_png, preview.png);
    let approved = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: saved.candidate.result_id,
            expected_sha256: saved.candidate.sha256.clone(),
            correction_parent: None,
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
            prepared: Some(PreparedApproval {
                request: grid,
                metadata: reviewed.metadata,
            }),
        },
    )
    .unwrap();
    assert_eq!(
        (approved.revision.width, approved.revision.height),
        (32, 32)
    );
    assert_eq!(
        std::fs::read(folder.join(approved.revision.image_path)).unwrap(),
        reviewed.target_png
    );
}

#[test]
#[cfg(unix)]
fn large_approved_revision_keeps_its_size_and_newest_results_list_first() {
    use gameartcraft_core::{
        assets::{self, ApprovalInput, ProjectAssetsInput},
        editing::{self, AlphaThresholdInput, ApplyBackgroundInput},
        projects::Projects,
    };
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Large revision").unwrap();
    let path = root.path().join("large.png");
    let mut image = image::RgbaImage::new(160, 160);
    for y in 40..120 {
        for x in 40..120 {
            image.put_pixel(x, y, Rgba([209, 226, 235, 255]));
        }
    }
    image.put_pixel(40, 39, Rgba([209, 226, 235, 20]));
    image.save(&path).unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    // Publish order must not depend on the random record paths.
    let mut imported = Vec::new();
    for _ in 0..4 {
        imported.push(assets::import_png(&projects, scope, &path).unwrap());
        std::thread::sleep(std::time::Duration::from_millis(20));
    }
    imported.reverse();
    assert_eq!(assets::list_imports(&projects, scope).unwrap(), imported);

    let background = editing::apply_background(
        &projects,
        ApplyBackgroundInput {
            project_id: project.id,
            result_id: imported[0].result_id,
            method: BackgroundMethod::Auto,
            profile: AlphaProfile::SingleObject,
        },
    )
    .unwrap();
    let approved = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: background.candidate.result_id,
            expected_sha256: background.candidate.sha256.clone(),
            correction_parent: None,
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
            prepared: None,
        },
    )
    .unwrap();
    let mut published = vec![background.candidate.result_id];
    for threshold in [32, 64, 96] {
        std::thread::sleep(std::time::Duration::from_millis(20));
        let input = AlphaThresholdInput {
            project_id: project.id,
            result_id: approved.revision.result_id,
            threshold,
        };
        let preview = editing::preview_alpha_threshold(&projects, input).unwrap();
        assert_eq!(
            (preview.metadata.width, preview.metadata.height),
            (160, 160)
        );
        let saved = editing::apply_candidate_alpha_threshold(&projects, input).unwrap();
        assert!(!saved.requires_grid_preparation);
        published.push(saved.candidate.result_id);
    }
    published.reverse();
    assert_eq!(
        editing::list_background_results(&projects, scope)
            .unwrap()
            .iter()
            .map(|result| result.candidate.result_id)
            .collect::<Vec<_>>(),
        published
    );
}

proptest::proptest! {
    #![proptest_config(proptest::test_runner::Config {
        cases: 64,
        failure_persistence: Some(Box::new(proptest::test_runner::FileFailurePersistence::WithSource("proptest-regressions"))),
        ..proptest::test_runner::Config::default()
    })]
    // Every pixel is positive, so each image is one object with a visible core.
    #[test]
    fn any_cutoff_recomputes_from_the_preserved_pixels(
        (width, mut pixels) in (1_u32..9, 1_u32..9).prop_flat_map(|(w, h)| {
            (
                Just(w),
                proptest::collection::vec((any::<[u8; 3]>(), 1_u8..=255), (w * h) as usize),
            )
        }),
        raised: u8,
        lowered: u8,
    ) {
        use gameartcraft_core::editing::apply_alpha_threshold;
        pixels[0].1 = 255;
        let height = pixels.len() as u32 / width;
        let source = RgbaImage::from_fn(width, height, |x, y| {
            let ([r, g, b], a) = pixels[(y * width + x) as usize];
            Rgba([r, g, b, a])
        });
        let preserved = DynamicImage::ImageRgba8(source.clone());
        let token = CancellationToken::new();
        let cut = |threshold| {
            apply_alpha_threshold(&preserved, Some(threshold), AlphaProfile::SingleObject, &token)
                .unwrap()
                .into_rgba8()
        };
        let first = cut(lowered);
        cut(raised);
        let again = cut(lowered);
        prop_assert_eq!(&first, &again);
        prop_assert_eq!(preserved.to_rgba8(), source.clone());
        for (before, after) in source.pixels().zip(again.pixels()) {
            prop_assert_eq!(&before.0[..3], &after.0[..3]);
            prop_assert_eq!(after[3], if before[3] >= lowered { 255 } else { 0 });
        }
    }
}

/// A Project created before background processing may already have an
/// approved Revision. Its later background/threshold corrections must remain
/// readable when the Project is opened by the new desktop session.
#[test]
#[cfg(unix)]
fn reopen_approved_revision_with_background_and_repeated_threshold_corrections() {
    use gameartcraft_core::{
        assets::{self, ApprovalInput, ProjectAssetsInput},
        editing::{self, AlphaThresholdInput, ApplyBackgroundInput},
        generation::RevisionReference,
        projects::Projects,
    };
    use std::fs;

    let folder = tempfile::tempdir().unwrap();
    let mut projects = Projects::default();
    let project = projects
        .create(folder.path(), "Background correction")
        .unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("tests/fixtures/background-transparency/knight-native.png"),
    )
    .unwrap();
    let first = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: source.result_id,
            expected_sha256: source.sha256.clone(),
            prepared: None,
            correction_parent: None,
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap();
    let background = editing::apply_background(
        &projects,
        ApplyBackgroundInput {
            project_id: project.id,
            result_id: first.revision.result_id,
            method: BackgroundMethod::Auto,
            profile: AlphaProfile::SingleObject,
        },
    )
    .unwrap();
    let mut parent = first.clone();
    let mut input_id = background.candidate.result_id;
    for cutoff in [128, 32] {
        let threshold = editing::apply_candidate_alpha_threshold(
            &projects,
            AlphaThresholdInput {
                project_id: project.id,
                result_id: input_id,
                threshold: cutoff,
            },
        )
        .unwrap();
        let next = assets::approve(
            &projects,
            ApprovalInput {
                name: Some("Test Asset".into()),
                tags: vec![],
                operation_id: None,
                project_id: project.id,
                result_id: threshold.candidate.result_id,
                expected_sha256: threshold.candidate.sha256.clone(),
                prepared: None,
                correction_parent: Some(RevisionReference {
                    asset_id: parent.asset_id,
                    revision_id: parent.revision_id,
                    source_id: parent.revision.source_id,
                    sha256: parent.revision.sha256.clone(),
                }),
            },
        )
        .unwrap();
        let previous_png = fs::read(folder.path().join(&parent.revision.image_path)).unwrap();
        projects.close();
        let reopened = projects.open(folder.path()).unwrap();
        assert_eq!(reopened.id, project.id);
        assert_eq!(next.asset_id, first.asset_id);
        assert_eq!(
            projects
                .reference_preview(project.id, parent.revision_id)
                .unwrap(),
            previous_png
        );
        assert!(
            reopened
                .generation_records
                .iter()
                .any(|record| record.result_id == next.revision.result_id)
        );
        input_id = next.revision.result_id;
        parent = next;
    }
}

/// Issue #135: a 64×64 sprite on flat green with three stray pixels.
#[cfg(unix)]
fn stray_sprite() -> image::RgbaImage {
    image::RgbaImage::from_fn(64, 64, |x, y| {
        if (20..44).contains(&x) && (16..52).contains(&y) {
            Rgba([80, 90, 100, 255])
        } else if [(5, 6), (57, 9), (8, 58)].contains(&(x, y)) {
            Rgba([200, 40, 60, 255])
        } else {
            Rgba([10, 200, 40, 255])
        }
    })
}

#[test]
#[cfg(unix)]
fn erasing_stray_pixels_keeps_the_background_removable() {
    use gameartcraft_core::{
        assets::{self, ProjectAssetsInput},
        editing::{
            self, ApplyBackgroundInput, BackgroundCandidateError, CleanupInput, CleanupPoint,
            SaveCleanupInput,
        },
        projects::Projects,
    };
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    std::fs::create_dir(&folder).unwrap();
    let external = root.path().join("sprite.png");
    stray_sprite().save(&external).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Stray pixels").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let source = assets::import_png(&projects, scope, &external).unwrap();
    let cut = |result_id| {
        editing::apply_background(
            &projects,
            ApplyBackgroundInput {
                project_id: project.id,
                result_id,
                method: serde_json::from_value(
                    serde_json::json!({"chromaKey": {"color": [10, 200, 40], "tolerance": 0}}),
                )
                .unwrap(),
                profile: AlphaProfile::SingleObject,
            },
        )
    };
    assert_eq!(
        cut(source.result_id).unwrap_err(),
        BackgroundCandidateError::AmbiguousBackground
    );
    let input = CleanupInput {
        project_id: project.id,
        result_id: source.result_id,
        strokes: [(5, 6), (57, 9), (8, 58)]
            .map(|(x, y)| vec![vec![CleanupPoint { x, y }]].into())
            .into(),
    };
    let preview = editing::preview_cleanup(&projects, input.clone()).unwrap();
    let erased = editing::apply_cleanup(
        &projects,
        SaveCleanupInput {
            input,
            expected_sha256: preview.metadata.sha256,
        },
    )
    .unwrap();
    let inspection = editing::inspect_candidate_background(
        &projects,
        assets::ImportedSourceInput {
            project_id: project.id,
            result_id: erased.result_id,
        },
    )
    .unwrap();
    assert!(inspection.alpha.has_transparency);
    assert_eq!(inspection.sample_color, Some([10, 200, 40]));
    let saved = cut(erased.result_id).unwrap();
    let pixels = image::open(folder.join(&saved.candidate.image_path))
        .unwrap()
        .into_rgba8();
    for (x, y, pixel) in pixels.enumerate_pixels() {
        if (20..44).contains(&x) && (16..52).contains(&y) {
            assert_eq!(*pixel, Rgba([80, 90, 100, 255]), "{x},{y}");
        } else {
            assert_eq!(pixel[3], 0, "{x},{y}");
        }
    }
}

#[cfg(unix)]
fn with_background_source(
    sprite: impl Into<DynamicImage>,
    run: impl FnOnce(
        &gameartcraft_core::projects::Projects,
        &std::path::Path,
        gameartcraft_core::editing::ApplyBackgroundInput,
    ),
) {
    use gameartcraft_core::{assets, editing::ApplyBackgroundInput, projects::Projects};

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    std::fs::create_dir(&folder).unwrap();
    let external = root.path().join("sprite.png");
    sprite.into().save(&external).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Background separation").unwrap();
    let scope = assets::ProjectAssetsInput {
        project_id: project.id,
    };
    let source = assets::import_png(&projects, scope, &external).unwrap();
    run(
        &projects,
        &folder,
        ApplyBackgroundInput {
            project_id: project.id,
            result_id: source.result_id,
            method: BackgroundMethod::ChromaKey {
                color: [10, 200, 40],
                tolerance: 0,
                remove_pieces: false,
                remove_enclosed: false,
            },
            profile: AlphaProfile::SingleObject,
        },
    );
}

#[cfg(unix)]
#[test]
fn cutout_previews_separate_pieces_and_saves_only_with_consent() {
    use gameartcraft_core::{assets::ProjectAssetsInput, editing};

    let sprite = stray_sprite();
    with_background_source(sprite.clone(), |projects, folder, mut input| {
        let assets = folder.join("assets");
        let scope = ProjectAssetsInput {
            project_id: input.project_id,
        };
        let preview = editing::prepare_background_operation(projects, input)
            .unwrap()
            .preview()
            .unwrap();
        assert_eq!(preview.metadata.separate_pieces_count, Some(3));
        let mask = image::load_from_memory(&preview.separate_pieces_png.unwrap())
            .unwrap()
            .into_rgba8();
        let keyed = image::load_from_memory(&preview.png).unwrap().into_rgba8();
        assert_eq!(mask.dimensions(), sprite.dimensions());
        assert_eq!(keyed.dimensions(), sprite.dimensions());
        for (x, y, pixel) in sprite.enumerate_pixels() {
            let piece = [(5, 6), (57, 9), (8, 58)].contains(&(x, y));
            let body = (20..44).contains(&x) && (16..52).contains(&y);
            assert_eq!(mask[(x, y)][3], if piece { 255 } else { 0 });
            if piece || body {
                assert_eq!(keyed[(x, y)], *pixel);
            } else {
                assert_eq!(keyed[(x, y)][3], 0);
            }
        }
        assert_eq!(assets.read_dir().unwrap().count(), 1);
        assert_eq!(
            editing::apply_background(projects, input).unwrap_err(),
            editing::BackgroundCandidateError::AmbiguousBackground
        );
        assert_eq!(assets.read_dir().unwrap().count(), 1);

        input.method = BackgroundMethod::ChromaKey {
            color: [10, 200, 40],
            tolerance: 0,
            remove_pieces: true,
            remove_enclosed: false,
        };
        let preview = editing::prepare_background_operation(projects, input)
            .unwrap()
            .preview()
            .unwrap();
        assert!(preview.metadata.separate_pieces_count.is_none());
        assert!(preview.separate_pieces_png.is_none());
        assert_eq!(assets.read_dir().unwrap().count(), 1);
        let saved = editing::apply_background(projects, input).unwrap();
        let bytes = std::fs::read(folder.join(&saved.candidate.image_path)).unwrap();
        assert_eq!(bytes, preview.png);
        let result = image::load_from_memory(&bytes).unwrap().into_rgba8();
        for (x, y, pixel) in result.enumerate_pixels() {
            if (20..44).contains(&x) && (16..52).contains(&y) {
                assert_eq!(*pixel, sprite[(x, y)]);
            } else {
                assert_eq!(pixel[3], 0);
            }
        }
        assert_eq!(saved.settings.method, input.method);
        let records = editing::list_background_results(projects, scope).unwrap();
        assert_eq!(records, vec![saved]);
    });
}

#[cfg(unix)]
fn erase_background_pixels(
    projects: &gameartcraft_core::projects::Projects,
    input: gameartcraft_core::editing::ApplyBackgroundInput,
    points: Vec<gameartcraft_core::editing::CleanupPoint>,
) -> uuid::Uuid {
    use gameartcraft_core::editing::{self, CleanupInput, SaveCleanupInput};
    let cleanup = CleanupInput {
        project_id: input.project_id,
        result_id: input.result_id,
        strokes: points
            .into_iter()
            .map(|point| vec![vec![point]].into())
            .collect(),
    };
    let preview = editing::preview_cleanup(projects, cleanup.clone()).unwrap();
    editing::apply_cleanup(
        projects,
        SaveCleanupInput {
            input: cleanup,
            expected_sha256: preview.metadata.sha256,
        },
    )
    .unwrap()
    .result_id
}

#[cfg(unix)]
#[test]
fn cutout_floods_through_erased_border_pixels() {
    use gameartcraft_core::{
        assets::ImportedSourceInput,
        editing::{self, CleanupPoint},
    };

    for all_border in [false, true] {
        let sprite = image::RgbaImage::from_fn(8, 8, |x, y| {
            if (3..5).contains(&x) && (3..5).contains(&y) {
                Rgba([80, 90, 100, 255])
            } else {
                Rgba([10, 200, 40, 255])
            }
        });
        with_background_source(sprite.clone(), |projects, folder, mut input| {
            let points = if all_border {
                sprite
                    .enumerate_pixels()
                    .filter_map(|(x, y, _)| {
                        (x == 0 || y == 0 || x == 7 || y == 7).then_some(CleanupPoint { x, y })
                    })
                    .collect()
            } else {
                vec![CleanupPoint { x: 0, y: 0 }]
            };
            input.result_id = erase_background_pixels(projects, input, points);
            let inspection = editing::inspect_candidate_background(
                projects,
                ImportedSourceInput {
                    project_id: input.project_id,
                    result_id: input.result_id,
                },
            )
            .unwrap();
            assert!(inspection.alpha.has_transparency);
            assert_eq!(inspection.sample_color, Some([10, 200, 40]));
            let saved = editing::apply_background(projects, input).unwrap();
            let pixels = image::open(folder.join(saved.candidate.image_path))
                .unwrap()
                .into_rgba8();
            for (x, y, pixel) in pixels.enumerate_pixels() {
                if (3..5).contains(&x) && (3..5).contains(&y) {
                    assert_eq!(*pixel, sprite[(x, y)]);
                } else {
                    assert_eq!(pixel[3], 0, "{x},{y}");
                }
            }
        });
    }
}

#[cfg(unix)]
#[test]
fn cutout_refuses_native_alpha_even_after_local_erasure() {
    use gameartcraft_core::{
        assets::ImportedSourceInput,
        editing::{self, CleanupPoint},
    };

    let mut sprite = stray_sprite();
    sprite[(5, 6)][3] = 0;
    with_background_source(sprite, |projects, _, mut input| {
        input.result_id =
            erase_background_pixels(projects, input, vec![CleanupPoint { x: 57, y: 9 }]);
        let inspection = editing::inspect_candidate_background(
            projects,
            ImportedSourceInput {
                project_id: input.project_id,
                result_id: input.result_id,
            },
        )
        .unwrap();
        assert!(inspection.alpha.has_transparency);
        assert_eq!(inspection.sample_color, None);
        assert_eq!(
            editing::apply_background(projects, input).unwrap_err(),
            editing::BackgroundCandidateError::AmbiguousBackground,
        );
    });
}

#[test]
fn chroma_key_without_piece_removal_keeps_its_wire_format() {
    let legacy = r#"{"chromaKey":{"color":[30,210,80],"tolerance":0}}"#;
    let method: BackgroundMethod = serde_json::from_str(legacy).unwrap();
    assert_eq!(serde_json::to_string(&method).unwrap(), legacy);
}

/// Recorded before native alpha skipped the RGBA16 working image and the
/// component analysis limit grew.
#[test]
fn background_pixels_match_the_recorded_version_2_outputs() {
    use gameartcraft_core::editing::apply_alpha_threshold;
    use image::ImageBuffer;
    use sha2::{Digest, Sha256};

    let token = CancellationToken::new();
    let soft = DynamicImage::ImageRgba16(ImageBuffer::from_fn(41, 29, |x, y| {
        let mix = (x * 7919 + y * 104_729 + x * y * 31).wrapping_mul(2_654_435_761);
        let alpha = match mix % 5 {
            0 => 0,
            1 => u16::MAX,
            _ => (mix >> 9) as u16,
        };
        Rgba([mix as u16, (mix >> 5) as u16, (mix >> 13) as u16, alpha])
    }));
    let keyed = DynamicImage::ImageRgba16(ImageBuffer::from_fn(41, 29, |x, y| {
        let inside = (9..32).contains(&x) && (7..23).contains(&y);
        let edge = inside && (x == 9 || y == 7);
        Rgba(match (inside, edge) {
            (false, _) => [257, 65_535, 514, 65_535],
            (_, true) => [30_000, 34_000, 20_000, 65_535],
            _ => [60_000, 2_570, 40_000, 65_535],
        })
    }));
    let key = BackgroundMethod::ChromaKey {
        color: [1, 255, 2],
        tolerance: 0,
        remove_pieces: false,
        remove_enclosed: false,
    };
    let mut native = Sha256::new();
    let mut separated = Sha256::new();
    let record = |digest: &mut Sha256, image: DynamicImage| {
        digest.update(format!("{:?}", image.color()));
        digest.update(image.as_bytes());
    };
    for image in [
        soft.to_rgba8().into(),
        soft.to_luma_alpha8().into(),
        soft.to_luma_alpha16().into(),
        soft.to_rgb8().into(),
        soft.to_luma16().into(),
        soft,
    ] as [DynamicImage; 6]
    {
        if image.color().has_alpha() {
            for method in [BackgroundMethod::Auto, BackgroundMethod::NativeAlpha] {
                record(
                    &mut native,
                    prepare_background(&image, method, AlphaProfile::PreserveGradients, &token)
                        .unwrap(),
                );
            }
        }
        record(
            &mut native,
            apply_alpha_threshold(&image, None, AlphaProfile::PreserveGradients, &token).unwrap(),
        );
    }
    for image in [keyed.to_rgba8().into(), keyed.to_rgb8().into(), keyed] as [DynamicImage; 3] {
        let cutout = prepare_background(&image, key, AlphaProfile::SingleObject, &token).unwrap();
        for threshold in [None, Some(96)] {
            record(
                &mut separated,
                apply_alpha_threshold(&cutout, threshold, AlphaProfile::SingleObject, &token)
                    .unwrap(),
            );
        }
        record(&mut separated, cutout);
    }
    let hex = |digest: Sha256| {
        digest
            .finalize()
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect::<String>()
    };
    assert_eq!(
        hex(native),
        "337484c795a5046dc980ccedbf5a6ad0a223e2ed44b6129ac53f71151bd62edf"
    );
    assert_eq!(
        hex(separated),
        "9b0b8f7597ce6de1c1441f229dfafe693e3e137490fc5a1e638e20824183f33a"
    );
}

#[cfg(unix)]
#[test]
fn a_4096x2304_source_keeps_its_native_alpha() {
    let pixels = RgbaImage::from_fn(4096, 2304, |x, y| {
        Rgba([x as u8, y as u8, (x / 16) as u8, (y / 9) as u8])
    });
    with_background_source(pixels.clone(), |projects, folder, mut input| {
        input.method = BackgroundMethod::NativeAlpha;
        input.profile = AlphaProfile::PreserveGradients;
        let result = gameartcraft_core::editing::apply_background(projects, input).unwrap();
        let saved = image::open(folder.join(result.candidate.image_path))
            .unwrap()
            .into_rgba8();
        assert!(saved == pixels, "a pixel changed");
    });
}

#[cfg(unix)]
#[test]
fn inspection_flags_an_image_above_the_separation_limit() {
    use gameartcraft_core::{
        assets::ImportedSourceInput,
        editing::{
            BackgroundCandidateError, inspect_candidate_background, prepare_background_operation,
        },
    };
    use image::{GrayImage, Luma};

    for (width, exceeds) in [(4096, false), (4097, true)] {
        let image = GrayImage::from_fn(width, 4096, |x, y| {
            Luma([if (8..64).contains(&x) && (8..64).contains(&y) {
                200
            } else {
                20
            }])
        });
        with_background_source(image, |projects, _, mut input| {
            input.method = BackgroundMethod::Auto;
            let inspection = inspect_candidate_background(
                projects,
                ImportedSourceInput {
                    project_id: input.project_id,
                    result_id: input.result_id,
                },
            )
            .unwrap();
            assert_eq!(inspection.sample_color, Some([20; 3]));
            assert_eq!(inspection.exceeds_processing_limit, exceeds);
            let preview = prepare_background_operation(projects, input)
                .unwrap()
                .preview();
            if exceeds {
                assert_eq!(
                    preview.err(),
                    Some(BackgroundCandidateError::ProcessingLimit)
                );
            } else {
                let output = image::load_from_memory(&preview.unwrap().png)
                    .unwrap()
                    .into_rgba8();
                assert_eq!(output.get_pixel(4095, 4095)[3], 0);
                assert_eq!(output.get_pixel(32, 32).0, [200, 200, 200, 255]);
            }
        });
    }
}

/// A dark body on white, large enough to have a soft edge, whose outermost
/// pixels and specks are almost white.
#[cfg(unix)]
fn soft_edged_sprite() -> image::RgbaImage {
    image::RgbaImage::from_fn(600, 600, |x, y| {
        let gray = |value| Rgba([value, value, value, 255]);
        let body = |margin: u32| {
            (200 - margin..400 + margin).contains(&x) && (200 - margin..400 + margin).contains(&y)
        };
        match () {
            () if (x, y) == (17, 0) => gray(254),
            () if body(0) => gray(30),
            () if body(1) => gray(246),
            // A speck next to the body, detached at an exact color match.
            () if (404..406).contains(&x) && (300..302).contains(&y) => gray(241),
            () => gray(255),
        }
    })
}

#[cfg(unix)]
fn suggested_tolerance(sprite: image::RgbaImage, color: [u8; 3]) -> Option<u8> {
    let mut suggestion = None;
    with_background_source(sprite, |projects, _, input| {
        let inspection = gameartcraft_core::editing::inspect_candidate_background(
            projects,
            gameartcraft_core::assets::ImportedSourceInput {
                project_id: input.project_id,
                result_id: input.result_id,
            },
        )
        .unwrap();
        assert_eq!(inspection.sample_color, Some(color));
        suggestion = inspection.suggested_tolerance;
    });
    suggestion
}

#[cfg(unix)]
#[test]
fn inspection_suggests_the_smallest_distance_that_separates_a_soft_edge() {
    use gameartcraft_core::editing;

    let sprite = soft_edged_sprite();
    assert_eq!(suggested_tolerance(sprite.clone(), [255; 3]), Some(16));
    with_background_source(sprite, |projects, folder, mut input| {
        let method = |tolerance| BackgroundMethod::ChromaKey {
            color: [255; 3],
            tolerance,
            remove_pieces: false,
            remove_enclosed: false,
        };
        input.method = method(0);
        assert_eq!(
            editing::apply_background(projects, input).unwrap_err(),
            editing::BackgroundCandidateError::AmbiguousBackground
        );
        input.method = method(16);
        let saved = editing::apply_background(projects, input).unwrap();
        let pixels = image::open(folder.join(saved.candidate.image_path))
            .unwrap()
            .into_rgba8();
        for (x, y, pixel) in pixels.enumerate_pixels() {
            let body = (200..400).contains(&x) && (200..400).contains(&y);
            assert_eq!(pixel[3], if body { 255 } else { 0 }, "{x},{y}");
        }
    });
}

/// The noise a JPEG leaves around art: blocks of near-background pixels mixed
/// with exact ones.
#[cfg(unix)]
fn noisy_sprite() -> image::RgbaImage {
    let mut sprite = soft_edged_sprite();
    for (x, y, pixel) in sprite.enumerate_pixels_mut() {
        let around = (180..420).contains(&x) && (180..420).contains(&y);
        let body = (199..401).contains(&x) && (199..401).contains(&y);
        if around && !body {
            // Deterministic scatter up to 36 away from white.
            let noise = (x * 7919 + y * 104_729) % 37;
            let value = 255 - if (x + y * 3) % 5 < 2 { noise } else { 0 } as u8;
            *pixel = Rgba([value, value, value, 255]);
        }
    }
    sprite
}

#[cfg(unix)]
#[test]
fn inspection_suggests_a_distance_that_clears_jpeg_noise() {
    let suggestion = suggested_tolerance(noisy_sprite(), [255; 3]);
    assert_eq!(suggestion, Some(40));
    // A pale belly inside the noise still stops the search.
    let mut pale = noisy_sprite();
    for (x, y, pixel) in pale.enumerate_pixels_mut() {
        if (380..430).contains(&x) && (250..350).contains(&y) {
            *pixel = Rgba([250, 250, 243, 255]);
        }
    }
    let suggestion = suggested_tolerance(pale, [255; 3]);
    assert!(suggestion.is_none_or(|value| value < 12), "{suggestion:?}");
}

#[cfg(unix)]
#[test]
fn inspection_never_suggests_a_distance_that_eats_pale_art() {
    let cream = Rgba([250, 250, 243, 255]);
    // Exact matching already works, however pale the art is.
    let clean = image::RgbaImage::from_fn(600, 600, |x, y| {
        if (200..400).contains(&x) && (200..400).contains(&y) {
            cream
        } else {
            Rgba([255; 4])
        }
    });
    assert_eq!(suggested_tolerance(clean, [255; 3]), None);
    // A pale detached gem and a pale belly that touches the background.
    for pale in [(420..450, 420..450), (380..430, 250..350)] {
        let mut sprite = soft_edged_sprite();
        for (x, y, pixel) in sprite.enumerate_pixels_mut() {
            if pale.0.contains(&x) && pale.1.contains(&y) {
                *pixel = cream;
            }
        }
        let suggestion = suggested_tolerance(sprite, [255; 3]);
        assert!(suggestion.is_none_or(|value| value < 12), "{suggestion:?}");
    }
    // At native size a single pale pixel is art, not a soft edge.
    let mut spark = stray_sprite();
    spark[(5, 6)] = Rgba([14, 204, 44, 255]);
    assert_eq!(suggested_tolerance(spark, [10, 200, 40]), None);
    assert_eq!(suggested_tolerance(stray_sprite(), [10, 200, 40]), None);
}

#[cfg(unix)]
fn leftover_of(
    projects: &gameartcraft_core::projects::Projects,
    project_id: uuid::Uuid,
    saved: &gameartcraft_core::editing::BackgroundResult,
) -> Option<gameartcraft_core::editing::BackgroundLeftover> {
    gameartcraft_core::editing::inspect_candidate_background(
        projects,
        gameartcraft_core::assets::ImportedSourceInput {
            project_id,
            result_id: saved.candidate.result_id,
        },
    )
    .unwrap()
    .leftover
}

#[cfg(unix)]
#[test]
fn a_cutout_that_misses_noise_reports_the_rim_it_left() {
    use gameartcraft_core::editing;

    let mut sprite = noisy_sprite();
    sprite[(17, 0)] = Rgba([255; 4]);
    with_background_source(sprite, |projects, _, mut input| {
        for (tolerance, rim) in [(0, true), (40, false)] {
            input.method = BackgroundMethod::ChromaKey {
                color: [255; 3],
                tolerance,
                remove_pieces: true,
                remove_enclosed: false,
            };
            let saved = editing::apply_background(projects, input).unwrap();
            let leftover = leftover_of(projects, input.project_id, &saved);
            assert_eq!(leftover.is_some_and(|left| left.rim), rim);
        }
    });
}

#[cfg(unix)]
#[test]
fn enclosed_background_is_counted_and_cleared_only_on_request() {
    use gameartcraft_core::{assets::ProjectAssetsInput, editing};

    let green = Rgba([10, 200, 40, 255]);
    let hole = |x, y| (28..36).contains(&x) && (20..28).contains(&y);
    let eye = |x, y| (x, y) == (30, 40);
    let sprite = image::RgbaImage::from_fn(64, 64, |x, y| {
        let body = (20..44).contains(&x) && (16..52).contains(&y);
        if body && !hole(x, y) && !eye(x, y) {
            Rgba([80, 90, 100, 255])
        } else {
            green
        }
    });
    with_background_source(sprite.clone(), |projects, folder, mut input| {
        let mut saved_versions = Vec::new();
        for (remove, version) in [(false, "3"), (true, "4")] {
            input.method = BackgroundMethod::ChromaKey {
                color: [10, 200, 40],
                tolerance: 0,
                remove_pieces: false,
                remove_enclosed: remove,
            };
            let preview = editing::prepare_background_operation(projects, input)
                .unwrap()
                .preview()
                .unwrap();
            assert_eq!(preview.metadata.enclosed_areas_count, Some(2));
            let marked: Vec<_> = preview
                .enclosed_marks
                .iter()
                .flat_map(|&[start, length]| start..start + length)
                .collect();
            let expected: Vec<_> = (0..64 * 64)
                .filter(|index| {
                    !remove && (hole(index % 64, index / 64) || eye(index % 64, index / 64))
                })
                .collect();
            assert_eq!(marked, expected);
            let saved = editing::apply_background(projects, input).unwrap();
            let bytes = std::fs::read(folder.join(&saved.candidate.image_path)).unwrap();
            assert_eq!(bytes, preview.png);
            let pixels = image::load_from_memory(&bytes).unwrap().into_rgba8();
            for (x, y, pixel) in pixels.enumerate_pixels() {
                let body = (20..44).contains(&x) && (16..52).contains(&y);
                let kept = body && !(remove && (hole(x, y) || eye(x, y)));
                if kept {
                    assert_eq!(*pixel, sprite[(x, y)], "{x},{y}");
                } else {
                    assert_eq!(pixel[3], 0, "{x},{y}");
                }
            }
            let record: serde_json::Value = serde_json::from_slice(
                &std::fs::read(folder.join(&saved.candidate.record_path)).unwrap(),
            )
            .unwrap();
            assert_eq!(record["local"]["algorithmVersion"], version);
            // The one-pixel eye may be a highlight; the hole is background.
            let areas =
                leftover_of(projects, input.project_id, &saved).map(|left| (left.areas, left.rim));
            assert_eq!(areas, (!remove).then_some((1, false)));
            saved_versions.push(saved);
        }
        let listed = editing::list_background_results(
            projects,
            ProjectAssetsInput {
                project_id: input.project_id,
            },
        )
        .unwrap();
        for saved in saved_versions {
            assert!(listed.contains(&saved));
        }
    });
}

#[cfg(unix)]
#[test]
fn a_pale_highlight_on_the_silhouette_is_not_leftover_background() {
    use gameartcraft_core::editing;

    // Six pale pixels on the top edge of a dark square, open to the outside.
    let sprite = image::RgbaImage::from_fn(64, 64, |x, y| {
        if y == 20 && (28..34).contains(&x) {
            Rgba([245, 245, 245, 255])
        } else if (20..44).contains(&x) && (20..44).contains(&y) {
            Rgba([30, 30, 30, 255])
        } else {
            Rgba([255; 4])
        }
    });
    with_background_source(sprite, |projects, _, mut input| {
        input.method = BackgroundMethod::ChromaKey {
            color: [255; 3],
            tolerance: 0,
            remove_pieces: false,
            remove_enclosed: false,
        };
        let saved = editing::apply_background(projects, input).unwrap();
        assert_eq!(leftover_of(projects, input.project_id, &saved), None);
    });
}

#[cfg(unix)]
#[test]
fn a_sprite_keeps_the_warning_until_its_last_background_pixel_is_gone() {
    use gameartcraft_core::editing;

    // A cutout at distance 0 leaves a soft green outline; Grid keeps parts of it.
    let sprite = image::RgbaImage::from_fn(600, 600, |x, y| {
        let far = ((f64::from(x) - 299.5).powi(2) + (f64::from(y) - 299.5).powi(2)).sqrt();
        if far < 200.0 {
            Rgba([90, 30, 60, 255])
        } else if far < 206.0 {
            Rgba([46, 200, 90, 255])
        } else {
            Rgba([40, 200, 80, 255])
        }
    });
    with_background_source(sprite, |projects, folder, mut input| {
        input.method = BackgroundMethod::ChromaKey {
            color: [40, 200, 80],
            tolerance: 0,
            remove_pieces: false,
            remove_enclosed: false,
        };
        let cutout = editing::apply_background(projects, input).unwrap();
        assert!(
            leftover_of(projects, input.project_id, &cutout)
                .unwrap()
                .rim
        );
        let settings = editing::ApplyPixelGridInput {
            project_id: input.project_id,
            result_id: cutout.candidate.result_id,
            target_size: gameartcraft_core::generation::TargetSize {
                width: 32,
                height: 32,
            },
            manual_grid: None,
            sampling: None,
            alpha_threshold: None,
            fit: editing::GridFit::Pad,
            palette_id: None,
            guide_revision_id: None,
            colors: None,
            trim: false,
        };
        let grid = editing::apply_pixel_grid(projects, settings).unwrap();
        let image = image::open(folder.join(&grid.candidate.image_path))
            .unwrap()
            .into_rgba8();
        let green = image
            .pixels()
            .filter(|pixel| pixel[3] != 0 && pixel[1] > 150)
            .count();
        let left = editing::inspect_candidate_background(
            projects,
            gameartcraft_core::assets::ImportedSourceInput {
                project_id: input.project_id,
                result_id: grid.candidate.result_id,
            },
        )
        .unwrap()
        .leftover;
        let marked: u32 = left
            .iter()
            .flat_map(|left| &left.marks)
            .map(|[_, length]| length)
            .sum();
        assert!(green > 0);
        assert_eq!(marked as usize, green);
    });
}

#[cfg(unix)]
#[test]
fn a_cutout_and_its_check_agree_on_enclosed_background() {
    use gameartcraft_core::editing;

    // A pale patch inside the art, close to the background but not in it. The
    // cutout of a native sprite saw the same pixels as its check.
    for unit in [1, 5] {
        let sprite = image::RgbaImage::from_fn(60 * unit, 60 * unit, |x, y| {
            let within = |from, to| {
                (from * unit..to * unit).contains(&x) && (from * unit..to * unit).contains(&y)
            };
            if within(24, 32) {
                Rgba([248, 248, 248, 255])
            } else if within(12, 48) {
                Rgba([90, 60, 50, 255])
            } else {
                Rgba([255; 4])
            }
        });
        with_background_source(sprite, |projects, _, mut input| {
            for (tolerance, areas) in [(0, 0), (12, 1)] {
                input.method = BackgroundMethod::ChromaKey {
                    color: [255; 3],
                    tolerance,
                    remove_pieces: false,
                    remove_enclosed: false,
                };
                let saved = editing::apply_background(projects, input).unwrap();
                let left = leftover_of(projects, input.project_id, &saved);
                assert_eq!(left.map_or(0, |left| left.areas), areas);
            }
        });
    }
}

#[cfg(unix)]
#[test]
fn leftover_marks_cover_the_outline_and_not_pale_art_inside() {
    use gameartcraft_core::editing;

    // An off-white outline, a dark body and a badge in the outline's color.
    let within = |x: u32, y: u32, inset: u32| {
        (8 + inset..24 - inset).contains(&x) && (8 + inset..24 - inset).contains(&y)
    };
    let badge = |x: u32, y: u32| (14..18).contains(&x) && (14..18).contains(&y);
    let sprite = image::RgbaImage::from_fn(32, 32, |x, y| {
        if badge(x, y) || (within(x, y, 0) && !within(x, y, 1)) {
            Rgba([246, 246, 246, 255])
        } else if within(x, y, 1) {
            Rgba([40, 30, 60, 255])
        } else {
            Rgba([255; 4])
        }
    });
    with_background_source(sprite, |projects, _, mut input| {
        input.method = BackgroundMethod::ChromaKey {
            color: [255; 3],
            tolerance: 0,
            remove_pieces: false,
            remove_enclosed: false,
        };
        let saved = editing::apply_background(projects, input).unwrap();
        let leftover = leftover_of(projects, input.project_id, &saved).unwrap();
        assert!(leftover.rim);
        let marked: Vec<_> = leftover
            .marks
            .iter()
            .flat_map(|[first, length]| *first..first + length)
            .collect();
        let outline: Vec<_> = (0..32 * 32)
            .filter(|index| {
                let (x, y) = (index % 32, index / 32);
                within(x, y, 0) && !within(x, y, 1)
            })
            .collect();
        assert_eq!(marked, outline);
    });
}

#[cfg(unix)]
#[test]
fn a_pale_character_has_no_leftover_outline() {
    use gameartcraft_core::editing;

    // Large art and a native-size sprite: a nearly white body with dark eyes.
    for size in [600_u32, 64] {
        let at = |value: u32| value * size / 64;
        let sprite = image::RgbaImage::from_fn(size, size, |x, y| {
            let within = |left, right, top, bottom| {
                (at(left)..at(right)).contains(&x) && (at(top)..at(bottom)).contains(&y)
            };
            if within(24, 28, 24, 28) || within(36, 40, 24, 28) {
                Rgba([30, 30, 50, 255])
            } else if within(16, 48, 12, 56) {
                Rgba([242, 243, 247, 255])
            } else {
                Rgba([255; 4])
            }
        });
        with_background_source(sprite, |projects, _, mut input| {
            input.method = BackgroundMethod::ChromaKey {
                color: [255; 3],
                tolerance: 0,
                remove_pieces: false,
                remove_enclosed: false,
            };
            let saved = editing::apply_background(projects, input).unwrap();
            assert_eq!(leftover_of(projects, input.project_id, &saved), None);
        });
    }
}

#[cfg(unix)]
#[test]
fn a_cutoff_that_changes_no_pixel_saves_nothing() {
    use gameartcraft_core::editing::{
        AlphaThresholdInput, BackgroundCandidateError, apply_candidate_alpha_threshold,
    };

    let mut sprite = image::RgbaImage::new(32, 32);
    for (x, y) in (8..24).flat_map(|x| (8..24).map(move |y| (x, y))) {
        sprite[(x, y)] = Rgba([70, 90, 110, 255]);
    }
    with_background_source(sprite, |projects, folder, input| {
        let count = || std::fs::read_dir(folder.join("assets")).unwrap().count();
        let before = count();
        let threshold = AlphaThresholdInput {
            project_id: input.project_id,
            result_id: input.result_id,
            threshold: 128,
        };
        assert_eq!(
            apply_candidate_alpha_threshold(projects, threshold).unwrap_err(),
            BackgroundCandidateError::NoChanges
        );
        assert_eq!(count(), before);
    });
}

#[test]
fn cutoff_preview_counts_native_depth_changes_against_the_current_result() {
    use gameartcraft_core::{
        assets::{ProjectAssetsInput, import_png},
        editing::{AlphaThresholdInput, apply_candidate_alpha_threshold, preview_alpha_threshold},
        projects::Projects,
    };
    use image::ImageBuffer;
    use std::fs;

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("alpha");
    fs::create_dir(&folder).unwrap();
    let path = root.path().join("near-opaque.png");
    ImageBuffer::<Rgba<u16>, Vec<u16>>::from_fn(2, 1, |x, _| {
        Rgba([42000, 260, 17, if x == 0 { 0 } else { 65534 }])
    })
    .save(&path)
    .unwrap();
    let mut projects = Projects::default();
    let project_id = projects.create(&folder, "Alpha").unwrap().id;
    let source = import_png(&projects, ProjectAssetsInput { project_id }, &path).unwrap();
    let input = AlphaThresholdInput {
        project_id,
        result_id: source.result_id,
        threshold: 128,
    };
    let preview = preview_alpha_threshold(&projects, input).unwrap();
    assert_eq!(preview.metadata.changed_pixels, Some(1));
    let output = image::load_from_memory(&preview.png).unwrap().into_rgba16();
    assert_eq!(*output.get_pixel(1, 0), Rgba([42000, 260, 17, 65535]));

    let saved = apply_candidate_alpha_threshold(&projects, input)
        .unwrap()
        .candidate;
    assert_eq!(
        fs::read(folder.join(&saved.image_path)).unwrap(),
        preview.png
    );
    let preview = preview_alpha_threshold(
        &projects,
        AlphaThresholdInput {
            result_id: saved.result_id,
            threshold: 129,
            ..input
        },
    )
    .unwrap();
    assert_eq!(preview.metadata.changed_pixels, Some(0));
}
