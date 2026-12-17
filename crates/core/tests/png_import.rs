#![cfg(unix)]

use gameartcraft_core::{
    assets::{
        self, ApprovalInput, Candidate, ConfirmImportInput, ImportError, ImportedSourceInput,
        ProjectAssetsInput,
    },
    editing::{
        self, ApplyPaletteLockInput, ApplyPixelGridInput, GridFit, PaletteLockError, PixelGridError,
    },
    generation::{ArtType, TargetSize},
    projects::Projects,
    styles::{self, SavePaletteInput},
};
use std::fs;

const PNG: &[u8] = include_bytes!("fixtures/populated-project/assets/knight/source.png");

fn import_hd_png(
    projects: &Projects,
    input: ProjectAssetsInput,
    path: &std::path::Path,
) -> Candidate {
    fs::write(path, PNG).unwrap();
    let preview = assets::inspect_import_png(projects, input, path).unwrap();
    assets::import_confirmed_png(
        projects,
        ConfirmImportInput {
            project_id: input.project_id,
            art_type: Some(ArtType::Hd),
        },
        path,
        &preview.metadata.sha256,
    )
    .unwrap()
}

#[test]
fn hd_import_and_approved_revision_reject_pixel_grid() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "HD import").unwrap();
    let source = import_hd_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &root.path().join("source.png"),
    );
    let revision = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: source.result_id,
            expected_sha256: source.sha256,
            correction_parent: None,
            prepared: None,
            name: Some("Knight".into()),
            operation_id: None,
        },
    )
    .unwrap();

    let errors = [source.result_id, revision.revision.result_id].map(|result_id| {
        let input = ApplyPixelGridInput {
            guide_revision_id: None,
            project_id: project.id,
            result_id,
            target_size: TargetSize {
                width: 1,
                height: 1,
            },
            manual_grid: None,
            fit: GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
        };
        (
            editing::inspect_pixel_grid(
                &projects,
                ImportedSourceInput {
                    project_id: project.id,
                    result_id,
                },
            )
            .err(),
            editing::apply_pixel_grid(&projects, input).err(),
        )
    });
    assert_eq!(
        errors,
        [(
            Some(PixelGridError::HdUnsupported),
            Some(PixelGridError::HdUnsupported)
        ); 2]
    );
    assert!(
        editing::list_pixel_grid_results(
            &projects,
            ProjectAssetsInput {
                project_id: project.id
            }
        )
        .unwrap()
        .is_empty()
    );
}

#[test]
fn hd_import_rejects_palette_lock() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "HD import").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let source = import_hd_png(&projects, scope, &root.path().join("source.png"));
    let palette = styles::save_palette(
        &projects,
        SavePaletteInput {
            editing_id: None,
            project_id: project.id,
            name: "Black".into(),
            colors: vec!["#000000".into()],
        },
    )
    .unwrap();

    for palette_id in [Some(palette.id), None] {
        assert_eq!(
            editing::apply_palette_lock(
                &projects,
                ApplyPaletteLockInput {
                    project_id: project.id,
                    result_id: source.result_id,
                    palette_id,
                },
            )
            .err(),
            Some(PaletteLockError::ArtifactUnavailable),
        );
    }
    assert!(
        editing::list_palette_lock_results(&projects, scope)
            .unwrap()
            .is_empty()
    );
    assert_eq!(fs::read(folder.join(&source.image_path)).unwrap(), PNG);
}

#[test]
fn imports_a_png_without_a_provider_and_recovers_the_same_immutable_source() {
    let root = tempfile::tempdir().unwrap();
    let external = root.path().join("fern.PNG");
    fs::write(&external, PNG).unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Offline").unwrap();
    let input = ProjectAssetsInput {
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
    assets::imported_source_preview(&reopened, source_input).unwrap();
    assert_eq!(fs::read(folder.join(&candidate.image_path)).unwrap(), PNG);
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
    let input = ProjectAssetsInput {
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
    let other = ProjectAssetsInput {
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
        ProjectAssetsInput {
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

#[test]
fn a_damaged_record_or_missing_source_does_not_hide_other_imports() {
    let root = tempfile::tempdir().unwrap();
    let external = root.path().join("fern.png");
    fs::write(&external, PNG).unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Damaged").unwrap();
    let input = ProjectAssetsInput {
        project_id: project.id,
    };
    let kept = assets::import_png(&projects, input, &external).unwrap();
    let missing = assets::import_png(&projects, input, &external).unwrap();
    fs::remove_file(folder.join(&missing.image_path)).unwrap();
    let damaged = folder.join("assets/damaged");
    fs::create_dir(&damaged).unwrap();
    fs::write(damaged.join("source.generation.json"), b"{").unwrap();

    let listed = assets::list_imports(&projects, input).unwrap();
    assert_eq!(listed.len(), 2);
    assert!(listed.contains(&kept) && listed.contains(&missing));
    let preview = |result_id| {
        assets::imported_source_preview(
            &projects,
            ImportedSourceInput {
                project_id: project.id,
                result_id,
            },
        )
    };
    assert!(preview(kept.result_id).is_ok());
    assert_eq!(
        preview(missing.result_id),
        Err(ImportError::ArtifactUnavailable)
    );
}

#[test]
fn confirms_only_the_exact_previewed_png_without_publishing_from_inspection() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("fern.png");
    fs::write(&external, PNG).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Confirm import").unwrap();
    let input = ProjectAssetsInput {
        project_id: project.id,
    };
    let inspection = assets::inspect_import_png(&projects, input, &external).unwrap();
    assert_eq!(
        (inspection.metadata.width, inspection.metadata.height),
        (2, 2)
    );
    assert_eq!(inspection.metadata.byte_length, PNG.len() as u64);
    assert!(assets::list_imports(&projects, input).unwrap().is_empty());
    assert!(!folder.join("assets").exists());
    image::RgbaImage::from_pixel(4, 3, image::Rgba([22, 33, 44, 255]))
        .save(&external)
        .unwrap();
    let confirmed = assets::ConfirmImportInput {
        project_id: input.project_id,
        art_type: None,
    };
    assert_eq!(
        assets::import_confirmed_png(&projects, confirmed, &external, &inspection.metadata.sha256),
        Err(ImportError::FileChanged)
    );
    assert!(assets::list_imports(&projects, input).unwrap().is_empty());

    let inspection = assets::inspect_import_png(&projects, input, &external).unwrap();
    let bytes = fs::read(&external).unwrap();
    let candidate =
        assets::import_confirmed_png(&projects, confirmed, &external, &inspection.metadata.sha256)
            .unwrap();
    assert_eq!((candidate.width, candidate.height), (4, 3));
    assert_eq!(candidate.sha256, inspection.metadata.sha256);
    assert_eq!(fs::read(folder.join(candidate.image_path)).unwrap(), bytes);
    assert_eq!(fs::read(&external).unwrap(), bytes);
}
