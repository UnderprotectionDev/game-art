use gameartcraft_core::{
    animations::{
        ClipPreset,
        clip_editor::{
            ApproveAs, ApproveClipInput, ClipAction, ClipError, ClipTarget, OpenClipInput,
        },
    },
    assets::{Approval, ApprovalInput, ProjectAssetsInput, approve, import_png},
    generation::ArtType,
    jobs::{
        AttemptRequest, GenerationProvider, JobError, ProviderEvent, SlotStatus, StartJob,
        TerminalOutcome,
    },
    library::{GalleryPreviewInput, Library},
    styles::{self, SavePaletteInput, SaveStyleProfileInput},
};
use image::{Rgba, RgbaImage};
use serde_json::{Value, json};
use std::{
    fs,
    sync::{
        Arc, Mutex,
        atomic::{AtomicUsize, Ordering},
        mpsc,
    },
    time::Duration,
};
use uuid::Uuid;

mod support;
use support::{JUMP, Provider, Studio, png, sheet};

struct RecordingProvider {
    provider: Provider,
    received: Mutex<Vec<Submission>>,
    limit: AtomicUsize,
}

struct Submission {
    prompt: String,
    pictures: Vec<Vec<u8>>,
}

impl GenerationProvider for RecordingProvider {
    fn reference_limit(&self) -> usize {
        self.limit.load(Ordering::SeqCst)
    }

    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        self.received.lock().unwrap().push(Submission {
            prompt: request.provider_prompt(),
            pictures: request
                .attached_pngs()
                .into_iter()
                .map(<[u8]>::to_vec)
                .collect(),
        });
        self.provider.generate(request, observe)
    }
}

fn example() -> Value {
    serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/animation-reskin.json"
    ))
    .unwrap()
}

#[test]
fn reskin_contract_round_trips_explicit_choices_and_pinned_revision() {
    let fixture = example();
    let mut request = fixture["request"].clone();
    for send in ["both", "character", "motion"] {
        request["motion"]["clip"]["reskin"]["send"] = json!(send);
        let parsed: StartJob = serde_json::from_value(request.clone()).unwrap();
        assert_eq!(serde_json::to_value(parsed).unwrap(), request);
    }
    request["motion"]["clip"]["reskin"]
        .as_object_mut()
        .unwrap()
        .remove("send");
    assert!(serde_json::from_value::<StartJob>(request).is_err());
    let pinned: OpenClipInput = serde_json::from_value(fixture["pinnedClip"].clone()).unwrap();
    assert_eq!(serde_json::to_value(pinned).unwrap(), fixture["pinnedClip"]);
}

fn goblin(studio: &Studio) -> (Approval, Vec<u8>) {
    let mut sprite = RgbaImage::new(64, 64);
    for y in 16..52 {
        for x in 21..43 {
            sprite.put_pixel(x, y, Rgba([82, 139, 54, 255]));
        }
    }
    let bytes = png(&sprite);
    let path = studio.root.path().join("goblin.png");
    fs::write(&path, &bytes).unwrap();
    let project_id = studio.project_id;
    let imported = import_png(&studio.projects, ProjectAssetsInput { project_id }, &path).unwrap();
    let approved = approve(
        &studio.projects,
        ApprovalInput {
            project_id,
            result_id: imported.result_id,
            expected_sha256: imported.sha256,
            name: Some("Goblin".into()),
            prepared: None,
            tags: vec![],
            correction_parent: None,
            operation_id: None,
        },
    )
    .unwrap();
    (approved, bytes)
}

