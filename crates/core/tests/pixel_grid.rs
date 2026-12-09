#![cfg(unix)]

use gameartcraft_core::{
    assets::{self, ProjectAssetsInput},
    editing::{self, ApplyPixelGridInput, GridFit},
    generation::TargetSize,
    projects::Projects,
};
use image::{Rgba, RgbaImage};
use std::fs;

#[test]
fn soft_32_pixel_grid_is_corrected_from_the_immutable_source() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    let colors = [Rgba([230, 40, 30, 255]), Rgba([25, 90, 220, 127])];
    // Versioned fixture with softened outermost cell pixels, but stable cell centers.
    let original = include_bytes!("fixtures/pixel-grid-soft.png");
    fs::write(&external, original).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Grid").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let source = assets::import_png(&projects, scope, &external).unwrap();
    let result = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            project_id: project.id,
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
    .unwrap();
    let decoded = image::open(folder.join(&result.candidate.image_path))
        .unwrap()
        .into_rgba8();
    assert_eq!(decoded.dimensions(), (32, 32));
    for (x, y, pixel) in decoded.enumerate_pixels() {
        assert_eq!(*pixel, colors[((x + y) % 2) as usize]);
    }
    assert_eq!(result.candidate.source_id, source.source_id);
    assert_ne!(result.candidate.result_id, source.result_id);
    assert_eq!(fs::read(folder.join(&source.image_path)).unwrap(), original);
    assert_eq!(fs::read(external).unwrap(), original);
}

#[test]
fn uncertain_source_can_be_reprepared_at_exact_sizes_with_manual_grid_and_fit() {
    use gameartcraft_core::assets::ImportedSourceInput;
    use gameartcraft_core::editing::{PixelGrid, PixelGridError};
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("uncertain.png");
    // No repeated lines, opaque red left half, transparent hidden blue right.
    let image = RgbaImage::from_fn(8, 4, |x, _| {
        if x < 4 {
            Rgba([220, 0, 0, 255])
        } else {
            Rgba([0, 0, 255, 0])
        }
    });
    image.save(&external).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Grid").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let source = assets::import_png(&projects, scope, &external).unwrap();
    let source_bytes = fs::read(folder.join(&source.image_path)).unwrap();
    let identity = ImportedSourceInput {
        project_id: project.id,
        result_id: source.result_id,
    };
    assert_eq!(
        editing::inspect_pixel_grid(&projects, identity)
            .unwrap()
            .detected_grid,
        None
    );
    let input = ApplyPixelGridInput {
        project_id: project.id,
        result_id: source.result_id,
        target_size: TargetSize {
            width: 16,
            height: 16,
        },
        manual_grid: Some(PixelGrid {
            pitch_x: 2,
            pitch_y: 2,
            phase_x: 0,
            phase_y: 0,
        }),
        fit: GridFit::Pad,
        palette_id: None,
        alpha_threshold: None,
    };
    for size in [16, 32, 64, 128] {
        let result = editing::apply_pixel_grid(
            &projects,
            ApplyPixelGridInput {
                target_size: TargetSize {
                    width: size,
                    height: size,
                },
                ..input
            },
        )
        .unwrap();
        assert_eq!(result.settings.detected_grid, None);
        assert_eq!(result.settings.manual_grid, input.manual_grid);
        assert!(!result.settings.silhouette_cropped);
        let decoded = image::open(folder.join(&result.candidate.image_path))
            .unwrap()
            .into_rgba8();
        assert_eq!(decoded.dimensions(), (size, size));
        assert_eq!(decoded.get_pixel(0, 0).0, [0; 4]);
        assert_eq!(decoded.get_pixel(size / 4, size / 2).0, [220, 0, 0, 255]);
        assert_eq!(decoded.get_pixel(size * 3 / 4, size / 2).0, [0; 4]);
    }
    let cropped = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            fit: GridFit::Crop,
            ..input
        },
    )
    .unwrap();
    assert!(cropped.settings.silhouette_cropped);
    let shifted = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            manual_grid: Some(PixelGrid {
                pitch_x: 2,
                pitch_y: 2,
                phase_x: 1,
                phase_y: 1,
            }),
            ..input
        },
    )
    .unwrap();
    assert_ne!(shifted.candidate.sha256, cropped.candidate.sha256);
    assert_eq!(
        editing::apply_pixel_grid(
            &projects,
            ApplyPixelGridInput {
                manual_grid: Some(PixelGrid {
                    pitch_x: 0,
                    pitch_y: 2,
                    phase_x: 0,
                    phase_y: 0
                }),
                ..input
            }
        ),
        Err(PixelGridError::InvalidGrid)
    );
    let first = editing::apply_pixel_grid(&projects, input).unwrap();
    let repeated = editing::apply_pixel_grid(&projects, input).unwrap();
    assert_eq!(first.candidate.sha256, repeated.candidate.sha256);
    assert_eq!(
        fs::read(folder.join(&source.image_path)).unwrap(),
        source_bytes
    );
    projects.close();
    assert_eq!(projects.open(&folder).unwrap().generation_records.len(), 9);
    let results = editing::list_pixel_grid_results(&projects, scope).unwrap();
    assert_eq!(results.len(), 8);
    let preview = editing::prepare_grid_result_preview(
        &projects,
        ImportedSourceInput {
            project_id: project.id,
            result_id: first.candidate.result_id,
        },
    )
    .unwrap()
    .run()
    .unwrap();
    assert_eq!(
        image::load_from_memory(&preview)
            .unwrap()
            .into_rgba8()
            .dimensions(),
        (16, 16)
    );
}

