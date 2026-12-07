use gameartcraft_core::assets::{Candidate, ImportError, ImportPngInput, ImportedSourceInput};
use serde_json::Value;

#[test]
fn png_import_commands_and_candidate_round_trip_shared_examples() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/png-import.json"
    ))
    .unwrap();
    let input: ImportPngInput = serde_json::from_value(fixture["input"].clone()).unwrap();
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
        assert!(serde_json::from_value::<ImportPngInput>(invalid.clone()).is_err());
    }
}
