#![cfg(unix)]

use gameartcraft_core::{
    jobs::{
        AttemptRequest, GenerationProvider, JobError, Jobs, ProviderEvent, SlotStatus, StartJob,
        TerminalOutcome,
    },
    projects::{ProjectError, Projects},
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

struct Provider(PathBuf, bool);
impl GenerationProvider for Provider {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        if self.1 {
            let reference = request.reference.as_ref().expect("resolved Revision");
            let bytes = fs::read(self.0.join("reference.png")).unwrap();
            assert_eq!(reference.bytes, bytes);
        } else {
            assert!(request.reference.is_none());
        }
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
            observed_input_images: Some(
                request
                    .reference
                    .iter()
                    .map(|reference| gameartcraft_core::jobs::ObservedInputImage {
                        sha256: reference.identity.sha256.clone(),
                        matches_sent_reference: true
                    })
                    .collect()
            ),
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
    fs::write(artifact.join("reference.png"), KNIGHT).unwrap();
    let provider = Arc::new(Provider(artifact, true));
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
    fs::write(
        knight.join("revision.png"),
        include_bytes!("fixtures/populated-project/assets/knight/source.png"),
    )
    .unwrap();
    assert_eq!(
        projects.reference_preview(project.id, REVISION.parse().unwrap()),
        Err(ProjectError::RecordInvalid)
    );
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
    let expected = json!({"role":"reference","assetId":ASSET,"revisionId":REVISION,"sourceId":SOURCE,"sourceVersion":REVISION,"sha256":HASH});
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

#[test]
fn object_reference_uses_subject_neutral_generation_and_preserves_reference_evidence() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    let object = folder.join("assets/chest");
    fs::create_dir_all(&object).unwrap();
    fs::write(
        folder.join("gameartcraft.json"),
        include_bytes!("fixtures/approved-knight/gameartcraft.json"),
    )
    .unwrap();
    // Distinct fixture for an object: a small brown chest with a gold latch.
    let image = image::RgbaImage::from_fn(32, 32, |x, y| match (x, y) {
        (14..=17, 14..=17) => image::Rgba([230, 185, 20, 255]),
        (4..=27, 8..=23) => image::Rgba([120, 75, 30, 255]),
        _ => image::Rgba([0, 0, 0, 0]),
    });
    image.save(object.join("revision.png")).unwrap();
    let bytes = fs::read(object.join("revision.png")).unwrap();
    use sha2::{Digest, Sha256};
    let hash = Sha256::digest(&bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<String>();
    let mut revision: Value = serde_json::from_slice(RECORD).unwrap();
    revision["sourcePath"] = json!("assets/chest/revision.png");
    revision["imagePath"] = json!("assets/chest/revision.png");
    revision["sha256"] = json!(hash);
    revision["sourceSha256"] = json!(hash);
    fs::write(
        object.join("revision.generation.json"),
        serde_json::to_vec(&revision).unwrap(),
    )
    .unwrap();
    let mut projects = Projects::default();
    let project = projects.open(&folder).unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let artifact = root.path().join("provider");
    fs::create_dir(&artifact).unwrap();
    fs::write(artifact.join("reference.png"), &bytes).unwrap();
    fs::write(artifact.join("image.png"), KNIGHT).unwrap();
    let accepted = jobs
        .start(
            &projects,
            StartJob {
                project_id: project.id,
                request_id: Uuid::new_v4(),
                prompt: "Show the same chest with its lid open".into(),
                settings: Some(Default::default()),
                candidate_count: 1,
                reference_revision_id: Some(REVISION.parse().unwrap()),
            },
            Arc::new(Provider(artifact.clone(), true)),
        )
        .unwrap();
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));
    let saved = jobs.list(&projects).unwrap().remove(0);
    assert_eq!(saved.id, accepted.id);
    assert_eq!(saved.slots[0].status(), SlotStatus::Succeeded);
    let path = folder.join(
        &saved.slots[0].attempts[0]
            .candidate
            .as_ref()
            .unwrap()
            .record_path,
    );
    let record: Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
    let generation = &record["generation"];
    let prompt = generation["sentSettings"]["prompt"].as_str().unwrap();
    assert!(prompt.contains("Use the attached Reference"));
    assert!(prompt.contains("Show the same chest with its lid open"));
    assert!(!prompt.contains("character"));
    assert_eq!(generation["references"][0]["role"], "reference");
    assert_eq!(generation["usedReferences"], generation["references"]);
    assert_eq!(generation["references"][0]["sha256"], hash);
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );

    // Existing valid historical character records still reconcile without rewriting their identity.
    let mut legacy = record.clone();
    for field in ["references", "sentReferences", "usedReferences"] {
        legacy["generation"][field][0]["role"] = json!("character");
    }
    let legacy_bytes = serde_json::to_vec(&legacy).unwrap();
    fs::write(&path, &legacy_bytes).unwrap();
    projects.open(&folder).unwrap();
    assert_eq!(
        jobs.list(&projects).unwrap()[0].slots[0].status(),
        SlotStatus::Succeeded
    );
    assert_eq!(fs::read(&path).unwrap(), legacy_bytes);
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );

    // A matching usedReferences assertion must follow reported evidence.
    for observed in [
        Value::Null,
        json!([]),
        json!([{"sha256": hash, "matchesSentReference": false}]),
        json!([{"sha256": HASH, "matchesSentReference": true}]),
    ] {
        let mut contradictory = record.clone();
        contradictory["generation"]["observedInputImages"] = observed;
        fs::write(&path, serde_json::to_vec(&contradictory).unwrap()).unwrap();
        assert_eq!(projects.open(&folder), Err(ProjectError::RecordInvalid));
    }
    for used in [Value::Null, json!([])] {
        let mut contradictory = record.clone();
        contradictory["generation"]["usedReferences"] = used;
        fs::write(&path, serde_json::to_vec(&contradictory).unwrap()).unwrap();
        assert_eq!(projects.open(&folder), Err(ProjectError::RecordInvalid));
    }
    let mut contradictory = record.clone();
    let generation_fields = contradictory["generation"].as_object_mut().unwrap();
    generation_fields.remove("sentReferences");
    generation_fields.remove("observedInputImages");
    fs::write(&path, serde_json::to_vec(&contradictory).unwrap()).unwrap();
    assert_eq!(projects.open(&folder), Err(ProjectError::RecordInvalid));

    fs::write(&path, serde_json::to_vec(&record).unwrap()).unwrap();
    projects.open(&folder).unwrap();

    // A portable record can have valid evidence in isolation, yet contradict the job's text-only intent.
    let text = jobs
        .start(
            &projects,
            StartJob {
                project_id: project.id,
                request_id: Uuid::new_v4(),
                prompt: "A chest".into(),
                candidate_count: 1,
                settings: Some(Default::default()),
                reference_revision_id: None,
            },
            Arc::new(Provider(artifact, false)),
        )
        .unwrap();
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));
    let text_job = jobs
        .list(&projects)
        .unwrap()
        .into_iter()
        .find(|job| job.id == text.id)
        .unwrap();
    let text_path = folder.join(
        &text_job.slots[0].attempts[0]
            .candidate
            .as_ref()
            .unwrap()
            .record_path,
    );
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );
    let mut contradictory: Value = serde_json::from_slice(&fs::read(&text_path).unwrap()).unwrap();
    let mut legacy_text = contradictory.clone();
    let generation_fields = legacy_text["generation"].as_object_mut().unwrap();
    generation_fields.remove("sentReferences");
    generation_fields.remove("observedInputImages");
    let legacy_text_bytes = serde_json::to_vec(&legacy_text).unwrap();
    fs::write(&text_path, &legacy_text_bytes).unwrap();
    projects.open(&folder).unwrap();
    assert_eq!(jobs.list(&projects).unwrap().len(), 2);
    assert_eq!(fs::read(&text_path).unwrap(), legacy_text_bytes);
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );

    for field in [
        "references",
        "sentReferences",
        "usedReferences",
        "observedInputImages",
    ] {
        contradictory["generation"][field] = generation[field].clone();
    }
    fs::write(&text_path, serde_json::to_vec(&contradictory).unwrap()).unwrap();
    projects.open(&folder).unwrap();
    assert_eq!(jobs.list(&projects), Err(JobError::ArtifactUnavailable));
}
