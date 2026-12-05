use gameartcraft_core::jobs::{
    CancelJobInput, CandidateSlot, GenerationJob, GenerationJobView, JobError, RetrySlot, StartJob,
};
use serde_json::Value;

#[test]
fn job_view_matches_the_shared_contract_fixture() {
    let examples: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/jobs.json"
    ))
    .unwrap();
    let cancel: CancelJobInput = serde_json::from_value(examples["cancel"].clone()).unwrap();
    assert_eq!(serde_json::to_value(cancel).unwrap(), examples["cancel"]);
    let input: StartJob = serde_json::from_value(examples["input"].clone()).unwrap();
    let retry: RetrySlot = serde_json::from_value(examples["retryInput"].clone()).unwrap();
    assert_eq!(serde_json::to_value(retry).unwrap(), examples["retryInput"]);
    let mut invalid = examples["retryInput"].clone();
    invalid["prompt"] = "changed".into();
    assert!(serde_json::from_value::<RetrySlot>(invalid).is_err());
    let view: GenerationJobView = serde_json::from_value(examples["job"].clone()).unwrap();
    let job = GenerationJob {
        id: view.id,
        request: input,
        slots: view
            .slots
            .iter()
            .map(|slot| CandidateSlot {
                id: slot.id,
                ordinal: slot.ordinal,
                attempts: slot.attempts.clone(),
            })
            .collect(),
    };
    assert_eq!(serde_json::to_value(job.view()).unwrap(), examples["job"]);
    for error in examples["errors"].as_array().unwrap() {
        let code: JobError = serde_json::from_value(error.clone()).unwrap();
        assert_eq!(serde_json::to_value(code).unwrap(), *error);
    }
}