#[test]
fn grid_preparation_optionally_applies_saved_palette_and_alpha_threshold() {
    use gameartcraft_core::styles::{self, SavePaletteInput};
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    RgbaImage::from_fn(4, 4, |x, _| {
        if x < 2 {
            Rgba([230, 10, 5, 200])
        } else {
            Rgba([5, 10, 230, 90])
        }
    })
    .save(&external)
    .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Grid").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let palette = styles::save_palette(
        &projects,
        SavePaletteInput {
            project_id: project.id,
            name: "Red".into(),
            colors: vec!["#FF0000".into(), "#0000FF".into()],
        },
    )
    .unwrap();
    let result = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            project_id: project.id,
            result_id: source.result_id,
            target_size: TargetSize {
                width: 16,
                height: 16,
            },
            manual_grid: None,
            fit: GridFit::Pad,
            palette_id: Some(palette.id),
            alpha_threshold: Some(128),
        },
    )
    .unwrap();
    assert_eq!(result.settings.palette, Some(palette));
    let decoded = image::open(folder.join(&result.candidate.image_path))
        .unwrap()
        .into_rgba8();
    assert_eq!(decoded.get_pixel(2, 8).0, [255, 0, 0, 255]);
    assert_eq!(decoded.get_pixel(12, 8)[3], 0);
}

