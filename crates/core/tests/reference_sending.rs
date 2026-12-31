//! Pictures with a purpose each, from the request to the approval.
#![cfg(unix)]

use gameartcraft_core::{
    assets::{
        ApprovalError, ApprovalInput, Candidate, DiscardCandidatesInput, DiscardError,
        ProjectAssetsInput, approve, discard_candidates, import_png,
    },
    editing::{ApplyHdResizeInput, HdFit, apply_hd_resize},
    generation::{ArtType, GenerationSettings, Grid, TargetSize, providers::codex::Connection},
    jobs::{
        AttemptRequest, GenerationJob, GenerationProvider, JobError, Jobs, ProviderEvent,
        RetrySlot, SlotStatus, StartJob, TerminalOutcome,
    },
    library::{GalleryPreviewInput, Library},
    projects::Projects,
    references::{
        AnswerCheckInput, CheckAnswer, CheckError, JobReferences, PickedReference, ReferenceCheck,
        ReferencePurpose, prepare_checks,
    },
};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    fs,
    os::unix::fs::symlink,
    path::{Path, PathBuf},
    sync::{
        Arc,
        atomic::{AtomicUsize, Ordering},
    },
    time::{Duration, Instant},
};
use uuid::Uuid;

const KNIGHT: &[u8] = include_bytes!("fixtures/approved-knight/assets/knight/revision.png");
const POSE: &[u8] = include_bytes!("fixtures/target-review/sword-tip-kept.png");
const STYLE: &[u8] = include_bytes!("fixtures/terrain-art/grass.png");
const ANSWER: &[u8] = include_bytes!("fixtures/target-review/sword-tip-lost.png");

use ReferencePurpose::{Character, Pose, Style};

