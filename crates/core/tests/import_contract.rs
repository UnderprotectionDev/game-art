use gameartcraft_core::assets::{Candidate, ImportError, ImportedSourceInput, ProjectAssetsInput};
#[cfg(unix)]
use gameartcraft_core::{assets, projects::Projects};
use serde_json::Value;
#[cfg(unix)]
use std::fs;

#[test]
fn png_import_commands_and_candidate_round_trip_shared_examples() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/png-import.json"
    ))
    .unwrap();
    let input: ProjectAssetsInput = serde_json::from_value(fixture["input"].clone()).unwrap();
    assert_eq!(serde_json::to_value(input).unwrap(), fixture["input"]);
    let source_input: ImportedSourceInput =
        serde_json::from_value(fixture["sourceInput"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(source_input).unwrap(),
        fixture["sourceInput"]
    );
    let candidate: Candidate = serde_json::from_value(fixture["candidate"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(Ok::<_, ImportError>(candidate.clone())).unwrap(),
        serde_json::json!({"Ok": fixture["candidate"]})
    );
    assert_eq!(
        serde_json::to_value(Ok::<_, ImportError>(vec![candidate])).unwrap(),
        serde_json::json!({"Ok": [fixture["candidate"]]})
    );
    for error in fixture["errors"].as_array().unwrap() {
        let code: ImportError = serde_json::from_value(error.clone()).unwrap();
        assert_eq!(
            serde_json::to_value(Err::<Candidate, _>(code)).unwrap(),
            serde_json::json!({"Err": error})
        );
    }
    for invalid in fixture["invalidInputs"].as_array().unwrap() {
        assert!(serde_json::from_value::<ProjectAssetsInput>(invalid.clone()).is_err());
    }
}

#[cfg(unix)]
#[test]
fn imported_source_preview_matches_shared_png_pixels_and_missing_artifact_error() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/png-import.json"
    ))
    .unwrap();
    let png: Vec<u8> = serde_json::from_value(fixture["preview"]["pngBytes"].clone()).unwrap();
    let rgba: Vec<u8> = serde_json::from_value(fixture["preview"]["rgba"].clone()).unwrap();
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    fs::write(&external, png).unwrap();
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
    let input = ImportedSourceInput {
        project_id: project.id,
        result_id: candidate.result_id,
    };
    let preview = assets::imported_source_preview(&projects, input).unwrap();
    let image = image::load_from_memory_with_format(&preview, image::ImageFormat::Png)
        .unwrap()
        .into_rgba8();
    assert_eq!(image.dimensions(), (2, 2));
    assert_eq!(image.into_raw(), rgba);
    let saved = folder.join(candidate.image_path);
    image::RgbaImage::from_pixel(2, 2, image::Rgba([255, 0, 0, 255]))
        .save(&saved)
        .unwrap();
    let error = assets::imported_source_preview(&projects, input).unwrap_err();
    assert_eq!(
        serde_json::to_value(error).unwrap(),
        fixture["preview"]["error"]
    );
    fs::remove_file(saved).unwrap();
    let error = assets::imported_source_preview(&projects, input).unwrap_err();
    assert_eq!(
        serde_json::to_value(error).unwrap(),
        fixture["preview"]["error"]
    );
}

#[test]
fn candidate_removal_round_trips_shared_examples() {
    use gameartcraft_core::assets::{
        DiscardCandidatesInput, DiscardError, DiscardedCandidates, RestoreDiscardedInput,
        RestoredCandidates,
    };
    fn check<T: serde::Serialize + serde::de::DeserializeOwned>(example: &Value) {
        let value: T = serde_json::from_value(example.clone()).unwrap();
        assert_eq!(&serde_json::to_value(value).unwrap(), example);
    }
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/candidate-removal.json"
    ))
    .unwrap();
    check::<DiscardCandidatesInput>(&fixture["discardInput"]);
    check::<DiscardedCandidates>(&fixture["discarded"]);
    check::<RestoreDiscardedInput>(&fixture["restoreInput"]);
    check::<RestoredCandidates>(&fixture["restored"]);
    for error in fixture["errors"].as_array().unwrap() {
        check::<DiscardError>(error);
    }
}