#[test]
fn roundtrips_shared_pixel_grid_contract() {
    use gameartcraft_core::editing::{GridInspection, PixelGridError, PixelGridResult};
    use serde_json::json;
    let fixture: serde_json::Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/pixel-grid.json"
    ))
    .unwrap();
    let input: ApplyPixelGridInput = serde_json::from_value(fixture["input"].clone()).unwrap();
    assert_eq!(serde_json::to_value(input).unwrap(), fixture["input"]);
    let inspection: GridInspection = serde_json::from_value(fixture["inspection"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(Ok::<_, PixelGridError>(inspection)).unwrap(),
        json!({"Ok": fixture["inspection"]})
    );
    let result: PixelGridResult = serde_json::from_value(fixture["result"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(Ok::<_, PixelGridError>(result.clone())).unwrap(),
        json!({"Ok": fixture["result"]})
    );
    assert_eq!(
        serde_json::to_value(Ok::<_, PixelGridError>(vec![result])).unwrap(),
        json!({"Ok": [fixture["result"]]})
    );
    for code in fixture["errors"].as_array().unwrap() {
        let error: PixelGridError = serde_json::from_value(code.clone()).unwrap();
        assert_eq!(
            serde_json::to_value(Err::<PixelGridResult, _>(error)).unwrap(),
            json!({"Err": code})
        );
    }
}

#[test]
fn crop_warning_considers_the_original_visible_silhouette_not_only_sampled_centers() {
    use gameartcraft_core::editing::PixelGrid;
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    RgbaImage::from_fn(8, 4, |x, y| {
        if (x, y) == (0, 0) {
            Rgba([255, 0, 0, 255])
        } else {
            Rgba([0; 4])
        }
    })
    .save(&external)
    .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Grid").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let result = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            project_id: project.id,
            result_id: source.result_id,
            target_size: TargetSize {
                width: 16,
                height: 16,
            },
            manual_grid: Some(PixelGrid {
                pitch_x: 2,
                pitch_y: 2,
                phase_x: 0,
                phase_y: 0,
            }),
            fit: GridFit::Crop,
            palette_id: None,
            alpha_threshold: None,
        },
    )
    .unwrap();
    assert!(result.settings.silhouette_cropped);
}

#[test]
fn uncertain_area_sampling_weights_visible_colors_and_preserves_sixteen_bit_alpha() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    let image = image::ImageBuffer::<Rgba<u16>, _>::from_raw(
        2,
        1,
        vec![34_567, 123, 45, 33_333, 0, 60_000, 32_000, 0],
    )
    .unwrap();
    image.save(&external).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Grid").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let result = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            project_id: project.id,
            result_id: source.result_id,
            target_size: TargetSize {
                width: 1,
                height: 1,
            },
            manual_grid: None,
            fit: GridFit::Crop,
            palette_id: None,
            alpha_threshold: None,
        },
    )
    .unwrap();
    let image = image::open(folder.join(&result.candidate.image_path)).unwrap();
    assert_eq!(image.color(), image::ColorType::Rgba16);
    assert_eq!(
        image.into_rgba16().get_pixel(0, 0).0,
        [34_567, 123, 45, 16_667]
    );
    let scaled = editing::apply_integer_scale(
        &projects,
        editing::ApplyIntegerScaleInput {
            project_id: project.id,
            result_id: result.candidate.result_id,
            factor: 3,
        },
    )
    .unwrap();
    let decoded = image::open(folder.join(&scaled.candidate.image_path)).unwrap();
    assert_eq!(decoded.color(), image::ColorType::Rgba16);
    let decoded = decoded.into_rgba16();
    assert_eq!(decoded.dimensions(), (3, 3));
    for pixel in decoded.pixels() {
        assert_eq!(pixel.0, [34_567, 123, 45, 16_667]);
    }
}

#[test]
fn grid_can_be_applied_to_a_saved_generation_source_without_using_a_provider() {
    use gameartcraft_core::assets::ImportedSourceInput;
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    let fixture =
        std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/populated-project");
    fs::create_dir_all(folder.join("assets/knight")).unwrap();
    fs::copy(
        fixture.join("gameartcraft.json"),
        folder.join("gameartcraft.json"),
    )
    .unwrap();
    for entry in fs::read_dir(fixture.join("assets/knight")).unwrap() {
        let entry = entry.unwrap();
        fs::copy(
            entry.path(),
            folder.join("assets/knight").join(entry.file_name()),
        )
        .unwrap();
    }
    let mut projects = Projects::default();
    let project = projects.open(&folder).unwrap();
    let source_id = uuid::Uuid::parse_str("33333333-3333-4333-8333-333333333333").unwrap();
    let inspection = editing::inspect_pixel_grid(
        &projects,
        ImportedSourceInput {
            project_id: project.id,
            result_id: source_id,
        },
    )
    .unwrap();
    assert_eq!((inspection.source.width, inspection.source.height), (2, 2));
    let source = fs::read(folder.join(&inspection.source.image_path)).unwrap();
    let record = fs::read(folder.join("assets/knight/source.generation.json")).unwrap();
    let result = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            project_id: project.id,
            result_id: source_id,
            target_size: TargetSize {
                width: 64,
                height: 64,
            },
            manual_grid: None,
            fit: GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
        },
    )
    .unwrap();
    assert_eq!(result.settings.input_result_id, source_id);
    assert_eq!(result.candidate.source_id, inspection.source.source_id);
    assert_eq!(
        image::open(folder.join(&result.candidate.image_path))
            .unwrap()
            .into_rgba8()
            .dimensions(),
        (64, 64)
    );
    assert_eq!(
        fs::read(folder.join(&inspection.source.image_path)).unwrap(),
        source
    );
    assert_eq!(
        fs::read(folder.join("assets/knight/source.generation.json")).unwrap(),
        record
    );
    projects.close();
    assert_eq!(projects.open(&folder).unwrap().generation_records.len(), 3);
}