fn sha(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

fn picked(result_id: Uuid, purpose: ReferencePurpose) -> PickedReference {
    PickedReference {
        result_id,
        purpose,
        expected_sha256: None,
    }
}

/// A Project with an approved knight and two imported pictures, connected to
/// the fake App-server.
struct Studio {
    root: tempfile::TempDir,
    projects: Projects,
    jobs: Jobs,
    connection: Connection,
    project_id: Uuid,
    /// The approved knight's result, Asset and Revision.
    knight: (Uuid, Uuid, Uuid),
    pose: Candidate,
    style: Candidate,
}

impl Studio {
    fn new() -> Self {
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
        fs::write(
            knight.join("revision.generation.json"),
            include_bytes!("fixtures/approved-knight/assets/knight/revision.generation.json"),
        )
        .unwrap();
        let home = root.path().join("codex-home");
        fs::create_dir(&home).unwrap();
        fs::write(home.join("source.png"), ANSWER).unwrap();
        fs::write(
            home.join("codex.body"),
            include_str!("fixtures/codex-server.sh"),
        )
        .unwrap();
        symlink(
            Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/codex-script"),
            home.join("codex"),
        )
        .unwrap();
        let mut projects = Projects::default();
        let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
        let project = jobs.open_project(&mut projects, &folder).unwrap();
        let entry = &project.generation_records[0];
        let revision = entry.approved_revision.as_ref().unwrap();
        let import = |name: &str, bytes: &[u8]| {
            let path = root.path().join(name);
            fs::write(&path, bytes).unwrap();
            let scope = ProjectAssetsInput {
                project_id: project.id,
            };
            import_png(&projects, scope, &path).unwrap()
        };
        let studio = Self {
            pose: import("pose.png", POSE),
            style: import("style.png", STYLE),
            knight: (entry.result_id, revision.asset_id, revision.revision_id),
            project_id: project.id,
            connection: Connection::default(),
            root,
            projects,
            jobs,
        };
        studio.diagnose();
        studio
    }

    fn diagnose(&self) {
        self.connection.diagnose(Some(&self.home("codex"))).unwrap();
    }

    fn home(&self, name: &str) -> PathBuf {
        self.root.path().join("codex-home").join(name)
    }

    fn file(&self, path: &Path) -> PathBuf {
        self.root.path().join("project").join(path)
    }

    fn submissions(&self) -> usize {
        fs::read_to_string(self.home("submissions")).map_or(0, |turns| turns.lines().count())
    }

    /// The exact files the fake App-server read for one turn.
    fn received(&self, turn: usize) -> Vec<Vec<u8>> {
        (1..)
            .map_while(|image| fs::read(self.home(&format!("turn-{turn}-image-{image}.png"))).ok())
            .collect()
    }

    fn request(&self, sent: &[PickedReference], kept: &[PickedReference]) -> StartJob {
        StartJob {
            project_id: self.project_id,
            request_id: Uuid::new_v4(),
            prompt: "The knight thrusts his sword".into(),
            candidate_count: 1,
            settings: Some(GenerationSettings {
                art_type: ArtType::Hd,
                target_size: None,
                grid: Grid::None,
                transparent_background: false,
            }),
            reference_revision_id: None,
            view: None,
            references: Some(JobReferences {
                sent: sent.to_vec(),
                kept: kept.to_vec(),
            }),
            motion: None,
            ui_kit: None,
            vfx: None,
            tileset: None,
            edit_revision_id: None,
            style_profile_id: None,
            palette_id: None,
            palette_lock: false,
        }
    }

    fn both(&self) -> [PickedReference; 2] {
        [
            picked(self.knight.0, Character),
            picked(self.pose.result_id, Pose),
        ]
    }

    fn start(&self, input: StartJob) -> Result<GenerationJob, JobError> {
        self.jobs
            .start_with_provider(&self.projects, input, || self.connection.provider())
    }

    fn job(&self, id: Uuid) -> GenerationJob {
        let jobs = self.jobs.list(&self.projects).unwrap();
        jobs.into_iter().find(|job| job.id == id).unwrap()
    }

    fn drain(&self) {
        assert!(
            self.jobs
                .wait_for_project(self.project_id, Duration::from_secs(20))
        );
    }

    fn run(&self, input: StartJob) -> GenerationJob {
        let id = self.start(input).unwrap().id;
        self.drain();
        self.job(id)
    }

    fn try_retry(&self, job: &GenerationJob) -> Result<GenerationJob, JobError> {
        let slot = &job.slots[0];
        self.jobs.retry(
            &self.projects,
            RetrySlot {
                project_id: self.project_id,
                job_id: job.id,
                slot_id: slot.id,
                attempt_id: slot.attempts.last().unwrap().id,
            },
            self.connection.provider().unwrap(),
        )
    }

    fn retry(&self, job: &GenerationJob) -> GenerationJob {
        self.try_retry(job).unwrap();
        self.drain();
        self.job(job.id)
    }

    fn record(&self, job: &GenerationJob) -> Value {
        serde_json::from_slice(&fs::read(self.file(&candidate(job).record_path)).unwrap()).unwrap()
    }

    fn saved_pictures(&self) -> [String; 3] {
        [
            Path::new("assets/knight/revision.png"),
            &self.pose.image_path,
            &self.style.image_path,
        ]
        .map(|path| sha(&fs::read(self.file(path)).unwrap()))
    }

    /// Changes the saved snapshot while no Project is open, as a crash would
    /// leave it, and opens the Project with a new journal owner.
    fn reopen_with(&mut self, job: &GenerationJob, change: impl FnOnce(&mut Value)) {
        self.projects.close();
        let path = self.root.path().join("jobs.sqlite3");
        let mut snapshot = serde_json::to_value(job).unwrap();
        change(&mut snapshot);
        rusqlite::Connection::open(&path)
            .unwrap()
            .execute(
                "UPDATE jobs SET snapshot = ?1 WHERE job_id = ?2",
                [snapshot.to_string(), job.id.to_string()],
            )
            .unwrap();
        self.jobs = Jobs::new(&path).unwrap();
        let folder = self.root.path().join("project");
        self.jobs.open_project(&mut self.projects, &folder).unwrap();
    }

    fn checks(&self, result_id: Uuid) -> Vec<ReferenceCheck> {
        prepare_checks(&self.projects, self.project_id)
            .unwrap()
            .list(result_id)
            .unwrap()
    }

    fn answer(
        &self,
        result_id: Uuid,
        purpose: ReferencePurpose,
        answer: CheckAnswer,
    ) -> Result<Vec<ReferenceCheck>, CheckError> {
        prepare_checks(&self.projects, self.project_id)
            .unwrap()
            .answer(AnswerCheckInput {
                project_id: self.project_id,
                result_id,
                purpose,
                reference_result_id: self
                    .checks(result_id)
                    .into_iter()
                    .find(|check| check.purpose == purpose)
                    .map_or(Uuid::nil(), |check| check.result_id),
                answer,
            })
    }

    fn approve(&self, candidate: &Candidate) -> Result<(), ApprovalError> {
        let input = ApprovalInput {
            project_id: self.project_id,
            result_id: candidate.result_id,
            expected_sha256: candidate.sha256.clone(),
            prepared: None,
            correction_parent: None,
            name: Some("Knight thrust".into()),
            tags: vec![],
            operation_id: None,
        };
        approve(&self.projects, input).map(|_| ())
    }
}

fn candidate(job: &GenerationJob) -> &Candidate {
    let slot = &job.slots[0];
    assert_eq!(slot.status(), SlotStatus::Succeeded, "{job:?}");
    slot.attempts.last().unwrap().candidate.as_ref().unwrap()
}

#[test]
fn two_pictures_are_sent_in_order_and_recorded_with_role_version_and_sha() {
    let mut studio = Studio::new();
    fs::write(studio.home("report"), "all").unwrap();
    let before = studio.saved_pictures();
    let request = studio.request(&studio.both(), &[]);
    let job = studio.run(request.clone());
    assert_eq!(studio.submissions(), 1);
    assert_eq!(studio.received(1), [KNIGHT, POSE]);
    assert_eq!(studio.saved_pictures(), before);
    let thread: Value =
        serde_json::from_slice(&fs::read(studio.home("thread-request.json")).unwrap()).unwrap();
    assert!(
        thread["params"]["developerInstructions"]
            .as_str()
            .unwrap()
            .contains("num_last_images_to_include to 2")
    );

    let record = studio.record(&job);
    let (_, asset, revision) = studio.knight;
    let knight = json!({
        "role": "character", "assetId": asset, "revisionId": revision,
        "sourceId": record["linkedSources"][0], "sourceVersion": revision, "sha256": before[0],
    });
    let pose = json!({
        "role": "pose", "sourceId": studio.pose.source_id,
        "sourceVersion": studio.pose.result_id, "sha256": before[1],
    });
    let generation = &record["generation"];
    for field in ["references", "sentReferences", "usedReferences"] {
        assert_eq!(generation[field], json!([knight, pose]), "{field}");
    }
    assert_eq!(
        generation["requestedSettings"]["references"],
        json!(request.references)
    );
    assert_eq!(record["lineage"], json!([revision]));
    let prompt = generation["sentSettings"]["prompt"].as_str().unwrap();
    let character = prompt.find("Image 1 is the character").unwrap();
    assert!(character < prompt.find("Image 2 is the pose").unwrap());

    let shown = Library::new(studio.root.path())
        .record(
            &studio.projects,
            GalleryPreviewInput {
                project_id: studio.project_id,
                result_id: candidate(&job).result_id,
            },
        )
        .unwrap()
        .generation
        .unwrap();
    let shown = serde_json::to_value(shown).unwrap();
    for field in ["sentReferences", "usedReferences"] {
        assert_eq!(shown[field][0]["resultId"], json!(studio.knight.0));
        assert_eq!(shown[field][1]["resultId"], json!(studio.pose.result_id));
    }

    studio.reopen_with(&job, |_| {});
    assert_eq!(studio.job(job.id), job);
}

#[test]
fn an_effect_sends_its_parts_as_one_named_file() {
    use gameartcraft_core::vfx::{VfxIntent, VfxKind, VfxPart, VfxPartRole};
    let studio = Studio::new();
    fs::write(studio.home("report"), "all").unwrap();
    let part = |picture: &Candidate, role| VfxPart {
        result_id: picture.result_id,
        role,
    };
    let mut request = studio.request(&[], &[]);
    request.references = None;
    request.settings = Some(GenerationSettings {
        target_size: Some(TargetSize {
            width: 64,
            height: 64,
        }),
        grid: Grid::None,
        ..GenerationSettings::default()
    });
    request.vfx = Some(VfxIntent {
        effect: VfxKind::Impact,
        plays: gameartcraft_core::animations::ClipPlays::Once,
        frames: 4,
        parts: vec![
            part(&studio.pose, VfxPartRole::Smoke),
            part(&studio.style, VfxPartRole::Glow),
        ],
    });
    let job = studio.run(request);
    let received = studio.received(1);
    let [picture] = received.as_slice() else {
        panic!("two parts are one file")
    };
    let turn = fs::read_to_string(studio.home("turn-1.json")).unwrap();
    assert!(turn.contains("/spell-parts.png\""), "{turn}");
    let generation = studio.record(&job)["generation"].clone();
    assert_eq!(
        generation["sentSettings"]["spellParts"]["sha256"],
        json!(sha(picture))
    );
    assert_eq!(generation["sentReferences"][0]["role"], "smoke");
    assert_eq!(generation["usedReferences"], generation["sentReferences"]);
}

#[test]
fn one_picture_is_sent_with_its_own_purpose() {
    let studio = Studio::new();
    let job = studio.run(studio.request(&[picked(studio.style.result_id, Style)], &[]));
    assert_eq!(studio.received(1), [STYLE]);
    let generation = studio.record(&job)["generation"].clone();
    assert_eq!(generation["references"][0]["role"], "style");
    let prompt = generation["sentSettings"]["prompt"].as_str().unwrap();
    assert!(prompt.contains("Image 1 is the style") && !prompt.contains("Image 2"));
    assert_eq!(studio.checks(candidate(&job).result_id), []);
    studio.approve(candidate(&job)).unwrap();
}

#[test]
fn refused_pictures_never_reach_the_provider() {
    let studio = Studio::new();
    let [knight, pose] = studio.both();
    let style = picked(studio.style.result_id, Style);
    let copy = {
        let scope = ProjectAssetsInput {
            project_id: studio.project_id,
        };
        import_png(
            &studio.projects,
            scope,
            &studio.root.path().join("pose.png"),
        )
        .unwrap()
    };
    let revision = Some(studio.knight.2);
    let refused = [
        (
            studio.request(&[knight.clone(), pose.clone(), style], &[]),
            JobError::ReferenceLimitExceeded,
        ),
        (
            studio.request(&[], std::slice::from_ref(&pose)),
            JobError::InvalidRequest,
        ),
        (
            studio.request(std::slice::from_ref(&pose), std::slice::from_ref(&pose)),
            JobError::InvalidRequest,
        ),
        (
            studio.request(&[pose.clone(), picked(copy.result_id, Style)], &[]),
            JobError::InvalidRequest,
        ),
        (
            studio.request(&[knight.clone(), picked(Uuid::new_v4(), Pose)], &[]),
            JobError::ArtifactUnavailable,
        ),
        (
            StartJob {
                reference_revision_id: revision,
                ..studio.request(std::slice::from_ref(&pose), &[])
            },
            JobError::InvalidRequest,
        ),
        (
            StartJob {
                edit_revision_id: revision,
                ..studio.request(std::slice::from_ref(&pose), &[])
            },
            JobError::InvalidRequest,
        ),
    ];
    for (input, error) in refused {
        assert_eq!(studio.start(input), Err(error));
    }
    fs::write(studio.file(&studio.pose.image_path), STYLE).unwrap();
    assert_eq!(
        studio.start(studio.request(&[knight, pose], &[])),
        Err(JobError::ArtifactUnavailable)
    );
    assert!(studio.jobs.list(&studio.projects).unwrap().is_empty());
    assert_eq!(studio.submissions(), 0);
}

#[test]
fn a_report_confirms_only_the_images_it_names() {
    // What Codex reports and the roles it confirms.
    for (report, used) in [
        (None, Value::Null),
        (Some("none"), json!([])),
        (Some("unknown"), Value::Null),
        (Some("all"), json!(["character", "pose"])),
        (Some("some"), json!(["character"])),
    ] {
        let mut studio = Studio::new();
        if let Some(report) = report {
            fs::write(studio.home("report"), report).unwrap();
        }
        let job = studio.run(studio.request(&studio.both(), &[]));
        let generation = studio.record(&job)["generation"].clone();
        let roles = generation["usedReferences"].as_array().map(|references| {
            let roles = references.iter().map(|reference| &reference["role"]);
            roles.collect::<Vec<_>>()
        });
        assert_eq!(json!(roles), used, "{report:?}");
        assert_eq!(generation["sentReferences"].as_array().unwrap().len(), 2);
        let diagnosis = serde_json::to_value(studio.connection.current()).unwrap();
        assert!(diagnosis.get("referenceLimit").is_none());
        studio.reopen_with(&job, |_| {});
        assert_eq!(studio.job(job.id), job, "{report:?}");
    }
}

#[test]
fn a_lower_limit_on_a_fresh_provider_process_fails_the_job_without_submission() {
    let mut studio = Studio::new();
    fs::write(studio.home("reference-limit"), "1").unwrap();
    let picks = studio.both();
    let job = studio.start(studio.request(&picks, &[])).unwrap();
    studio.drain();
    assert_eq!(studio.submissions(), 0);
    let failed = studio.job(job.id);
    let view = failed.view();
    assert_eq!(view.slots[0].status, SlotStatus::Failed);
    assert!(!view.can_cancel);
    assert!(!view.slots[0].retry_eligible);
    assert_eq!(failed.request, job.request);
    assert_eq!(
        serde_json::to_value(&view.slots[0].attempts[0]).unwrap()["terminal"],
        "referenceLimitExceeded"
    );
    assert_eq!(view.slots[0].attempts[0].turn_id, None);
    assert_eq!(studio.try_retry(&failed), Err(JobError::RetryNotEligible));
    studio.reopen_with(&failed, |_| {});
    assert_eq!(studio.job(job.id), failed);
    assert_eq!(
        studio.connection.current().unwrap().reference_limit,
        Some(1)
    );
    assert_eq!(
        studio.start(studio.request(&picks, &[])),
        Err(JobError::ReferenceLimitExceeded)
    );
    studio.run(studio.request(&picks[..1], &picks[1..]));
    assert_eq!(studio.submissions(), 1);
    assert_eq!(studio.received(1), [KNIGHT]);
}

struct ProviderWithCapacity {
    server: Arc<dyn GenerationProvider>,
    limit: AtomicUsize,
}

impl GenerationProvider for ProviderWithCapacity {
    fn reference_limit(&self) -> usize {
        self.limit.load(Ordering::SeqCst)
    }

    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        self.server.generate(request, observe)
    }
}

