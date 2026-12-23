use gameartcraft_core::assets::{Approval, ApprovalError, ApprovalInput};
use serde_json::{Value, json};

#[test]
fn approval_contract_round_trips_shared_request_revision_and_errors() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/candidate-approval.json"
    ))
    .unwrap();
    let input: ApprovalInput = serde_json::from_value(fixture["input"].clone()).unwrap();
    assert_eq!(serde_json::to_value(input).unwrap(), fixture["input"]);
    let approval: Approval = serde_json::from_value(fixture["approval"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(Ok::<_, ApprovalError>(approval)).unwrap(),
        json!({"Ok": fixture["approval"]})
    );
    for code in fixture["errors"].as_array().unwrap() {
        let error: ApprovalError = serde_json::from_value(code.clone()).unwrap();
        assert_eq!(
            serde_json::to_value(Err::<Approval, _>(error)).unwrap(),
            json!({"Err": code})
        );
    }
    let mut invalid = fixture["input"].clone();
    invalid["targetPng"] = json!("forged");
    assert!(serde_json::from_value::<ApprovalInput>(invalid).is_err());
}

#[test]
fn correction_intent_round_trips_shared_fixture() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/correction-approval.json"
    ))
    .unwrap();
    let input: ApprovalInput = serde_json::from_value(fixture["input"].clone()).unwrap();
    assert_eq!(serde_json::to_value(input).unwrap(), fixture["input"]);
    let approval: Approval = serde_json::from_value(fixture["approval"].clone()).unwrap();
    assert_eq!(serde_json::to_value(approval).unwrap(), fixture["approval"]);
    let project: gameartcraft_core::projects::Project =
        serde_json::from_value(fixture["project"].clone()).unwrap();
    assert_eq!(serde_json::to_value(project).unwrap(), fixture["project"]);
    let error: ApprovalError = serde_json::from_value(fixture["errors"][0].clone()).unwrap();
    assert_eq!(error, ApprovalError::CorrectionParentInvalid);
    let mut invalid = fixture["input"].clone();
    invalid["correctionParent"]["imagePath"] = json!("revision.png");
    assert!(serde_json::from_value::<ApprovalInput>(invalid).is_err());
}

#[test]
fn asset_name_tags_and_operation_id_round_trip_and_are_optional() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/candidate-approval.json"
    ))
    .unwrap();
    let mut input = fixture["input"].clone();
    input["name"] = json!("Lantern keeper");
    input["tags"] = json!(["Player", "Sprite"]);
    input["operationId"] = json!("44444444-4444-4444-8444-444444444444");
    let parsed: ApprovalInput = serde_json::from_value(input.clone()).unwrap();
    assert_eq!(parsed.name.as_deref(), Some("Lantern keeper"));
    assert_eq!(parsed.tags, ["Player", "Sprite"]);
    assert_eq!(serde_json::to_value(parsed).unwrap(), input);
    let error: ApprovalError = serde_json::from_value(json!("NAME_REQUIRED")).unwrap();
    assert_eq!(error, ApprovalError::NameRequired);
}