#[test]
fn archived_real_candidates_are_prepared_locally_at_exact_target_sizes() {
    use gameartcraft_core::assets::ImportedSourceInput;
    let root = tempfile::tempdir().unwrap();
    let project_path = root.path().join("project");
    fs::create_dir(&project_path).unwrap();
    let mut projects = Projects::default();
    let project = projects
        .create(&project_path, "Real grid candidates")
        .unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let samples: [(&str, &[u8], &str, &[u32]); 2] = [
        (
            "clean-guided.png",
            include_bytes!("fixtures/real-grid/clean-guided.png"),
            "7cadfe482313c35d255db5e630c0a686befb973230d1b51d1a01dc17bba9757d",
            &[16, 32, 64, 128],
        ),
        (
            "uncertain-draft.png",
            include_bytes!("fixtures/real-grid/uncertain-draft.png"),
            "a1bb77e55c491b73350888f2b7628d79aba7ba67dfba5d119e88d6b7c8fb2ac7",
            &[32, 64],
        ),
    ];
    for (name, bytes, hash, sizes) in samples {
        let external = root.path().join(name);
        fs::write(&external, bytes).unwrap();
        let source = assets::import_png(&projects, scope, &external).unwrap();
        assert_eq!(source.sha256, hash);
        assert_eq!((source.width, source.height), (1254, 1254));
        let identity = ImportedSourceInput {
            project_id: project.id,
            result_id: source.result_id,
        };
        let inspection = editing::inspect_pixel_grid(&projects, identity).unwrap();
        if name == "uncertain-draft.png" {
            assert!(
                inspection.detected_grid.is_none(),
                "uneven grid requires review"
            );
        }
        for &size in sizes {
            let input = ApplyPixelGridInput {
                project_id: project.id,
                result_id: source.result_id,
                target_size: TargetSize {
                    width: size,
                    height: size,
                },
                manual_grid: None,
                fit: GridFit::Pad,
                palette_id: None,
                alpha_threshold: None,
            };
            let result = editing::apply_pixel_grid(&projects, input).unwrap();
            let decoded = image::open(project_path.join(&result.candidate.image_path))
                .unwrap()
                .into_rgba8();
            assert_eq!(decoded.dimensions(), (size, size));
            assert!(decoded.pixels().any(|pixel| pixel[3] != 0));
            assert_eq!(result.settings.detected_grid, inspection.detected_grid);
            assert_eq!(result.candidate.source_id, source.source_id);
            assert_eq!(
                fs::read(project_path.join(&source.image_path)).unwrap(),
                bytes
            );
            let repeat = editing::apply_pixel_grid(&projects, input).unwrap();
            assert_eq!(result.candidate.sha256, repeat.candidate.sha256);
        }
    }
    projects.close();
    assert_eq!(
        projects
            .open(&project_path)
            .unwrap()
            .generation_records
            .len(),
        14
    );
}
