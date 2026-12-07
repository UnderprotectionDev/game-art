#![cfg(unix)]

use gameartcraft_core::{
    jobs::{
        AttemptRequest, GenerationProvider, JobError, Jobs, ProviderEvent, SlotStatus, StartJob,
        TerminalOutcome,
    },
    projects::Projects,
};
use serde_json::{Value, json};
use std::{
    fs,
    path::PathBuf,
    sync::Arc,
    thread,
    time::{Duration, Instant},
};
use uuid::Uuid;

const KNIGHT: &[u8] = include_bytes!("fixtures/approved-knight/assets/knight/revision.png");
const RECORD: &[u8] =
    include_bytes!("fixtures/approved-knight/assets/knight/revision.generation.json");
const HASH: &str = "df3c2d652594b5c0cc3756a99cd20c101a859483fd5881abf5ea04ebcc515d46";
const REVISION: &str = "ad5076db-896d-45ba-aa7d-8cf6c54c1f83";
const ASSET: &str = "81ca6336-3809-4716-a15d-1eaa75f5fe6b";
const SOURCE: &str = "b85a670f-ae81-4c1d-99e9-51fe8ea47abc";

struct Provider(PathBuf);
impl GenerationProvider for Provider {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        let reference = request.reference.as_ref().expect("resolved Revision");
        assert_eq!(reference.bytes, KNIGHT);
        assert_eq!(reference.identity.sha256, HASH);
        observe(ProviderEvent::Bound {
            thread_id: "thread".into(),
            turn_id: "turn".into(),
            artifact_root: self.0.clone(),
            binary_version: "fixture".into(),
        });
        observe(ProviderEvent::ImageStarted {
            thread_id: "thread".into(),
            turn_id: "turn".into(),
            tool_id: "image".into(),
        });
        assert!(observe(ProviderEvent::ImageCompleted {
            thread_id: "thread".into(),
            turn_id: "turn".into(),
            tool_id: "image".into(),
            path: self.0.join("image.png"),
            observed_input_images: Some(vec![gameartcraft_core::jobs::ObservedInputImage {
                sha256: HASH.into(),
                matches_sent_reference: true
            }]),
        }));
        TerminalOutcome::Completed
    }
}

#[test]
fn approved_revision_is_pinned_and_new_candidate_has_independent_lineage() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    let knight = folder.join("assets/knight");
    fs::create_dir_all(&knight).unwrap();
    fs::write(
        folder.join("gameartcraft.json"),
        include_bytes!("fixtures/approved-knight/gameartcraft.json"),
    )
    .unwrap();
    fs::write(knight.join("revision.png"), KNIGHT).unwrap();
    fs::write(knight.join("revision.generation.json"), RECORD).unwrap();
    let mut projects = Projects::default();
    let project = projects.open(&folder).unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let artifact = root.path().join("provider");
    fs::create_dir(&artifact).unwrap();
    fs::write(
        artifact.join("image.png"),
        include_bytes!("fixtures/populated-project/assets/knight/source.png"),
    )
    .unwrap();
    let provider = Arc::new(Provider(artifact));
    let input = StartJob {
        project_id: project.id,
        request_id: Uuid::new_v4(),
        prompt: "Raise the sword overhead".into(),
        settings: Some(Default::default()),
        candidate_count: 1,
        reference_revision_id: Some(REVISION.parse().unwrap()),
    };
    let mut invalid = input.clone();
    invalid.reference_revision_id = Some(Uuid::new_v4());
    assert_eq!(
        jobs.start(&projects, invalid, provider.clone()),
        Err(JobError::InvalidRequest)
    );
    assert_eq!(
        projects
            .reference_preview(project.id, REVISION.parse().unwrap())
            .unwrap(),
        KNIGHT
    );
    fs::write(knight.join("revision.png"), b"changed").unwrap();
    assert_eq!(
        jobs.start(&projects, input.clone(), provider.clone()),
        Err(JobError::InvalidRequest)
    );
    assert!(jobs.list(&projects).unwrap().is_empty());
    fs::write(knight.join("revision.png"), KNIGHT).unwrap();
    let job = jobs.start(&projects, input, provider).unwrap();
    let deadline = Instant::now() + Duration::from_secs(5);
    let candidate = loop {
        let current = jobs.list(&projects).unwrap().remove(0);
        assert_eq!(current.id, job.id);
        if current.slots[0].status() == SlotStatus::Succeeded {
            break current.slots[0].attempts[0].candidate.clone().unwrap();
        }
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(10));
    };
    let record: Value =
        serde_json::from_slice(&fs::read(folder.join(candidate.record_path)).unwrap()).unwrap();
    assert_ne!(candidate.source_id.to_string(), SOURCE);
    assert!(record["assetId"].is_null());
    assert!(record["revisionId"].is_null());
    let expected = json!({"role":"character","assetId":ASSET,"revisionId":REVISION,"sourceId":SOURCE,"sourceVersion":REVISION,"sha256":HASH});
    assert_eq!(record["generation"]["references"], json!([expected]));
    assert_eq!(record["generation"]["sentReferences"], json!([expected]));
    assert_eq!(record["generation"]["usedReferences"], json!([expected]));
    assert_eq!(record["linkedSources"], json!([SOURCE]));
    assert_eq!(
        record["generation"]["observedInputImages"],
        json!([{"sha256": HASH, "matchesSentReference": true}])
    );
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );
    projects.open(&folder).unwrap();
    assert_eq!(
        jobs.list(&projects).unwrap()[0].slots[0].status(),
        SlotStatus::Succeeded
    );
    assert_eq!(fs::read(knight.join("revision.png")).unwrap(), KNIGHT);
    assert_eq!(
        fs::read(knight.join("revision.generation.json")).unwrap(),
        RECORD
    );
}
