#![cfg(unix)]

use gameartcraft_core::{
    assets::{self, ProjectAssetsInput},
    editing::{self, ApplyPixelGridInput, GridFit},
    generation::TargetSize,
    projects::Projects,
};
use std::fs;

#[test]
fn integer_scale_repeats_every_corrected_rgba_pixel_without_changing_inputs() {
    use gameartcraft_core::assets::ImportedSourceInput;
    use gameartcraft_core::editing::{ApplyIntegerScaleInput, IntegerScaleError};
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    fs::write(&external, include_bytes!("fixtures/pixel-grid-soft.png")).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Scale").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let source = assets::import_png(&projects, scope, &external).unwrap();
    let grid = editing::apply_pixel_grid(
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
    .unwrap()
    .candidate;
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
        Err(IntegerScaleError::ArtifactUnavailable)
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
fn rectangular_grid_enlarges_transparent_and_partial_alpha_pixels_and_rejects_corruption() {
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
            project_id: project.id,
            result_id: source.result_id,
            target_size: TargetSize {
                width: 3,
                height: 2,
            },
            manual_grid: Some(PixelGrid {
                pitch_x: 1,
                pitch_y: 1,
                phase_x: 0,
                phase_y: 0,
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
    for (x, y, pixel) in image.enumerate_pixels() {
        assert_eq!(*pixel, literal[(y / 3 * 3 + x / 3) as usize]);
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
