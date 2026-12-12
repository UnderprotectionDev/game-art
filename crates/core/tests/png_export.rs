#![cfg(unix)]

use gameartcraft_core::{
    assets::{self, ApprovalInput, ProjectAssetsInput},
    editing::{self, ApplyIntegerScaleInput, ApplyPixelGridInput, GridFit},
    exports::{self, ExportDimensions, WritePngInput},
    generation::TargetSize,
    projects::Projects,
    styles::{self, SavePaletteInput},
};
use std::fs;

#[test]
fn exports_approved_32_and_64_pngs_with_the_recorded_palette_and_exact_rgba() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let source_path = root.path().join("source.png");
    let source = include_bytes!("fixtures/pixel-grid-soft.png");
    fs::write(&source_path, source).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Export").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let candidate = assets::import_png(&projects, scope, &source_path).unwrap();
    let palette = styles::save_palette(
        &projects,
        SavePaletteInput {
            project_id: project.id,
            editing_id: None,
            name: "Knight colors".into(),
            colors: vec!["#E6281E".into(), "#132B5B".into()],
        },
    )
    .unwrap();
    let grid = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            project_id: project.id,
            result_id: candidate.result_id,
            target_size: TargetSize {
                width: 32,
                height: 32,
            },
            manual_grid: None,
            fit: GridFit::Pad,
            palette_id: Some(palette.id),
            alpha_threshold: None,
        },
    )
    .unwrap()
    .candidate;
    let scaled = editing::apply_integer_scale(
        &projects,
        ApplyIntegerScaleInput {
            project_id: project.id,
            result_id: grid.result_id,
            factor: 2,
        },
    )
    .unwrap()
    .candidate;
    let grid_png = image::open(folder.join(&grid.image_path))
        .unwrap()
        .into_rgba8();
    let approved = [grid, scaled].map(|candidate| {
        assets::approve(
            &projects,
            ApprovalInput {
                project_id: project.id,
                result_id: candidate.result_id,
                expected_sha256: candidate.sha256,
                correction_parent: None,
                prepared: None,
            },
        )
        .unwrap()
    });
    // Changing the live palette must not rewrite the historical lock snapshot.
    styles::save_palette(
        &projects,
        SavePaletteInput {
            project_id: project.id,
            editing_id: Some(palette.id),
            name: "Knight colors".into(),
            colors: vec!["#FFFFFF".into()],
        },
    )
    .unwrap();

    for (factor, approval) in (1..=2).zip(approved) {
        let size = 32 * factor;
        let path = root.path().join(format!("knight-{size}.png"));
        let input = WritePngInput {
            project_id: project.id,
            revision_id: approval.revision_id,
        };
        let receipt = exports::prepare_png_export(&projects, input)
            .unwrap()
            .run(&path, None)
            .unwrap();
        assert_eq!(receipt.revision.revision_id, approval.revision_id);
        assert_eq!(
            receipt.actual_size,
            ExportDimensions {
                width: size,
                height: size
            }
        );
        assert_eq!(
            receipt.validation.block_factor,
            (factor > 1).then_some(factor)
        );
        assert_eq!(receipt.validation.palette_id, Some(palette.id));
        assert!(receipt.validation.alpha.has_transparent_pixels);
        assert_eq!(receipt.revision.sha256, approval.revision.sha256);
        let reopened = exports::inspect_png(&projects, scope, &path).unwrap();
        let actual = image::load_from_memory(&reopened.png).unwrap().into_rgba8();
        assert_eq!(actual.dimensions(), (size, size));
        for (x, y, pixel) in actual.enumerate_pixels() {
            assert_eq!(pixel, grid_png.get_pixel(x / factor, y / factor));
            if pixel[3] != 0 {
                assert!(matches!(pixel.0[..3], [230, 40, 30] | [19, 43, 91]));
            }
        }
        assert_eq!(
            fs::read(folder.join(&approval.revision.image_path)).unwrap(),
            reopened.png
        );
    }
    assert_eq!(fs::read(source_path).unwrap(), source);
}