#[test]
fn a_lower_limit_holds_waiting_slots_and_a_retry_that_was_already_queued() {
    let studio = Studio::new();
    let provider = Arc::new(ProviderWithCapacity {
        server: studio.connection.provider().unwrap(),
        limit: AtomicUsize::new(2),
    });
    let continue_waiting = || {
        studio
            .jobs
            .continue_after_limit(&studio.projects, studio.project_id, provider.clone())
    };
    fs::write(studio.home("rejection"), "-32600").unwrap();
    let failed = studio.run(studio.request(&studio.both(), &[]));
    fs::remove_file(studio.home("rejection")).unwrap();

    let hold = studio.home("hold-turn");
    fs::write(&hold, "").unwrap();
    let two = StartJob {
        candidate_count: 2,
        ..studio.request(&studio.both(), &[])
    };
    let job = studio
        .jobs
        .start(&studio.projects, two, provider.clone())
        .unwrap();
    let deadline = Instant::now() + Duration::from_secs(5);
    while studio.submissions() < 2 {
        assert!(Instant::now() < deadline);
        std::thread::sleep(Duration::from_millis(10));
    }
    let slot = &failed.slots[0];
    let retry = RetrySlot {
        project_id: studio.project_id,
        job_id: failed.id,
        slot_id: slot.id,
        attempt_id: slot.attempts[0].id,
    };
    studio
        .jobs
        .retry(&studio.projects, retry, provider.clone())
        .unwrap();
    provider.limit.store(1, Ordering::SeqCst);
    fs::remove_file(hold).unwrap();
    studio.drain();

    let statuses = |id| {
        studio
            .job(id)
            .slots
            .iter()
            .map(|slot| slot.status())
            .collect::<Vec<_>>()
    };
    assert_eq!(
        statuses(job.id),
        [SlotStatus::Succeeded, SlotStatus::Waiting]
    );
    assert_eq!(studio.job(failed.id).slots[0].attempts.len(), 1);
    assert_eq!(studio.submissions(), 2);
    let refused = JobError::ReferenceLimitExceeded;
    assert_eq!(continue_waiting().unwrap_err(), refused);
    assert_eq!(
        studio
            .jobs
            .retry(&studio.projects, retry, provider.clone())
            .unwrap_err(),
        refused
    );
    assert_eq!(
        studio.jobs.start(
            &studio.projects,
            studio.request(&studio.both(), &[]),
            provider.clone()
        ),
        Err(refused)
    );

    let [knight, pose] = studio.both();
    studio
        .jobs
        .start(
            &studio.projects,
            studio.request(&[knight], &[pose]),
            provider.clone(),
        )
        .unwrap();
    studio.drain();
    assert_eq!(studio.received(3), [KNIGHT]);

    provider.limit.store(2, Ordering::SeqCst);
    continue_waiting().unwrap();
    studio.drain();
    assert_eq!(statuses(job.id), [SlotStatus::Succeeded; 2]);
    assert_eq!(studio.received(4), [KNIGHT, POSE]);
}

