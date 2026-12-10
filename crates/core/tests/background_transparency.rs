use gameartcraft_core::editing::{
    AlphaProfile, BackgroundMethod, inspect_background, prepare_background,
};
use image::{DynamicImage, Rgba, RgbaImage};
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
        ),
        Err(BackgroundError::AmbiguousBackground)
    );
    assert_eq!(
        apply_alpha_threshold(&input, Some(128), AlphaProfile::SingleObject, &token),
        Err(BackgroundError::AmbiguousBackground)
    );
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
                tolerance: 1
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
        evidence_png(&fixtures, &pre_path);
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
            // The existing pixel-grid path normalizes invisible RGB to zero.
            for (x, y, pixel) in thresholded.to_rgba8().enumerate_pixels() {
                assert_eq!(
                    *target.get_pixel(x, y),
                    if pixel[3] == 0 { Rgba([0; 4]) } else { *pixel }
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
                assert_eq!(*target.get_pixel(30, 6), Rgba([75, 214, 119, 255]));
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
            evidence_png(&fixtures, &preview);
            evidence_png(&fixtures, &delivery);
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
        );
        assert_eq!(
            single.as_ref().err(),
            Some(&gameartcraft_core::editing::BackgroundError::AmbiguousBackground),
            "{name}"
        );
        eprintln!(
            "{name}: {inspection:?}; SingleObject {}",
            if single.is_ok() {
                "accepted"
            } else {
                "manual review"
            }
        );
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
    let result_input = ImportedSourceInput {
        project_id: project.id,
        result_id: result.candidate.result_id,
    };
    let preserved = editing::background_preserved_png(&projects, result_input).unwrap();
    assert_eq!(
        image::load_from_memory(&preserved).unwrap().into_rgba8(),
        decoded
    );
    let grid = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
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
        editing::background_preserved_png(&projects, result_input).unwrap(),
        preserved
    );
    assert!(jobs.list(&projects).unwrap().is_empty());
    projects.close();
    fs::write(folder.join(&result.settings.preserved_path), b"invalid").unwrap();
    assert!(projects.open(&folder).is_err());
}

#[test]
fn background_shared_contract_matches_rust() {
    use gameartcraft_core::editing::{
        AlphaInspection, ApplyBackgroundInput, BackgroundCandidateError, BackgroundResult,
    };
    use serde_json::{Value, json};
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/background.json"
    ))
    .unwrap();
    let input: ApplyBackgroundInput = serde_json::from_value(fixture["input"].clone()).unwrap();
    assert_eq!(serde_json::to_value(input).unwrap(), fixture["input"]);
    let result: BackgroundResult = serde_json::from_value(fixture["result"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(Ok::<_, BackgroundCandidateError>(result)).unwrap(),
        json!({"Ok": fixture["result"]})
    );
    let inspection: AlphaInspection =
        serde_json::from_value(fixture["inspection"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(inspection).unwrap(),
        fixture["inspection"]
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
fn native_result_preserves_gradients_and_ambiguous_cleanup_publishes_nothing() {
    use gameartcraft_core::{
        assets::{self, ImportedSourceInput, ProjectAssetsInput},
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
    let preserved = editing::background_preserved_png(
        &projects,
        ImportedSourceInput {
            project_id: project.id,
            result_id: cleaned.candidate.result_id,
        },
    )
    .unwrap();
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
    assert_eq!(output.get_pixel(4, 4)[3], 0);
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
    assert_eq!(
        apply(separated.result_id, AlphaProfile::SingleObject),
        Err(BackgroundCandidateError::AmbiguousBackground)
    );
    assert_eq!(
        apply(gradual.candidate.result_id, AlphaProfile::SingleObject),
        Err(BackgroundCandidateError::UnsupportedProfile)
    );
    assert_eq!(
        editing::list_background_results(&projects, scope)
            .unwrap()
            .len(),
        2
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
        2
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
    let accepted = assets::approve(
        &projects,
        ApprovalInput {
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
