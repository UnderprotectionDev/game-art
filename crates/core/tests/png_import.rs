#![cfg(unix)]

use gameartcraft_core::{
    assets::{self, ImportError, ImportPngInput, ImportedSourceInput},
    projects::Projects,
};
use std::fs;

const PNG: &[u8] = include_bytes!("fixtures/populated-project/assets/knight/source.png");

#[test]
fn imports_a_png_without_a_provider_and_recovers_the_same_immutable_source() {
    let root = tempfile::tempdir().unwrap();
    let external = root.path().join("fern.PNG");
    fs::write(&external, PNG).unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Offline").unwrap();
    let input = ImportPngInput {
        project_id: project.id,
    };
    let candidate = assets::import_png(&projects, input, &external).unwrap();
    assert_ne!(candidate.source_id, candidate.result_id);
    assert_eq!(
        (candidate.width, candidate.height, candidate.has_alpha),
        (2, 2, true)
    );
    assert_eq!(
        candidate.sha256,
        "5e9b433537f5a04b4f4d2ee36abd7352ed796d226e68b93611ededc94642db03"
    );
    assert_eq!(fs::read(&external).unwrap(), PNG);
    assert_eq!(fs::read(folder.join(&candidate.image_path)).unwrap(), PNG);
    let record_bytes = fs::read(folder.join(&candidate.record_path)).unwrap();
    let record: serde_json::Value = serde_json::from_slice(&record_bytes).unwrap();
    assert_eq!(record["kind"], "import");
    assert_eq!(record["sourcePath"], record["imagePath"]);
    assert_eq!(record["sourceSha256"], record["sha256"]);
    assert!(record["assetId"].is_null());
    assert!(record["revisionId"].is_null());
    assert!(record["generation"].is_null());
    assert!(record["local"].is_null());
    assert!(record["targetSize"].is_null());
    assert_eq!(
        assets::list_imports(&projects, input).unwrap(),
        vec![candidate.clone()]
    );
    projects.close();
    fs::rename(&external, root.path().join("moved.png")).unwrap();
    let mut reopened = Projects::default();
    let project = reopened.open(&folder).unwrap();
    assert_eq!(project.generation_records.len(), 1);
    assert_eq!(project.generation_records[0].source_id, candidate.source_id);
    assert_eq!(project.generation_records[0].result_id, candidate.result_id);
    assert!(project.generation_records[0].approved_revision.is_none());
    assert_eq!(
        assets::list_imports(&reopened, input).unwrap(),
        vec![candidate.clone()]
    );
    let source_input = ImportedSourceInput {
        project_id: project.id,
        result_id: candidate.result_id,
    };
    assert_eq!(
        assets::read_imported_source(&reopened, source_input).unwrap(),
        PNG
    );
    assert_eq!(
        fs::read(folder.join(&candidate.record_path)).unwrap(),
        record_bytes
    );
}

#[test]
fn invalid_or_missing_png_does_not_publish_a_candidate_and_project_scope_is_required() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Offline").unwrap();
    let input = ImportPngInput {
        project_id: project.id,
    };
    let external = root.path().join("not-png.png");
    assert_eq!(
        assets::import_png(&projects, input, &external),
        Err(ImportError::FileUnreadable)
    );
    fs::write(&external, b"not a PNG").unwrap();
    assert_eq!(
        assets::import_png(&projects, input, &external),
        Err(ImportError::InvalidPng)
    );
    fs::write(&external, &PNG[..30]).unwrap();
    assert_eq!(
        assets::import_png(&projects, input, &external),
        Err(ImportError::InvalidPng)
    );
    assert!(assets::list_imports(&projects, input).unwrap().is_empty());
    fs::write(&external, PNG).unwrap();
    let other = ImportPngInput {
        project_id: uuid::Uuid::new_v4(),
    };
    assert_eq!(
        assets::import_png(&projects, other, &external),
        Err(ImportError::ProjectRequired)
    );
    // The occupied assets path cannot be replaced.
    fs::write(folder.join("assets"), b"keep").unwrap();
    assert_eq!(
        assets::import_png(&projects, input, &external),
        Err(ImportError::CopyFailed)
    );
    assert_eq!(fs::read(folder.join("assets")).unwrap(), b"keep");
    assert_eq!(fs::read(&external).unwrap(), PNG);
    projects.close();
    assert_eq!(
        assets::import_png(&projects, input, &external),
        Err(ImportError::ProjectRequired)
    );
}

#[test]
fn preview_is_bounded_without_modifying_the_original_source() {
    let root = tempfile::tempdir().unwrap();
    let external = root.path().join("large.png");
    image::RgbaImage::from_pixel(1024, 512, image::Rgba([64, 128, 192, 255]))
        .save(&external)
        .unwrap();
    let original = fs::read(&external).unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Preview").unwrap();
    let candidate = assets::import_png(
        &projects,
        ImportPngInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let preview = assets::imported_source_preview(
        &projects,
        ImportedSourceInput {
            project_id: project.id,
            result_id: candidate.result_id,
        },
    )
    .unwrap();
    let preview = image::load_from_memory_with_format(&preview, image::ImageFormat::Png)
        .unwrap()
        .into_rgba8();
    assert_eq!(preview.dimensions(), (256, 128));
    assert!(preview.pixels().all(|pixel| pixel.0 == [64, 128, 192, 255]));
    assert_eq!(fs::read(&external).unwrap(), original);
    assert_eq!(
        fs::read(folder.join(&candidate.image_path)).unwrap(),
        original
    );
}