#[test]
fn a_set_picture_with_a_different_hash_is_refused_before_submission() {
    let studio = Studio::new();
    let mut picture = picked(studio.knight.0, Character);
    picture.expected_sha256 = Some(sha(POSE));
    assert_eq!(
        studio.start(studio.request(&[picture], &[])),
        Err(JobError::ArtifactUnavailable)
    );
    assert_eq!(studio.submissions(), 0);
}

#[test]
fn approval_requires_an_answer_for_each_sent_picture_with_the_same_role() {
    let studio = Studio::new();
    let [knight, mut other] = studio.both();
    other.purpose = Character;
    let ids = [knight.result_id, other.result_id];
    let job = studio.run(studio.request(&[knight, other], &[]));
    let result = candidate(&job);
    let checks = studio.checks(result.result_id);
    assert_eq!(
        checks
            .iter()
            .map(|check| check.result_id)
            .collect::<Vec<_>>(),
        ids
    );
    let review = prepare_checks(&studio.projects, studio.project_id).unwrap();
    let answer = |reference_result_id| {
        review
            .answer(AnswerCheckInput {
                project_id: studio.project_id,
                result_id: result.result_id,
                purpose: Character,
                reference_result_id,
                answer: CheckAnswer::Yes,
            })
            .unwrap()
    };
    answer(ids[0]);
    assert_eq!(
        studio.approve(result),
        Err(ApprovalError::ReferenceCheckRequired)
    );
    answer(ids[1]);
    studio.approve(result).unwrap();
}