#[test]
fn an_earlier_turn_leaves_a_queued_reskin_ready_to_choose_one_image() {
    struct HeldTurn {
        provider: Arc<RecordingProvider>,
        started: mpsc::Sender<()>,
        finished: Mutex<mpsc::Receiver<()>>,
    }

    impl GenerationProvider for HeldTurn {
        fn generate(
            &self,
            request: &AttemptRequest,
            observe: &mut dyn FnMut(ProviderEvent) -> bool,
        ) -> TerminalOutcome {
            self.started.send(()).unwrap();
            self.finished
                .lock()
                .unwrap()
                .recv_timeout(Duration::from_secs(10))
                .unwrap();
            self.provider.limit.store(1, Ordering::SeqCst);
            self.provider.generate(request, observe)
        }
    }

    let studio = Studio::new();
    let source = studio.clip(ClipPreset::Custom, 4, JUMP);
    let saved = studio.approve(
        &studio.open(source),
        ApproveAs::Asset {
            name: "Knight walk".into(),
        },
    );
    let ClipTarget::Asset { asset_id } = saved.target else {
        panic!("expected approved asset")
    };
    let (target, target_png) = goblin(&studio);
    let mut input = example()["request"].clone();
    input["projectId"] = json!(studio.project_id);
    input["referenceRevisionId"] = json!(target.revision_id);
    input["motion"]["clip"]["reskin"]["frame"]["assetId"] = json!(asset_id);
    input["motion"]["clip"]["reskin"]["frame"]["revisionId"] =
        json!(saved.base.revision.unwrap().revision_id);
    let folder = studio.root.path().join("provider");
    fs::write(folder.join("image.png"), sheet(&JUMP.map(Some))).unwrap();
    let provider = Arc::new(RecordingProvider {
        provider: Provider(folder),
        received: Mutex::default(),
        limit: AtomicUsize::new(2),
    });
    let (started, entered) = mpsc::channel();
    let (finish, finished) = mpsc::channel();
    let start = |input, provider: Arc<dyn GenerationProvider>| {
        studio
            .jobs
            .start(
                &studio.projects,
                serde_json::from_value(input).unwrap(),
                provider,
            )
            .unwrap()
    };
    let mut earlier = input.clone();
    earlier["requestId"] = json!(Uuid::new_v4());
    earlier["motion"]["clip"]["reskin"]["send"] = json!("motion");
    start(
        earlier,
        Arc::new(HeldTurn {
            provider: provider.clone(),
            started,
            finished: Mutex::new(finished),
        }),
    );
    entered.recv_timeout(Duration::from_secs(10)).unwrap();
    let queued = start(input.clone(), provider.clone());
    assert_eq!(queued.slots[0].status(), SlotStatus::Waiting);
    finish.send(()).unwrap();
    let wait = || {
        assert!(
            studio
                .jobs
                .wait_for_project(studio.project_id, Duration::from_secs(10))
        );
    };
    wait();
    assert_eq!(provider.received.lock().unwrap().len(), 1);
    let blocked = studio
        .jobs
        .list(&studio.projects)
        .unwrap()
        .into_iter()
        .find(|job| job.id == queued.id)
        .unwrap();
    assert_eq!(blocked.slots[0].status(), SlotStatus::Failed);
    let attempt = &blocked.slots[0].attempts[0];
    assert_eq!(
        attempt.terminal,
        Some(TerminalOutcome::ReferenceLimitExceeded)
    );
    assert!(attempt.turn_id.is_none());

    input["requestId"] = json!(Uuid::new_v4());
    input["motion"]["clip"]["reskin"]["send"] = json!("character");
    start(input, provider.clone());
    wait();
    let requests = provider.received.lock().unwrap();
    assert_eq!(requests.len(), 2);
    assert_eq!(requests[1].pictures, [target_png]);
}

#[test]
fn reopening_rejects_a_reskin_record_with_invalid_motion_settings() {
    let mut studio = Studio::new();
    let source = studio.clip(ClipPreset::Custom, 4, JUMP);
    let saved = studio.approve(
        &studio.open(source),
        ApproveAs::Asset {
            name: "Knight walk".into(),
        },
    );
    let ClipTarget::Asset { asset_id } = saved.target else {
        panic!("expected approved asset")
    };
    let (target, _) = goblin(&studio);
    let mut input = example()["request"].clone();
    input["projectId"] = json!(studio.project_id);
    input["referenceRevisionId"] = json!(target.revision_id);
    input["motion"]["clip"]["reskin"]["frame"]["assetId"] = json!(asset_id);
    input["motion"]["clip"]["reskin"]["frame"]["revisionId"] =
        json!(saved.base.revision.unwrap().revision_id);
    let folder = studio.root.path().join("provider");
    fs::write(folder.join("image.png"), sheet(&JUMP.map(Some))).unwrap();
    let job = studio
        .jobs
        .start(
            &studio.projects,
            serde_json::from_value(input).unwrap(),
            Arc::new(Provider(folder)),
        )
        .unwrap();
    assert!(
        studio
            .jobs
            .wait_for_project(studio.project_id, Duration::from_secs(10))
    );
    let job = studio
        .jobs
        .list(&studio.projects)
        .unwrap()
        .into_iter()
        .find(|listed| listed.id == job.id)
        .unwrap();
    let candidate = job.slots[0].attempts[0].candidate.as_ref().unwrap();
    let path = studio.folder().join(&candidate.record_path);
    let valid: Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
    let step =
        valid["generation"]["requestedSettings"]["motion"]["clip"]["reskin"]["frame"].clone();
    for (pointer, value) in [
        ("/reskin/frame/frame", json!(0)),
        ("/reskin/frame/frame", json!(255)),
        ("/frames", json!(5)),
        ("/preset", json!("walk")),
        ("/step", step),
    ] {
        let mut damaged = valid.clone();
        let clip = &mut damaged["generation"]["requestedSettings"]["motion"]["clip"];
        if pointer == "/step" {
            clip["step"] = value;
        } else {
            *clip.pointer_mut(pointer).unwrap() = value;
        }
        fs::write(&path, serde_json::to_vec(&damaged).unwrap()).unwrap();
        studio.reopen();
        let project = studio.projects.current().unwrap();
        assert!(
            project
                .damaged_records
                .iter()
                .any(|entry| entry.record_path == candidate.record_path),
            "{pointer}"
        );
    }
}

