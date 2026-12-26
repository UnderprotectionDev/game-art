#![cfg(any(unix, windows))]

use gameartcraft_core::{
    assets::{self, ProjectAssetsInput},
    exports::{self, ExportInspectionError},
    projects::Projects,
};
use std::fs;

#[test]
fn reopens_current_file_bytes_without_publishing_a_candidate() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Inspection").unwrap();
    let input = ProjectAssetsInput {
        project_id: project.id,
    };
    let path = root.path().join("delivery.png");
    for (size, fixture) in [
        (
            32,
            include_bytes!("fixtures/export-inspection/32.png").as_slice(),
        ),
        (
            64,
            include_bytes!("fixtures/export-inspection/64.png").as_slice(),
        ),
    ] {
        // Known RGBA fixture, including transparent and opaque pixels.
        let expected = image::RgbaImage::from_fn(size, size, |x, y| {
            if (x + y) % 2 == 0 {
                image::Rgba([19, 43, 91, 255])
            } else {
                image::Rgba([0, 0, 0, 0])
            }
        });
        fs::write(&path, fixture).unwrap();
        let bytes = fs::read(&path).unwrap();
        let inspected = exports::inspect_png(&projects, input, &path).unwrap();
        assert_eq!(
            (inspected.dimensions.width, inspected.dimensions.height),
            (size, size)
        );
        let reopened = image::load_from_memory_with_format(&inspected.png, image::ImageFormat::Png)
            .unwrap()
            .into_rgba8();
        assert_eq!(reopened, expected);
        assert_eq!(fs::read(&path).unwrap(), bytes);
        assert!(assets::list_imports(&projects, input).unwrap().is_empty());
    }
    assert!(!folder.join("assets").exists());
    assert_eq!(
        exports::inspect_png(&projects, input, &root.path().join("missing.png")).unwrap_err(),
        ExportInspectionError::FileUnreadable
    );
    let bytes = fs::read(&path).unwrap();
    fs::write(&path, &bytes[..30]).unwrap();
    assert_eq!(
        exports::inspect_png(&projects, input, &path).unwrap_err(),
        ExportInspectionError::InvalidPng
    );
    // Reject both incomplete pixels and a complete frame missing its IEND.
    for length in [bytes.len() / 2, bytes.len() - 12, bytes.len() - 1] {
        fs::write(&path, &bytes[..length]).unwrap();
        assert_eq!(
            exports::inspect_png(&projects, input, &path).unwrap_err(),
            ExportInspectionError::InvalidPng
        );
    }
    projects.close();
    assert_eq!(
        exports::inspect_png(&projects, input, &path).unwrap_err(),
        ExportInspectionError::ProjectRequired
    );
}

#[test]
fn inspection_contract_matches_shared_examples() {
    use gameartcraft_core::exports::ExportDimensions;
    let fixture: serde_json::Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/export-inspection.json"
    ))
    .unwrap();
    let input: ProjectAssetsInput = serde_json::from_value(fixture["input"].clone()).unwrap();
    assert_eq!(serde_json::to_value(input).unwrap(), fixture["input"]);
    for example in fixture["dimensions"].as_array().unwrap() {
        let dimensions: ExportDimensions = serde_json::from_value(example.clone()).unwrap();
        assert_eq!(
            serde_json::to_value(Ok::<_, ExportInspectionError>(dimensions)).unwrap(),
            serde_json::json!({"Ok": example})
        );
    }
    for example in fixture["errors"].as_array().unwrap() {
        let error: ExportInspectionError = serde_json::from_value(example.clone()).unwrap();
        assert_eq!(
            serde_json::to_value(Err::<ExportDimensions, _>(error)).unwrap(),
            serde_json::json!({"Err": example})
        );
    }
    for invalid in fixture["invalidInputs"].as_array().unwrap() {
        assert!(serde_json::from_value::<ProjectAssetsInput>(invalid.clone()).is_err());
    }
}

#[test]
fn prepared_inspection_does_not_run_after_project_close() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Inspection").unwrap();
    let input = ProjectAssetsInput {
        project_id: project.id,
    };
    let path = root.path().join("delivery.png");
    fs::write(&path, include_bytes!("fixtures/export-inspection/32.png")).unwrap();

    let inspection = exports::prepare_png_inspection(&projects, input).unwrap();
    projects.close();
    assert_eq!(
        inspection.run(&path).unwrap_err(),
        ExportInspectionError::ProjectRequired
    );
    projects.open(&folder).unwrap();
    assert_eq!(
        exports::inspect_png(&projects, input, &path)
            .unwrap()
            .dimensions
            .width,
        32
    );
    assert!(!folder.join("assets").exists());
}

#[test]
fn inspection_rejects_files_outside_the_existing_decode_budgets() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Bounded inspection").unwrap();
    let input = ProjectAssetsInput {
        project_id: project.id,
    };
    let path = root.path().join("large.png");

    let encoded = fs::File::create(&path).unwrap();
    encoded.set_len(128 * 1024 * 1024 + 1).unwrap();
    drop(encoded);
    assert_eq!(
        exports::inspect_png(&projects, input, &path).unwrap_err(),
        ExportInspectionError::FileUnreadable
    );

    image::RgbaImage::new(16_385, 1).save(&path).unwrap();
    assert_eq!(
        exports::inspect_png(&projects, input, &path).unwrap_err(),
        ExportInspectionError::InvalidPng
    );
    assert_eq!(
        exports::inspect_png(&projects, input, root.path()).unwrap_err(),
        ExportInspectionError::FileUnreadable
    );
    assert!(!folder.join("assets").exists());
}
