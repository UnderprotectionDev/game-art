#![cfg(unix)]

use gameartcraft_core::{
    assets::{self, ApprovalInput},
    library::{GalleryError, GalleryPreviewInput, Library},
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
    let input = GalleryPreviewInput {
        project_id,
        result_id: revision.revision.result_id,
    };
    let detail = serde_json::to_value(library.record(&projects, input).unwrap()).unwrap();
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
    assert_eq!(detail["source"]["imagePath"], "assets/knight/source.png");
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

    fs::remove_file(moved.join("assets/knight/source.png")).unwrap();
    assert!(matches!(
        library.record(&projects, input),
        Err(GalleryError::RecordInvalid)
    ));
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
    let record: gameartcraft_core::library::LibraryRecord =
        serde_json::from_value(fixture["detail"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(Ok::<_, GalleryError>(record)).unwrap(),
        json!({ "Ok": fixture["detail"] })
    );
    for value in fixture["errors"].as_array().unwrap() {
        let error: GalleryError = serde_json::from_value(value.clone()).unwrap();
        assert_eq!(
            serde_json::to_value(Err::<(), _>(error)).unwrap(),
            json!({ "Err": value })
        );
    }
}
