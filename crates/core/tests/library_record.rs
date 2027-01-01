#![cfg(any(unix, windows))]

use gameartcraft_core::{
    assets::{self, ApprovalInput, PreparedApproval},
    editing::{self, ApplyPixelGridInput, GridFit},
    generation::TargetSize,
    library::{
        CandidateOrigin, GalleryError, GalleryFilter, GalleryListInput, GalleryPreviewInput,
        Library,
    },
    projects::Projects,
};
use serde_json::{Value, json};
use std::{fs, path::Path};
use uuid::Uuid;

const AI: Uuid = Uuid::from_u128(0x33333333_3333_4333_8333_333333333333);
const LOCAL: Uuid = Uuid::from_u128(0x77777777_7777_4777_8777_777777777777);

fn copy_knight_project(folder: &Path) {
    let fixture = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/populated-project");
    fs::create_dir_all(folder.join("assets/knight")).unwrap();
    for path in [
        "gameartcraft.json",
        "assets/knight/source.png",
        "assets/knight/source.generation.json",
        "assets/knight/candidate.png",
        "assets/knight/candidate.generation.json",
    ] {
        fs::copy(fixture.join(path), folder.join(path)).unwrap();
    }
}

#[test]
fn library_origin_survives_target_size_preparation_and_approval() {
    let temp = tempfile::tempdir().unwrap();
    let folder = temp.path().join("art");
    copy_knight_project(&folder);
    let mut projects = Projects::default();
    let project_id = projects.open(&folder).unwrap().id;
    let library = Library::new(&temp.path().join("device"));
    let record = |result_id| {
        library
            .record(
                &projects,
                GalleryPreviewInput {
                    project_id,
                    result_id,
                },
            )
            .unwrap()
    };
    let approve = |result_id, expected_sha256, prepared| {
        assets::approve(
            &projects,
            ApprovalInput {
                project_id,
                result_id,
                expected_sha256,
                correction_parent: None,
                name: Some("Knight".into()),
                tags: vec![],
                operation_id: None,
                prepared,
            },
        )
        .unwrap()
    };
    let grid = ApplyPixelGridInput {
        project_id,
        result_id: AI,
        target_size: TargetSize {
            width: 32,
            height: 32,
        },
        manual_grid: None,
        sampling: None,
        fit: GridFit::Pad,
        palette_id: None,
        alpha_threshold: None,
        guide_revision_id: None,
        colors: None,
        trim: false,
    };
    let preview = editing::preview_pixel_grid(&projects, grid).unwrap();
    let direct = approve(
        AI,
        preview.metadata.input_candidate.sha256.clone(),
        Some(PreparedApproval {
            request: grid,
            metadata: preview.metadata,
        }),
    );
    assert_eq!(
        record(direct.revision.result_id).origin,
        CandidateOrigin::Ai
    );

    for (alpha_threshold, origin) in [
        (None, CandidateOrigin::Ai),
        (Some(128), CandidateOrigin::Local),
    ] {
        let prepared = editing::apply_pixel_grid(
            &projects,
            ApplyPixelGridInput {
                alpha_threshold,
                ..grid
            },
        )
        .unwrap();
        assert_eq!(record(prepared.candidate.result_id).origin, origin);
        let approved = approve(
            prepared.candidate.result_id,
            prepared.candidate.sha256,
            None,
        );
        let revision = record(approved.revision.result_id);
        assert_eq!(revision.origin, origin);
        assert_eq!(revision.steps.len(), 3);
        assert_eq!(revision.generation.unwrap().result_id, AI);
    }
}