#[test]
fn restart_recovers_the_result_and_sends_waiting_slots_unchanged() {
    let mut studio = Studio::new();
    let job = studio.run(StartJob {
        candidate_count: 2,
        ..studio.request(&studio.both(), &[])
    });
    // The first slot's result was published but never journaled. The second
    // was never sent.
    studio.reopen_with(&job, |snapshot| {
        for field in ["candidate", "terminal"] {
            snapshot["slots"][0]["attempts"][0][field] = Value::Null;
        }
        snapshot["slots"][1]["attempts"] = json!([]);
    });
    let recovered = studio.job(job.id);
    assert_eq!(recovered.slots[0], job.slots[0]);
    assert_eq!(recovered.slots[1].status(), SlotStatus::Waiting);
    studio
        .jobs
        .continue_after_limit(
            &studio.projects,
            studio.project_id,
            studio.connection.provider().unwrap(),
        )
        .unwrap();
    studio.drain();
    assert_eq!(studio.received(3), [KNIGHT, POSE]);

    // A record with another role is not this job's evidence.
    let path = studio.file(&candidate(&job).record_path);
    let mut record = studio.record(&job);
    let generation = &mut record["generation"];
    for field in ["references", "sentReferences"] {
        generation[field][1]["role"] = json!("style");
    }
    generation["requestedSettings"]["references"]["sent"][1]["purpose"] = json!("style");
    fs::write(path, serde_json::to_vec(&record).unwrap()).unwrap();
    let finished = studio.job(job.id);
    studio.reopen_with(&finished, |_| {});
    let slots = studio.job(job.id).slots;
    assert!(slots[0].attempts[0].artifact_invalid && !slots[1].attempts[0].artifact_invalid);
}