#[test]
fn export_wire_contract_matches_the_shared_examples() {
    use gameartcraft_core::exports::{PngExportError, WrittenPng};
    let fixture: serde_json::Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/png-export.json"
    ))
    .unwrap();
    let input: WritePngInput = serde_json::from_value(fixture["input"].clone()).unwrap();
    assert_eq!(serde_json::to_value(input).unwrap(), fixture["input"]);
    let mut unsafe_input = fixture["input"].clone();
    unsafe_input["path"] = fixture["result"]["path"].clone();
    assert!(serde_json::from_value::<WritePngInput>(unsafe_input).is_err());

    let receipt: WrittenPng = serde_json::from_value(fixture["result"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(Ok::<_, PngExportError>(receipt)).unwrap(),
        serde_json::json!({"Ok": fixture["result"]})
    );
    for example in fixture["errors"].as_array().unwrap() {
        let error: PngExportError = serde_json::from_value(example.clone()).unwrap();
        assert_eq!(
            serde_json::to_value(Err::<WrittenPng, _>(error)).unwrap(),
            serde_json::json!({"Err": example})
        );
    }
}

#[test]
fn leaves_existing_files_and_project_artifacts_intact_without_valid_authority() {
    use gameartcraft_core::exports::PngExportError;
    use std::os::unix::fs::symlink;

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let source = root.path().join("original.png");
    // One partial 16-bit alpha sample and one fully transparent pixel with
    // nonzero RGB. Both must survive a direct, unscaled delivery.
    let rgba = image::ImageBuffer::from_fn(2, 1, |x, _| {
        if x == 0 {
            image::Rgba([1234_u16, 3456, 5678, 9012])
        } else {
            image::Rgba([4321_u16, 6543, 8765, 0])
        }
    });
    rgba.save(&source).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Preserve").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let candidate = assets::import_png(&projects, scope, &source).unwrap();
    let destination = root.path().join("delivery.png");
    let unapproved = WritePngInput {
        project_id: project.id,
        revision_id: candidate.result_id,
    };
    assert_eq!(
        exports::prepare_png_export(&projects, unapproved)
            .unwrap()
            .run(&destination, None),
        Err(PngExportError::RevisionUnavailable)
    );
    assert!(!destination.exists());

    let approval = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: candidate.result_id,
            expected_sha256: candidate.sha256,
            correction_parent: None,
            prepared: None,
        },
    )
    .unwrap();
    let input = WritePngInput {
        revision_id: approval.revision_id,
        ..unapproved
    };
    let export = |path: &std::path::Path, version: Option<&str>| {
        exports::prepare_png_export(&projects, input)
            .unwrap()
            .run(path, version)
    };
    let preserved = folder.join(&approval.revision.image_path);
    let before = fs::read(&preserved).unwrap();
    assert_eq!(
        export(&preserved, None),
        Err(PngExportError::InvalidDestination)
    );

    let alias = root.path().join("alias.png");
    symlink(&source, &alias).unwrap();
    assert_eq!(
        export(&alias, None),
        Err(PngExportError::InvalidDestination)
    );
    fs::write(&destination, b"previous delivery").unwrap();
    assert_eq!(
        export(&destination, None),
        Err(PngExportError::DestinationChanged)
    );
    assert_eq!(
        export(&destination, Some("stale version")),
        Err(PngExportError::DestinationChanged)
    );
    assert_eq!(fs::read(&destination).unwrap(), b"previous delivery");
    fs::remove_file(&destination).unwrap();

    let receipt = export(&destination, None).unwrap();
    assert_eq!(receipt.target_size, None);
    assert_eq!(receipt.validation.block_factor, None);
    assert_eq!(receipt.validation.palette_id, None);
    assert!(receipt.validation.alpha.has_partial_alpha);
    assert!(receipt.validation.alpha.has_transparent_pixels);
    assert_eq!(image::open(&destination).unwrap().into_rgba16(), rgba);
    assert_eq!(fs::read(&preserved).unwrap(), before);
    assert_eq!(fs::read(&source).unwrap(), before);
    assert!(fs::read_dir(root.path()).unwrap().all(|entry| {
        !entry
            .unwrap()
            .file_name()
            .to_string_lossy()
            .starts_with(".gac-export")
    }));

    let pending = exports::prepare_png_export(&projects, input).unwrap();
    projects.close();
    assert_eq!(
        pending.run(&destination, None),
        Err(PngExportError::ProjectRequired)
    );
}