#[test]
fn inspects_an_approved_local_result_and_its_ai_reference_after_moving_the_project() {
    let temp = tempfile::tempdir().unwrap();
    let folder = temp.path().join("art");
    copy_knight_project(&folder);
    let mut projects = Projects::default();
    let project_id = projects.open(&folder).unwrap().id;
    let import = assets::import_png(
        &projects,
        gameartcraft_core::assets::ProjectAssetsInput { project_id },
        &folder.join("assets/knight/source.png"),
    )
    .unwrap();
    let approve = |result_id, expected_sha256| ApprovalInput {
        project_id,
        result_id,
        expected_sha256,
        correction_parent: None,
        name: Some("Test Asset".into()),
        tags: vec![],
        operation_id: None,
        prepared: None,
    };
    let reference = assets::approve(&projects, approve(import.result_id, import.sha256)).unwrap();
    let path = folder.join("assets/knight/source.generation.json");
    let mut saved: Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
    let reference_evidence = json!({
        "role": "reference",
        "assetId": reference.asset_id,
        "revisionId": reference.revision_id,
        "sourceId": reference.revision.source_id,
        "sourceVersion": reference.revision_id.to_string(),
        "sha256": reference.revision.sha256,
    });
    saved["linkedSources"] = json!([reference.revision.source_id]);
    saved["lineage"] = json!([reference.revision_id]);
    saved["generation"]["references"] = json!([reference_evidence]);
    saved["generation"]["sentReferences"] = json!([reference_evidence]);
    saved["generation"]["turnStatus"] = json!("failed");
    saved["generation"]["errorReason"] = json!("toolUnavailable");
    fs::write(path, serde_json::to_vec(&saved).unwrap()).unwrap();
    let revision = assets::approve(
        &projects,
        approve(
            LOCAL,
            "07d84cc78723818535cabcf1549f35535c83bf74ccda35678e683ed853b16ce9".into(),
        ),
    )
    .unwrap();

    projects.close();
    let moved = temp.path().join("moved");
    fs::rename(folder, &moved).unwrap();
    projects.open(&moved).unwrap();
    let library = Library::new(&temp.path().join("empty-device"));
    let found = library
        .browse(
            &projects,
            GalleryListInput {
                project_id,
                filter: Some(GalleryFilter {
                    text: Some("tiny knight icon".into()),
                    tag: None,
                }),
            },
        )
        .unwrap();
    assert_eq!(
        found.matched_results,
        Some(vec![revision.revision.result_id])
    );

    let input = GalleryPreviewInput {
        project_id,
        result_id: revision.revision.result_id,
    };
    let detail = serde_json::to_value(library.record(&projects, input).unwrap()).unwrap();
    assert_eq!(detail["origin"], "local");
    assert_eq!(
        detail["steps"][0]["revision"]["revisionId"],
        json!(revision.revision_id)
    );
    assert_eq!(detail["steps"][1]["result"]["resultId"], json!(LOCAL));
    assert_eq!(
        detail["steps"][1]["local"]["parameters"]["mapping"]["#6464c8"],
        "#c86464"
    );
    assert_eq!(detail["steps"][2]["result"]["resultId"], json!(AI));
    assert_eq!(
        Path::new(detail["source"]["imagePath"].as_str().unwrap()),
        Path::new("assets/knight/source.png")
    );
    let generation = &detail["generation"];
    assert_eq!(generation["resultId"], json!(AI));
    assert_eq!(generation["prompt"], "Fixture: a tiny knight icon");
    assert_eq!(generation["requestedSettings"]["targetSize"]["width"], 32);
    assert_eq!(generation["pngStatus"], "verified");
    assert_eq!(generation["turnStatus"], "failed");
    assert_eq!(generation["errorReason"], "toolUnavailable");
    assert_eq!(generation["usedReferences"], Value::Null);
    assert_eq!(
        generation["sentReferences"][0]["resultId"],
        json!(reference.revision.result_id)
    );
    assert_eq!(
        generation["sentReferences"][0]["revisionId"],
        json!(reference.revision_id)
    );

    let imported = serde_json::to_value(
        library
            .record(
                &projects,
                GalleryPreviewInput {
                    result_id: import.result_id,
                    ..input
                },
            )
            .unwrap(),
    )
    .unwrap();
    assert_eq!(imported["steps"][0]["kind"], "import");
    assert_eq!(imported["generation"], Value::Null);

    let wrong_project = GalleryPreviewInput {
        project_id: Uuid::new_v4(),
        ..input
    };
    assert!(matches!(
        library.record(&projects, wrong_project),
        Err(GalleryError::ProjectRequired)
    ));
    // The project still has the reference Revision, but the mismatched
    // Asset ID must not link the recorded input to its preview.
    let different_asset = Uuid::new_v4();
    saved["generation"]["references"][0]["assetId"] = json!(different_asset);
    saved["generation"]["sentReferences"][0]["assetId"] = json!(different_asset);
    saved["generation"]["observedInputImages"] = json!([]);
    saved["generation"]["usedReferences"] = json!([]);
    fs::write(
        moved.join("assets/knight/source.generation.json"),
        serde_json::to_vec(&saved).unwrap(),
    )
    .unwrap();
    let generation = library
        .record(&projects, input)
        .unwrap()
        .generation
        .unwrap();
    let sent = generation.sent_references.unwrap();
    assert_eq!(sent[0].asset_id, Some(different_asset));
    assert_eq!(sent[0].result_id, None);
    assert_eq!(generation.used_references, Some(vec![]));

    let selected_file = moved.join(&revision.revision.image_path);
    fs::copy(moved.join("assets/knight/source.png"), &selected_file).unwrap();
    assert_eq!(
        library.preview(&projects, input),
        Err(GalleryError::MediaInvalid)
    );
    fs::remove_file(&selected_file).unwrap();
    fs::remove_file(moved.join("assets/knight/source.png")).unwrap();
    let without_media = library.record(&projects, input).unwrap();
    assert_eq!(without_media.steps.len(), 3);
    assert_eq!(
        without_media.generation.unwrap().prompt,
        "Fixture: a tiny knight icon"
    );
    assert_eq!(
        library.preview(&projects, input),
        Err(GalleryError::MediaMissing)
    );

    // A contradictory approval sidecar must still fail with the media absent.
    let approval_path = moved.join(&revision.revision.record_path);
    let mut approval: Value = serde_json::from_slice(&fs::read(&approval_path).unwrap()).unwrap();
    approval["sha256"] = json!("a".repeat(64));
    fs::write(&approval_path, serde_json::to_vec(&approval).unwrap()).unwrap();
    assert_eq!(
        library.record(&projects, input),
        Err(GalleryError::RecordInvalid)
    );
    // Restore the sidecar to isolate the reopen check: the Revision without
    // media is left out, its record and lineage stay readable on disk.
    approval["sha256"] = json!(revision.revision.sha256);
    fs::write(&approval_path, serde_json::to_vec(&approval).unwrap()).unwrap();
    projects.close();
    let reopened = projects.open(&moved).unwrap();
    assert!(reopened.damaged_records.iter().any(|record| {
        record.result_id == Some(input.result_id)
            && record.reason == gameartcraft_core::projects::DamageReason::MissingImage
    }));
    assert!(
        reopened
            .generation_records
            .iter()
            .all(|entry| entry.result_id != input.result_id)
    );
    assert_eq!(
        library.record(&projects, input),
        Err(GalleryError::RecordInvalid)
    );
}

