#![cfg(unix)]

use gameartcraft_core::{
    assets::{self, ApprovalInput, ProjectAssetsInput},
    library::{GalleryError, GalleryPreviewInput, Library},
    projects::{ProjectError, Projects},
};
use std::{fs, path::Path};
use uuid::Uuid;

const SAVED_AI: Uuid = Uuid::from_u128(0x33333333_3333_4333_8333_333333333333);
const SAVED_LOCAL: Uuid = Uuid::from_u128(0x77777777_7777_4777_8777_777777777777);

fn copy_knight_project(folder: &Path) {
    let fixture = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/populated-project");
    fs::create_dir_all(folder.join("assets/knight")).unwrap();
    fs::copy(
        fixture.join("gameartcraft.json"),
        folder.join("gameartcraft.json"),
    )
    .unwrap();
    for name in [
        "source.png",
        "source.generation.json",
        "candidate.png",
        "candidate.generation.json",
    ] {
        let relative = Path::new("assets/knight").join(name);
        fs::copy(fixture.join(&relative), folder.join(relative)).unwrap();
    }
}

#[test]
fn rebuilds_approved_and_pending_results_after_moving_the_project_without_a_journal() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    let app_data = root.path().join("device");
    copy_knight_project(&folder);
    let mut projects = Projects::default();
    let project = projects.open(&folder).unwrap();
    let input = ProjectAssetsInput {
        project_id: project.id,
    };
    let library = Library::new(&app_data);
    let pending =
        assets::import_png(&projects, input, &folder.join("assets/knight/source.png")).unwrap();
    let knight = assets::import_png(
        &projects,
        input,
        &folder.join("assets/knight/candidate.png"),
    )
    .unwrap();
    let approval = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: knight.result_id,
            expected_sha256: knight.sha256,
            correction_parent: None,
            prepared: None,
        },
    )
    .unwrap();
    let before = library.list(&projects, input).unwrap();
    assert_eq!(before.approved.len(), 1);
    assert_eq!(before.approved[0].result_id, approval.revision.result_id);
    assert_eq!(
        before
            .candidates
            .iter()
            .map(|item| item.result.result_id)
            .collect::<Vec<_>>(),
        [pending.result_id, SAVED_LOCAL, SAVED_AI]
    );
    assert!(before.previous.is_empty());

    projects.close();
    fs::remove_dir_all(app_data.join("catalog")).unwrap();
    let moved = root.path().join("moved");
    fs::rename(&folder, &moved).unwrap();
    projects.open(&moved).unwrap();
    let rebuilt = library.list(&projects, input).unwrap();
    assert_eq!(rebuilt, before);
    for result in rebuilt
        .candidates
        .iter()
        .map(|item| &item.result)
        .chain([&approval.revision])
    {
        let preview = library
            .preview(
                &projects,
                GalleryPreviewInput {
                    project_id: project.id,
                    result_id: result.result_id,
                },
            )
            .unwrap();
        let image = image::load_from_memory(&preview).unwrap();
        assert_eq!(
            (image.width(), image.height()),
            (result.width, result.height)
        );
        assert!(moved.join(&result.record_path).is_file());
    }
}

#[test]
fn isolates_missing_media_in_the_gallery_and_rejects_the_same_project_on_reopen() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    copy_knight_project(&folder);
    let mut projects = Projects::default();
    let project = projects.open(&folder).unwrap();
    let input = ProjectAssetsInput {
        project_id: project.id,
    };
    let library = Library::new(&root.path().join("device"));
    let original = library.list(&projects, input).unwrap();
    fs::remove_file(folder.join("assets/knight/candidate.png")).unwrap();
    assert_eq!(library.list(&projects, input).unwrap(), original);
    assert_eq!(
        library.preview(
            &projects,
            GalleryPreviewInput {
                project_id: project.id,
                result_id: SAVED_LOCAL,
            }
        ),
        Err(GalleryError::ArtifactUnavailable)
    );
    assert!(
        library
            .preview(
                &projects,
                GalleryPreviewInput {
                    project_id: project.id,
                    result_id: SAVED_AI,
                }
            )
            .is_ok()
    );
    projects.close();
    assert_eq!(projects.open(&folder), Err(ProjectError::RecordInvalid));
}