#[test]
fn a_retry_sends_the_same_pictures_or_nothing() {
    let studio = Studio::new();
    fs::write(studio.home("rejection"), "-32600").unwrap();
    let failed = studio.run(studio.request(&studio.both(), &[]));
    assert_eq!(failed.slots[0].status(), SlotStatus::Failed);
    fs::remove_file(studio.home("rejection")).unwrap();

    let pose = studio.file(&studio.pose.image_path);
    fs::write(&pose, STYLE).unwrap();
    let tampered = studio.retry(&failed);
    assert_eq!(studio.submissions(), 1);
    assert_eq!(tampered.slots[0].status(), SlotStatus::Failed);
    assert!(tampered.slots[0].attempts[1].artifact_invalid);

    fs::write(&pose, POSE).unwrap();
    let finished = studio.retry(&tampered);
    assert_eq!(finished.slots[0].status(), SlotStatus::Succeeded);
    assert_eq!(finished.pictures, failed.pictures);
    assert_eq!(studio.received(2), [KNIGHT, POSE]);
}

#[test]
fn approval_waits_until_every_answer_of_the_source_is_yes() {
    let mut studio = Studio::new();
    let [knight, pose] = studio.both();
    // The pose stayed behind, so it is still compared.
    let job = studio.run(StartJob {
        candidate_count: 2,
        settings: Some(GenerationSettings {
            art_type: ArtType::Hd,
            target_size: Some(TargetSize {
                width: 64,
                height: 64,
            }),
            grid: Grid::None,
            transparent_background: false,
        }),
        ..studio.request(std::slice::from_ref(&knight), std::slice::from_ref(&pose))
    });
    let resized = |studio: &Studio, slot: usize| {
        let result_id = job.slots[slot].attempts[0]
            .candidate
            .as_ref()
            .unwrap()
            .result_id;
        let input = ApplyHdResizeInput {
            project_id: studio.project_id,
            result_id,
            target_size: None,
            fit: HdFit::Contain,
        };
        apply_hd_resize(&studio.projects, input).unwrap().candidate
    };
    let (first, second) = (resized(&studio, 0), resized(&studio, 1));
    let question = |item: &PickedReference, answer| ReferenceCheck {
        purpose: item.purpose,
        result_id: item.result_id,
        answer,
    };
    let (yes, no) = (CheckAnswer::Yes, CheckAnswer::No);
    let refused = Err(ApprovalError::ReferenceCheckRequired);
    assert_eq!(
        studio.checks(first.result_id),
        [question(&knight, None), question(&pose, None)]
    );
    assert_eq!(studio.approve(&first), refused);
    studio.answer(first.result_id, Character, yes).unwrap();
    assert_eq!(studio.approve(&first), refused);
    assert_eq!(
        studio.answer(first.result_id, Pose, no).unwrap(),
        [question(&knight, Some(yes)), question(&pose, Some(no))]
    );
    assert_eq!(studio.approve(&first), refused);
    assert_eq!(
        studio.answer(first.result_id, Style, yes),
        Err(CheckError::PictureUnavailable)
    );

    // The answer belongs to the Source: its first picture shares it, the other
    // Candidate does not, and it survives a restart.
    studio.answer(candidate(&job).result_id, Pose, yes).unwrap();
    studio.reopen_with(&job, |_| {});
    assert_eq!(
        studio.checks(first.result_id),
        [question(&knight, Some(yes)), question(&pose, Some(yes))]
    );
    assert_eq!(studio.approve(&second), refused);
    studio.approve(&first).unwrap();
}

#[test]
fn a_picture_a_job_used_or_kept_cannot_be_discarded() {
    let studio = Studio::new();
    studio.run(studio.request(
        &[picked(studio.pose.result_id, Pose)],
        &[picked(studio.style.result_id, Style)],
    ));
    for picture in [&studio.pose, &studio.style] {
        let input = DiscardCandidatesInput {
            project_id: studio.project_id,
            result_ids: vec![picture.result_id],
        };
        assert_eq!(
            discard_candidates(&studio.projects, input).unwrap_err(),
            DiscardError::InUse
        );
    }
}