#[test]
fn round_trips_the_shared_record_inspection_contract() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/library-record.json"
    ))
    .unwrap();
    let input: GalleryPreviewInput = serde_json::from_value(fixture["input"].clone()).unwrap();
    assert_eq!(serde_json::to_value(input).unwrap(), fixture["input"]);
    let mut invalid_input = fixture["input"].clone();
    invalid_input["recordPath"] = json!("/tmp/record");
    assert!(serde_json::from_value::<GalleryPreviewInput>(invalid_input).is_err());
    let mut edit = fixture["detail"].clone();
    edit["editSource"] = fixture["editSource"].clone();
    for detail in [fixture["detail"].clone(), edit] {
        let record: gameartcraft_core::library::LibraryRecord =
            serde_json::from_value(detail.clone()).unwrap();
        assert_eq!(
            serde_json::to_value(Ok::<_, GalleryError>(record)).unwrap(),
            json!({ "Ok": detail })
        );
    }
    for value in fixture["errors"].as_array().unwrap() {
        let error: GalleryError = serde_json::from_value(value.clone()).unwrap();
        assert_eq!(
            serde_json::to_value(Err::<(), _>(error)).unwrap(),
            json!({ "Err": value })
        );
    }
}

#[test]
fn previews_the_raw_source_without_a_sidecar_after_palette_lock() {
    let temp = tempfile::tempdir().unwrap();
    let folder = temp.path().join("art");
    copy_knight_project(&folder);
    let raw = folder.join("assets/knight/source.png");
    let raw_record = raw.with_extension("generation.json");
    let prepared = folder.join("assets/knight/candidate.png");
    let prepared_record = prepared.with_extension("generation.json");
    let mut ai: Value = serde_json::from_slice(&fs::read(&raw_record).unwrap()).unwrap();
    let local: Value = serde_json::from_slice(&fs::read(&prepared_record).unwrap()).unwrap();
    ai["imagePath"] = local["imagePath"].clone();
    ai["sha256"] = local["sha256"].clone();
    ai["generation"]["requestedSettings"]["paletteLock"] = json!(true);
    ai["generation"]["requestedSettings"]["palette"] = json!({
        "id": "88888888-8888-4888-8888-888888888888",
        "name": "Knight",
        "colors": ["#C86464", "#5A3232"],
    });
    ai["generation"]["preparation"] = json!("locked");
    ai["generation"]["paletteLockAlgorithmVersion"] = json!("1");
    fs::write(&prepared_record, serde_json::to_vec(&ai).unwrap()).unwrap();
    fs::remove_file(raw_record).unwrap();

    let mut projects = Projects::default();
    let project_id = projects.open(&folder).unwrap().id;
    let library = Library::new(&temp.path().join("device"));
    let input = GalleryPreviewInput {
        project_id,
        result_id: AI,
    };
    let png = library.preview_source(&projects, input).unwrap();
    let preview = image::load_from_memory(&png).unwrap().into_rgba8();
    let original = image::open(&raw).unwrap().into_rgba8();
    assert_eq!(preview, original);
    assert_ne!(preview, image::open(&prepared).unwrap().into_rgba8());
    assert_eq!(
        library.preview_source(
            &projects,
            GalleryPreviewInput {
                project_id: Uuid::new_v4(),
                ..input
            }
        ),
        Err(GalleryError::ProjectRequired)
    );
    assert_eq!(
        library.preview_source(
            &projects,
            GalleryPreviewInput {
                result_id: Uuid::new_v4(),
                ..input
            }
        ),
        Err(GalleryError::ArtifactUnavailable)
    );

    // A different valid PNG cannot stand in for the original, even at the same size.
    fs::copy(&prepared, &raw).unwrap();
    assert_eq!(
        library.preview_source(&projects, input),
        Err(GalleryError::ArtifactUnavailable)
    );
    fs::remove_file(&raw).unwrap();
    assert_eq!(
        library.preview_source(&projects, input),
        Err(GalleryError::ArtifactUnavailable)
    );
    assert!(library.record(&projects, input).is_ok());

    ai["sourcePath"] = json!("../source.png");
    fs::write(prepared_record, serde_json::to_vec(&ai).unwrap()).unwrap();
    assert_eq!(
        library.preview_source(&projects, input),
        Err(GalleryError::ArtifactUnavailable)
    );
    assert_eq!(
        library.record(&projects, input),
        Err(GalleryError::RecordInvalid)
    );
}