#[test]
fn reskin_sends_the_selected_approved_playback_frame_and_opens_a_new_clip() {
    let fixture = example();
    let studio = Studio::new();
    let source = studio.clip(ClipPreset::Custom, 4, JUMP);
    studio.edit(
        source,
        ClipAction::SetHidden {
            frame: 1,
            hidden: true,
        },
    );
    let edited = studio.edit(source, ClipAction::Move { frame: 4, to: 1 });
    let saved = studio.approve(
        &edited,
        ApproveAs::Asset {
            name: "Knight walk".into(),
        },
    );
    let ClipTarget::Asset { asset_id } = saved.target else {
        panic!("expected approved asset")
    };
    let revision = saved.base.revision.unwrap().revision_id;
    let changed = studio.edit(
        saved.target,
        ClipAction::SetDuration {
            frame: 2,
            duration_ms: 190,
        },
    );
    let newer = studio.approve(&changed, ApproveAs::Revision);
    assert_ne!(newer.base.revision.unwrap().revision_id, revision);
    let editor = studio
        .jobs
        .clip_editor(&studio.projects, studio.project_id)
        .unwrap();
    let opened = editor.open_revision(saved.target, revision).unwrap();
    assert_eq!(opened.document.base, saved.base);
    assert_eq!(opened.document.edit, saved.base);
    let frame = opened
        .document
        .base
        .frames
        .iter()
        .filter(|frame| !frame.hidden)
        .nth(1)
        .unwrap();
    assert_eq!(frame.id, 2);
    assert_ne!(frame.picture, opened.document.base.frames[1].picture);
    let frame_png = &opened.pictures[&frame.picture];

    let (target, target_png) = goblin(&studio);
    let mut input = fixture["request"].clone();
    input["projectId"] = json!(studio.project_id);
    input["referenceRevisionId"] = json!(target.revision_id);
    input["motion"]["clip"]["reskin"]["frame"]["assetId"] = json!(asset_id);
    input["motion"]["clip"]["reskin"]["frame"]["revisionId"] = json!(revision);

    let folder = studio.root.path().join("provider");
    fs::write(folder.join("image.png"), sheet(&JUMP.map(Some))).unwrap();
    let provider = Arc::new(RecordingProvider {
        provider: Provider(folder.clone()),
        received: Mutex::default(),
        limit: AtomicUsize::new(2),
    });
    let mut missing = input.clone();
    missing["motion"]["clip"]["reskin"]["frame"]["revisionId"] = json!(Uuid::new_v4());
    let mut out_of_range = input.clone();
    out_of_range["motion"]["clip"]["reskin"]["frame"]["frame"] = json!(4);
    let mut same_character = input.clone();
    same_character["referenceRevisionId"] = json!(saved.origin.reference_revision_id);
    for invalid in [missing, out_of_range, same_character] {
        assert_eq!(
            studio.jobs.start(
                &studio.projects,
                serde_json::from_value(invalid).unwrap(),
                provider.clone(),
            ),
            Err(JobError::InvalidRequest)
        );
    }
    assert!(provider.received.lock().unwrap().is_empty());
    let palette = styles::save_palette(
        &studio.projects,
        SavePaletteInput {
            editing_id: None,
            project_id: studio.project_id,
            name: "Forest".into(),
            colors: vec!["#528B36".into(), "#1D3033".into()],
        },
    )
    .unwrap();
    let profile = styles::save_style_profile(
        &studio.projects,
        SaveStyleProfileInput {
            editing_id: None,
            project_id: studio.project_id,
            name: "Forest sprites".into(),
            rules: "Use crisp silhouettes.".into(),
            art_type: ArtType::PixelArt,
            palette_id: Some(palette.id),
            palette_lock: true,
            reference_revision_id: saved.origin.reference_revision_id,
            reference_names: None,
        },
    )
    .unwrap();
    input["styleProfileId"] = json!(profile.id);
    let mut ordinary = input.clone();
    ordinary["motion"] = json!("custom");
    assert_eq!(
        studio.jobs.start(
            &studio.projects,
            serde_json::from_value(ordinary).unwrap(),
            provider.clone(),
        ),
        Err(JobError::InvalidRequest)
    );
    let job = studio
        .jobs
        .start(
            &studio.projects,
            serde_json::from_value(input.clone()).unwrap(),
            provider.clone(),
        )
        .unwrap();
    assert!(
        studio
            .jobs
            .wait_for_project(studio.project_id, Duration::from_secs(10))
    );

    let requests = provider.received.lock().unwrap();
    assert_eq!(requests.len(), 1);
    assert_eq!(
        requests[0].pictures,
        [&target_png, frame_png].map(Vec::clone)
    );
    assert!(
        requests[0]
            .prompt
            .contains("Take four even steps with a low crouch.")
    );
    assert!(requests[0].prompt.contains("Use crisp silhouettes."));
    assert!(
        requests[0]
            .prompt
            .contains("Palette: Forest (#528B36, #1D3033)")
    );
    drop(requests);
    let job = studio
        .jobs
        .list(&studio.projects)
        .unwrap()
        .into_iter()
        .find(|saved| saved.id == job.id)
        .unwrap();
    let slot = &job.slots[0];
    assert_eq!(slot.status(), SlotStatus::Succeeded);
    let direction = job.art_direction.as_ref().unwrap();
    assert_eq!(direction.profile.as_ref().unwrap().id, profile.id);
    assert_eq!(direction.palette.as_ref(), Some(&palette));
    let result = slot.attempts[0].candidate.as_ref().unwrap();
    let log = Library::new(studio.root.path())
        .record(
            &studio.projects,
            GalleryPreviewInput {
                project_id: studio.project_id,
                result_id: result.result_id,
            },
        )
        .unwrap()
        .generation
        .unwrap();
    let sent = log.sent_references.unwrap();
    assert_eq!(sent[0].role, "character");
    assert_eq!(sent[0].revision_id, Some(target.revision_id));
    assert_eq!(sent[0].source_version, target.revision_id.to_string());
    assert_eq!(sent[0].sha256, target.revision.sha256);
    assert_eq!(sent[1].role, "motion");
    assert_eq!(sent[1].revision_id, Some(revision));
    assert_eq!(sent[1].source_version, revision.to_string());
    assert_eq!(sent[1].sha256, frame.picture);
    let clip = studio.open(ClipTarget::Candidate {
        job_id: job.id,
        result_id: result.result_id,
    });
    assert_eq!(clip.origin.reference_revision_id, Some(target.revision_id));
    assert_eq!(clip.edit.frames.len(), 6);

    let mut approval = json!({
        "projectId": studio.project_id,
        "target": clip.target,
        "version": clip.version,
        "as": { "kind": "asset", "name": "Goblin walk" },
        "operationId": Uuid::new_v4()
    });
    let check = |input| editor.approve(serde_json::from_value::<ApproveClipInput>(input).unwrap());
    let error: ClipError = serde_json::from_value(fixture["approvalError"].clone()).unwrap();
    assert_eq!(check(approval.clone()).unwrap_err(), error);
    approval["reskinReview"] = fixture["review"].clone();
    approval["reskinReview"]["motionApproved"] = json!(false);
    assert_eq!(check(approval.clone()).unwrap_err(), error);
    approval["reskinReview"]["motionApproved"] = json!(true);
    approval["reskinReview"]["identityApproved"] = json!(false);
    assert_eq!(check(approval.clone()).unwrap_err(), error);
    approval["reskinReview"]["identityApproved"] = json!(true);
    assert!(check(approval).unwrap().base.revision.is_some());

    let single = Arc::new(RecordingProvider {
        provider: Provider(folder),
        received: Mutex::default(),
        limit: AtomicUsize::new(1),
    });
    let start = |input| {
        studio.jobs.start(
            &studio.projects,
            serde_json::from_value::<StartJob>(input).unwrap(),
            single.clone(),
        )
    };
    input["requestId"] = json!(Uuid::new_v4());
    assert_eq!(
        start(input.clone()).unwrap_err(),
        JobError::ReferenceLimitExceeded
    );
    assert!(single.received.lock().unwrap().is_empty());
    for (send, expected) in [("motion", frame_png), ("character", &target_png)] {
        input["requestId"] = json!(Uuid::new_v4());
        input["motion"]["clip"]["reskin"]["send"] = json!(send);
        let job = start(input.clone()).unwrap();
        assert!(
            studio
                .jobs
                .wait_for_project(studio.project_id, Duration::from_secs(10))
        );
        let requests = single.received.lock().unwrap();
        assert_eq!(
            &requests.last().unwrap().pictures,
            std::slice::from_ref(expected)
        );
        let saved = studio
            .jobs
            .list(&studio.projects)
            .unwrap()
            .into_iter()
            .find(|saved| saved.id == job.id)
            .unwrap();
        assert_eq!(saved.slots[0].status(), SlotStatus::Succeeded);
        let result = saved.slots[0].attempts[0].candidate.as_ref().unwrap();
        assert!(
            studio
                .try_open(ClipTarget::Candidate {
                    job_id: job.id,
                    result_id: result.result_id
                })
                .is_ok()
        );
    }
    assert_eq!(single.received.lock().unwrap().len(), 2);
}
