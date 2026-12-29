use gameartcraft_core::{
    jobs::StartJob,
    references::{AnswerCheckInput, CheckError, ListChecksInput, ReferenceCheck},
};
use serde::{Serialize, de::DeserializeOwned};
use serde_json::Value;

fn round_trips<T: Serialize + DeserializeOwned>(example: &Value) {
    let parsed: T = serde_json::from_value(example.clone()).unwrap();
    assert_eq!(serde_json::to_value(parsed).unwrap(), *example);
}

#[test]
fn reference_checks_match_the_shared_contract() {
    let examples: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/reference-checks.json"
    ))
    .unwrap();
    round_trips::<ListChecksInput>(&examples["listInput"]);
    round_trips::<AnswerCheckInput>(&examples["answerInput"]);
    round_trips::<Vec<ReferenceCheck>>(&examples["result"]["Ok"]);
    round_trips::<Vec<CheckError>>(&examples["errors"]);
}

#[test]
fn a_request_with_pictures_matches_the_shared_contract() {
    let examples: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/jobs.json"
    ))
    .unwrap();
    round_trips::<StartJob>(&examples["picturesInput"]);
}