#[test]
fn round_trips_the_shared_gallery_contract() {
    let fixture: serde_json::Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/library.json"
    ))
    .unwrap();
    let input: ProjectAssetsInput = serde_json::from_value(fixture["input"].clone()).unwrap();
    assert_eq!(serde_json::to_value(input).unwrap(), fixture["input"]);
    let preview_input: GalleryPreviewInput =
        serde_json::from_value(fixture["previewInput"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(preview_input).unwrap(),
        fixture["previewInput"]
    );
    let gallery: gameartcraft_core::library::Gallery =
        serde_json::from_value(fixture["gallery"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(Ok::<_, GalleryError>(gallery)).unwrap(),
        serde_json::json!({ "Ok": fixture["gallery"] })
    );
    for error in fixture["errors"].as_array().unwrap() {
        let code: GalleryError = serde_json::from_value(error.clone()).unwrap();
        assert_eq!(
            serde_json::to_value(Err::<(), _>(code)).unwrap(),
            serde_json::json!({ "Err": error })
        );
    }
}

#[test]
fn approval_consumes_only_its_preparations_and_keeps_previous_revisions_browsable() {
    use gameartcraft_core::{
        editing::{self, ApplyIntegerScaleInput, ApplyPixelGridInput, GridFit},
        generation::TargetSize,
    };

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("knight.png");
    fs::write(&external, include_bytes!("fixtures/pixel-grid-soft.png")).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Knight").unwrap();
    let input = ProjectAssetsInput {
        project_id: project.id,
    };
    let library = Library::new(&root.path().join("device"));
    let source = assets::import_png(&projects, input, &external).unwrap();
    let grid = ApplyPixelGridInput {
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
    };
    let alternate = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            target_size: TargetSize {
                width: 16,
                height: 16,
            },
            ..grid
        },
    )
    .unwrap()
    .candidate;
    let prepared = editing::apply_pixel_grid(&projects, grid)
        .unwrap()
        .candidate;
    let enlarged = editing::apply_integer_scale(
        &projects,
        ApplyIntegerScaleInput {
            project_id: project.id,
            result_id: prepared.result_id,
            factor: 2,
        },
    )
    .unwrap()
    .candidate;
    let approve = |projects: &Projects, result: &assets::Candidate, correction_parent| {
        assets::approve(
            projects,
            ApprovalInput {
                project_id: project.id,
                result_id: result.result_id,
                expected_sha256: result.sha256.clone(),
                correction_parent,
                prepared: None,
            },
        )
        .unwrap()
    };
    let original = approve(&projects, &enlarged, None);
    let gallery = library.list(&projects, input).unwrap();
    assert_eq!(gallery.candidates.len(), 1);
    assert_eq!(gallery.candidates[0].result, alternate);
    assert_eq!(gallery.imports, [source]);

    let correction = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            result_id: original.revision.result_id,
            ..grid
        },
    )
    .unwrap()
    .candidate;
    let corrected = approve(
        &projects,
        &correction,
        gallery.approved[0].approved_revision.clone(),
    );
    projects.close();
    projects.open(&folder).unwrap();
    let latest = library.list(&projects, input).unwrap();
    assert_eq!(latest.candidates, gallery.candidates);
    assert_eq!(latest.approved.len(), 1);
    assert_eq!(latest.approved[0].result_id, corrected.revision.result_id);
    assert_eq!(latest.previous.len(), 1);
    assert_eq!(latest.previous[0].result_id, original.revision.result_id);
    assert!(
        library
            .preview(
                &projects,
                GalleryPreviewInput {
                    project_id: project.id,
                    result_id: original.revision.result_id,
                }
            )
            .is_ok()
    );
}

#[test]
fn keeps_saved_turn_pending_candidates_but_excludes_provisional_palette_lock_sources() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    copy_knight_project(&folder);
    let path = folder.join("assets/knight/source.generation.json");
    let mut source: serde_json::Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
    source["generation"]["turnStatus"] = serde_json::json!("pending");
    fs::write(&path, serde_json::to_vec(&source).unwrap()).unwrap();
    let mut projects = Projects::default();
    let project = projects.open(&folder).unwrap();
    let input = ProjectAssetsInput {
        project_id: project.id,
    };
    let library = Library::new(&root.path().join("device"));
    assert_eq!(library.list(&projects, input).unwrap().candidates.len(), 2);

    // A palette-locked attempt first persists only its immutable Source.
    // Until the replacement Candidate is published, the Source is not a
    // stable input for an editor that saves Candidate lineage by result ID.
    projects.close();
    source["generation"]["preparation"] = serde_json::json!("pending");
    source["generation"]["requestedSettings"]["paletteLock"] = serde_json::json!(true);
    source["generation"]["requestedSettings"]["palette"] = serde_json::json!({
        "id": "88888888-8888-4888-8888-888888888888",
        "name": "Knight",
        "colors": ["#6464C8"],
    });
    fs::write(&path, serde_json::to_vec(&source).unwrap()).unwrap();
    projects.open(&folder).unwrap();
    let gallery = library.list(&projects, input).unwrap();
    assert_eq!(gallery.candidates.len(), 1);
    assert_eq!(gallery.candidates[0].result.result_id, SAVED_LOCAL);
}
