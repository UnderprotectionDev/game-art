#![cfg(any(unix, windows))]
//! One character's clips by direction, from the request to the review.

#[path = "character_clips/clip_match.rs"]
mod clip_match;
mod support;
mod tileset_support;

use gameartcraft_core::{
    ActionId,
    animations::{
        ClipOptions, ClipPlays, ClipPreset, Motion, StepFrame,
        clip_editor::{
            ApproveAs, ApproveClipInput, ClipAction, ClipDocument, ClipError, ClipTarget,
            SpriteSheet, SpriteSheetInput,
        },
    },
    assets::{self, ApprovalInput},
    characters::{
        ActionClips, ApproveDirectionClipInput, ApproveViewInput, ApprovedClip, CameraAngle,
        CarriedItem, CharacterClips, CharacterViewsInput, ClipDirectionError, ClipMatch,
        ClipMatchInput, DirectionClip, Facing, Held, PendingClip, RejectDirectionClipInput,
        SaveClipMatchInput, SavedClipMatch, Side, ViewAnswers, ViewIntent, ViewPlan, ViewProblem,
        ViewRejection, prepare_characters,
    },
    editing::{self, ApplyPaletteRemapInput, PaletteRemapInput},
    generation::TargetSize,
    jobs::{
        AttemptRequest, GenerationJob, GenerationProvider, JobError, ProviderEvent, RetrySlot,
        SlotStatus, StartJob, TerminalOutcome,
    },
    styles::{self, SavePaletteInput},
};
use image::{RgbaImage, imageops};
use serde_json::Value;
use std::{
    collections::{BTreeMap, HashMap},
    fs,
    path::{Path, PathBuf},
    sync::{Arc, Mutex, mpsc},
    thread,
    time::{Duration, Instant},
};
use support::{Body, JUMP, KNIGHT, KNIGHT_ASSET, STILL, body, sheet};
use tileset_support::{KNIGHT_REVISION, decode, encode, result_id};
use uuid::Uuid;

const RING: [Facing; 8] = [
    Facing::N,
    Facing::Ne,
    Facing::E,
    Facing::Se,
    Facing::S,
    Facing::Sw,
    Facing::W,
    Facing::Nw,
];

fn plan() -> ViewPlan {
    ViewPlan {
        camera: CameraAngle::HighTopDown,
        equipment: vec![CarriedItem {
            item: "Sword".into(),
            held: Held::Hand,
            side: Side::Right,
        }],
    }
}

fn view(facing: Facing) -> ViewIntent {
    ViewIntent {
        character_asset_id: KNIGHT_ASSET,
        character_name: "Knight".into(),
        facing,
        plan: plan(),
    }
}

fn answers() -> ViewAnswers {
    ViewAnswers {
        facing: true,
        camera: true,
        equipment: vec![true],
    }
}

fn wrong_camera() -> ViewRejection {
    ViewRejection {
        reason: ViewProblem::Camera {},
        note: "Seen from the side".into(),
    }
}

/// Answers every request with one picture and keeps what it was asked.
struct Artist {
    folder: PathBuf,
    answer: Option<Vec<u8>>,
    terminal: TerminalOutcome,
    hold: Option<Mutex<mpsc::Receiver<()>>>,
    asked: Arc<Mutex<Vec<String>>>,
    /// The pictures of the last request.
    seen: Arc<Mutex<Vec<Vec<u8>>>>,
    limit: usize,
}

impl GenerationProvider for Artist {
    fn reference_limit(&self) -> usize {
        self.limit
    }

    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        observe(ProviderEvent::BeforeSubmission);
        self.asked.lock().unwrap().push(request.provider_prompt());
        *self.seen.lock().unwrap() = request
            .attached_pngs()
            .iter()
            .map(|png| png.to_vec())
            .collect();
        observe(ProviderEvent::Bound {
            thread_id: "thread".into(),
            turn_id: "turn".into(),
            artifact_root: self.folder.clone(),
            binary_version: "fixture".into(),
        });
        if let Some(hold) = &self.hold {
            hold.lock().unwrap().recv().unwrap();
        }
        if let Some(answer) = &self.answer {
            observe(ProviderEvent::ImageStarted {
                thread_id: "thread".into(),
                turn_id: "turn".into(),
                tool_id: "image".into(),
            });
            let path = self.folder.join(format!("{}.png", request.attempt_id));
            fs::write(&path, answer).unwrap();
            assert!(observe(ProviderEvent::ImageCompleted {
                thread_id: "thread".into(),
                turn_id: "turn".into(),
                tool_id: "image".into(),
                path,
                observed_input_images: None,
            }));
        }
        self.terminal
    }
}

/// A Project with the knight's approved views.
struct Set {
    studio: tileset_support::Studio,
    character: Uuid,
    views: HashMap<u8, Uuid>,
    asked: Arc<Mutex<Vec<String>>>,
    seen: Arc<Mutex<Vec<Vec<u8>>>>,
}

#[derive(Clone, Copy, Debug, PartialEq)]
struct Drawn {
    job_id: Uuid,
    result_id: Uuid,
}

impl Drawn {
    fn target(self) -> ClipTarget {
        ClipTarget::Candidate {
            job_id: self.job_id,
            result_id: self.result_id,
        }
    }
}

impl Set {
    fn new(facings: &[Facing]) -> Self {
        let mut set = Self {
            studio: tileset_support::Studio::new(),
            character: KNIGHT_ASSET,
            views: HashMap::new(),
            asked: Arc::default(),
            seen: Arc::default(),
        };
        for &facing in facings {
            set.approve_view(facing, KNIGHT_REVISION.parse().unwrap(), None);
        }
        set
    }

    fn approve_view(&mut self, facing: Facing, character: Uuid, palette_id: Option<Uuid>) {
        self.approve_picture(facing, character, palette_id, &decode(KNIGHT));
    }

    fn approve_picture(
        &mut self,
        facing: Facing,
        character: Uuid,
        palette_id: Option<Uuid>,
        picture: &RgbaImage,
    ) {
        let (width, height) = picture.dimensions();
        let picture = imageops::resize(picture, 256, 256, imageops::FilterType::Nearest);
        let mut input = self.walk(facing);
        input.motion = None;
        input.view = Some(self.view(facing));
        input.reference_revision_id = Some(character);
        input.palette_id = palette_id;
        input.settings.as_mut().unwrap().target_size = Some(TargetSize { width, height });
        let result_id = result_id(&self.studio.generate(input, vec![encode(&picture)]), 0);
        let characters =
            || prepare_characters(&self.studio.projects, self.studio.project_id).unwrap();
        let expected_sha256 = characters().preview(result_id).unwrap().metadata.sha256;
        let input = ApproveViewInput {
            project_id: self.studio.project_id,
            result_id,
            expected_sha256,
            answers: answers(),
        };
        let approval = characters()
            .approve(input, ActionId::new(), Some(&self.studio.jobs))
            .unwrap();
        self.views.insert(facing as u8, approval.revision_id);
    }

    fn walk(&self, facing: Facing) -> StartJob {
        self.action(facing, "Walk", ClipPreset::Walk, ClipPlays::Loop)
    }

    fn action(&self, facing: Facing, name: &str, preset: ClipPreset, plays: ClipPlays) -> StartJob {
        let mut input = self.studio.request(tileset_support::platform(
            gameartcraft_core::tilesets::PlatformSet::Hills,
        ));
        input.tileset = None;
        input.prompt = "Knight walk".into();
        input.settings.as_mut().unwrap().target_size = Some(TargetSize {
            width: 64,
            height: 64,
        });
        input.reference_revision_id = self.views.get(&(facing as u8)).copied();
        input.motion = Some(Motion::Clip(ClipOptions {
            preset,
            name: name.into(),
            frames: 4,
            plays,
            view: Some(self.view(facing)),
            step: None,
        }));
        input
    }

    fn view(&self, facing: Facing) -> ViewIntent {
        ViewIntent {
            character_asset_id: self.character,
            ..view(facing)
        }
    }

    fn artist(&self, answer: Option<Vec<u8>>, terminal: TerminalOutcome) -> Artist {
        Artist {
            folder: self.studio.root.path().join("provider"),
            answer,
            terminal,
            hold: None,
            asked: self.asked.clone(),
            seen: self.seen.clone(),
            limit: 2,
        }
    }

    fn start(&self, input: StartJob, artist: Artist) -> Result<GenerationJob, JobError> {
        let studio = &self.studio;
        studio.jobs.start(&studio.projects, input, Arc::new(artist))
    }

    fn wait(&self, job_id: Uuid, status: SlotStatus) -> GenerationJob {
        let deadline = Instant::now() + Duration::from_secs(20);
        loop {
            let jobs = self.studio.jobs.list(&self.studio.projects).unwrap();
            let job = jobs.into_iter().find(|job| job.id == job_id).unwrap();
            if job.slots[0].status() == status {
                return job;
            }
            assert!(Instant::now() < deadline, "{job:?}");
            thread::sleep(Duration::from_millis(5));
        }
    }

    fn draw(&self, input: StartJob, poses: [Body; 4]) -> Drawn {
        self.draw_sheet(input, sheet(&poses.map(Some)))
    }

    fn draw_sheet(&self, input: StartJob, answer: Vec<u8>) -> Drawn {
        let artist = self.artist(Some(answer), TerminalOutcome::Completed);
        let job_id = self.start(input, artist).unwrap().id;
        let job = self.wait(job_id, SlotStatus::Succeeded);
        // The queue lets a finished job go right after it saved the outcome.
        assert!(
            self.studio
                .jobs
                .wait_for_project(self.studio.project_id, Duration::from_secs(10))
        );
        Drawn {
            job_id,
            result_id: result_id(&job, 0),
        }
    }

    fn clips(&self) -> CharacterClips {
        prepare_characters(&self.studio.projects, self.studio.project_id)
            .unwrap()
            .clips(KNIGHT_ASSET)
            .unwrap()
    }

    fn only_action(&self) -> ActionClips {
        let [action] = self.clips().actions.try_into().unwrap();
        action
    }

    fn at(&self, facing: Facing) -> DirectionClip {
        let clips = self.only_action().clips;
        clips
            .into_iter()
            .find(|clip| clip.facing == facing)
            .unwrap()
    }

    fn open(&self, target: ClipTarget) -> ClipDocument {
        let studio = &self.studio;
        studio
            .jobs
            .clip_editor(&studio.projects, studio.project_id)
            .unwrap()
            .open(target)
            .unwrap()
            .document
    }

    fn edit(&self, target: ClipTarget, action: ClipAction) -> ClipDocument {
        let studio = &self.studio;
        studio
            .jobs
            .clip_editor(&studio.projects, studio.project_id)
            .unwrap()
            .edit(target, action)
            .unwrap()
    }

    fn editor_approve(
        &self,
        document: &ClipDocument,
        approve_as: ApproveAs,
    ) -> Result<ClipDocument, ClipError> {
        let studio = &self.studio;
        studio
            .jobs
            .clip_editor(&studio.projects, studio.project_id)?
            .approve(ApproveClipInput {
                project_id: studio.project_id,
                target: document.target,
                version: document.version,
                approve_as,
                operation_id: Uuid::new_v4(),
            })
    }

    fn approval(&self, drawn: Drawn) -> ApproveDirectionClipInput {
        ApproveDirectionClipInput {
            project_id: self.studio.project_id,
            job_id: drawn.job_id,
            result_id: drawn.result_id,
            version: self.open(drawn.target()).version,
            answers: answers(),
            operation_id: Uuid::new_v4(),
        }
    }

    fn try_approve(
        &self,
        input: ApproveDirectionClipInput,
    ) -> Result<ClipDocument, ClipDirectionError> {
        prepare_characters(&self.studio.projects, self.studio.project_id)
            .unwrap()
            .approve_clip(input, &self.studio.jobs)
    }

    fn approve(&self, drawn: Drawn) -> ClipDocument {
        self.try_approve(self.approval(drawn)).unwrap()
    }

    fn reject(
        &self,
        drawn: Drawn,
        rejection: ViewRejection,
    ) -> Result<ViewRejection, ClipDirectionError> {
        prepare_characters(&self.studio.projects, self.studio.project_id)
            .unwrap()
            .reject_clip(RejectDirectionClipInput {
                project_id: self.studio.project_id,
                job_id: drawn.job_id,
                result_id: drawn.result_id,
                rejection,
            })
    }

    fn sheet_of(&self, asset_id: Uuid, revision_id: Option<Uuid>) -> (SpriteSheet, Vec<u8>) {
        let studio = &self.studio;
        studio
            .jobs
            .clip_editor(&studio.projects, studio.project_id)
            .unwrap()
            .sprite_sheet(SpriteSheetInput {
                project_id: studio.project_id,
                asset_id,
                revision_id,
            })
            .unwrap()
    }

    fn requests(&self) -> usize {
        self.asked.lock().unwrap().len()
    }
}

fn files(folder: &Path) -> BTreeMap<PathBuf, Vec<u8>> {
    let mut found = BTreeMap::new();
    for entry in fs::read_dir(folder).unwrap() {
        let path = entry.unwrap().path();
        if path.is_dir() {
            found.append(&mut files(&path));
        } else {
            found.insert(path.clone(), fs::read(path).unwrap());
        }
    }
    found
}

fn asset_id(document: &ClipDocument) -> Uuid {
    match document.target {
        ClipTarget::Asset { asset_id } => asset_id,
        ClipTarget::Candidate { .. } => panic!("not approved"),
    }
}

#[test]
fn only_the_rejected_direction_of_eight_is_drawn_again() {
    let mut set = Set::new(&RING);
    let mut north_west = None;
    for facing in RING {
        let x = 20 + facing as u32;
        let drawn = set.draw(set.walk(facing), [body(x, 53); 4]);
        if facing == Facing::Nw {
            north_west = Some(drawn);
        } else {
            set.approve(drawn);
        }
    }
    let wrong = north_west.unwrap();
    assert_eq!(set.reject(wrong, wrong_camera()), Ok(wrong_camera()));

    let reviewed = set.only_action();
    assert_eq!(reviewed.action, "Walk");
    assert_eq!(
        (reviewed.plan.clone(), reviewed.ground_y),
        (plan(), Some(54))
    );
    assert_eq!((reviewed.target_size.width, &reviewed.palette), (64, &None));
    assert_eq!(
        reviewed
            .clips
            .iter()
            .map(|clip| (clip.facing, clip.approved.is_some()))
            .collect::<Vec<_>>(),
        RING.map(|facing| (facing, facing != Facing::Nw))
    );
    assert_eq!(
        reviewed.clips[7].pending,
        Some(PendingClip::Rejected {
            job_id: wrong.job_id,
            result_id: wrong.result_id,
            plan: plan(),
            rejection: Some(wrong_camera()),
        })
    );
    let before = files(&set.studio.folder());
    assert_eq!(set.requests(), 8);

    // The note goes into the words of the redo, as it does for a still view.
    let mut again = set.walk(Facing::Nw);
    again.prompt = format!("Knight walk. {}", wrong_camera().note);
    let redrawn = set.draw(again, STILL);
    assert_eq!(set.requests(), 9);
    let prompt = set.asked.lock().unwrap()[8].clone();
    for words in [
        "2 by 2 sprite sheet",
        "Camera: high above the character",
        "Facing: north-west. Only the character turns",
        "- Sword: in its own right hand. In this view the right hand is on the right of the image",
        "Do not mirror or flip",
        "Seen from the side",
    ] {
        assert!(prompt.contains(words), "{words}: {prompt}");
    }
    let approved = set.approve(redrawn);
    assert_eq!(approved.name, "Knight, north-west walk");

    let after = files(&set.studio.folder());
    for (path, bytes) in &before {
        assert_eq!(after.get(path), Some(bytes), "{}", path.display());
    }
    let done = set.only_action();
    assert_eq!(done.clips[..7], reviewed.clips[..7]);
    let finished = &done.clips[7];
    assert_eq!(finished.pending, None);
    assert_eq!(finished.approved.as_ref().unwrap().revision.number, 1);

    let all = set.clips();
    set.studio.lose_journal();
    assert_eq!(set.clips(), all);
    assert_eq!(set.requests(), 9);
}

#[test]
fn a_clip_request_follows_the_approved_view_of_its_facing() {
    let set = Set::new(&[Facing::N, Facing::E]);
    let answer = || set.artist(Some(sheet(&STILL.map(Some))), TerminalOutcome::Completed);
    let refused = |change: &dyn Fn(&mut StartJob)| {
        let mut input = set.walk(Facing::N);
        change(&mut input);
        assert_eq!(
            set.start(input, answer()).unwrap_err(),
            JobError::InvalidRequest
        );
        assert_eq!(set.requests(), 0);
    };
    fn options(input: &mut StartJob) -> &mut ViewIntent {
        match &mut input.motion {
            Some(Motion::Clip(options)) => options.view.as_mut().unwrap(),
            _ => panic!("not a clip"),
        }
    }
    let east = set.views[&(Facing::E as u8)];
    refused(&|input| input.reference_revision_id = Some(east));
    refused(&|input| input.reference_revision_id = Some(KNIGHT_REVISION.parse().unwrap()));
    refused(&|input| options(input).facing = Facing::S);
    refused(&|input| options(input).plan.camera = CameraAngle::Side);
    refused(&|input| options(input).plan.equipment.clear());
    refused(&|input| options(input).character_asset_id = Uuid::new_v4());

    // One request of a direction at a time, and its clip is decided first.
    let (release, hold) = mpsc::channel();
    let held = Artist {
        hold: Some(Mutex::new(hold)),
        ..answer()
    };
    let first = set.walk(Facing::N);
    let job = set.start(first.clone(), held).unwrap();
    let again = || set.start(set.walk(Facing::N), answer());
    assert_eq!(again().unwrap_err(), JobError::InvalidRequest);
    assert_eq!(set.start(first, answer()).unwrap().id, job.id);
    let run = set.action(Facing::N, "Run", ClipPreset::Walk, ClipPlays::Loop);
    let run = set.start(run, answer()).unwrap();
    release.send(()).unwrap();
    set.wait(job.id, SlotStatus::Succeeded);
    set.wait(run.id, SlotStatus::Succeeded);
    assert_eq!(again().unwrap_err(), JobError::InvalidRequest);
    assert_eq!(set.requests(), 2);
    assert_eq!(set.clips().actions.len(), 2);
}

fn with_step(mut input: StartJob, clip: &ApprovedClip, frame: u8) -> StartJob {
    let Some(Motion::Clip(options)) = &mut input.motion else {
        panic!("not a clip");
    };
    options.step = Some(StepFrame {
        asset_id: clip.asset_id,
        revision_id: clip.revision.revision_id,
        frame,
    });
    input
}

#[test]
fn a_direction_can_take_its_step_from_an_approved_neighbour() {
    let mut set = Set::new(&[Facing::N, Facing::Nw]);
    let jump = |set: &Set, facing| set.action(facing, "Jump", ClipPreset::Custom, ClipPlays::Once);
    let poses = [53, 47, 41, 35].map(|feet| body(26, feet));
    let north = set.draw(jump(&set, Facing::N), poses);
    set.approve(north);
    let north = set.at(Facing::N).approved.unwrap();
    let answer = || set.artist(Some(sheet(&STILL.map(Some))), TerminalOutcome::Completed);
    let refused = |input: StartJob| {
        assert_eq!(
            set.start(input, answer()).unwrap_err(),
            JobError::InvalidRequest
        );
    };
    refused(with_step(jump(&set, Facing::N), &north, 3));
    refused(with_step(jump(&set, Facing::Nw), &north, 0));
    refused(with_step(jump(&set, Facing::Nw), &north, 5));
    let run = set.action(Facing::Nw, "Run", ClipPreset::Walk, ClipPlays::Loop);
    refused(with_step(run, &north, 3));
    let single = Artist {
        limit: 1,
        ..answer()
    };
    assert_eq!(
        set.start(with_step(jump(&set, Facing::Nw), &north, 3), single)
            .unwrap_err(),
        JobError::ReferenceLimitExceeded
    );
    assert_eq!(set.requests(), 1);

    let failing = set.artist(None, TerminalOutcome::Failed);
    let job = set
        .start(with_step(jump(&set, Facing::Nw), &north, 3), failing)
        .unwrap();
    let failed = set.wait(job.id, SlotStatus::Failed);
    let slot = RetrySlot {
        project_id: set.studio.project_id,
        job_id: job.id,
        slot_id: failed.slots[0].id,
        attempt_id: failed.slots[0].attempts[0].id,
    };
    let studio = &set.studio;
    studio
        .jobs
        .retry(&studio.projects, slot, Arc::new(answer()))
        .unwrap();
    let done = set.wait(job.id, SlotStatus::Succeeded);

    // The step is the third frame as it was approved, and comes second.
    let seen = set.seen.lock().unwrap().clone();
    let saved = files(&set.studio.folder().join("clips"));
    assert_eq!(seen.len(), 2);
    let step: Vec<_> = saved
        .iter()
        .filter(|(_, bytes)| **bytes == seen[1])
        .map(|(path, _)| path.file_name().unwrap().to_str().unwrap())
        .collect();
    assert_eq!(step, ["pose-3.png"]);
    let prompt = set.asked.lock().unwrap().last().unwrap().clone();
    assert!(prompt.contains("Image 2 is one frame of the same action"));
    assert!(prompt.contains("the step only"));
    let candidate = done.slots[0].attempts[1].candidate.as_ref().unwrap();
    let record: Value = serde_json::from_slice(
        &fs::read(set.studio.folder().join(&candidate.record_path)).unwrap(),
    )
    .unwrap();
    let sent = record["generation"]["sentReferences"].as_array().unwrap();
    assert_eq!(sent.len(), 2);
    assert_eq!(sent[0]["role"], "reference");
    assert_eq!(sent[1]["role"], "pose");
    assert_eq!(
        sent[1]["revisionId"],
        north.revision.revision_id.to_string()
    );

    // Its record is checked again when the project opens, and it is reviewed
    // like any other clip.
    set.studio.reopen();
    set.wait(job.id, SlotStatus::Succeeded);
    set.approve(Drawn {
        job_id: job.id,
        result_id: candidate.result_id,
    });
    assert!(set.at(Facing::Nw).approved.is_some());
}

#[test]
fn a_retry_follows_the_rules_of_a_request() {
    let set = Set::new(&[Facing::N]);
    let failing = set.artist(None, TerminalOutcome::Failed);
    let job = set.start(set.walk(Facing::N), failing).unwrap();
    let job = set.wait(job.id, SlotStatus::Failed);
    let retry = || {
        let slot = RetrySlot {
            project_id: set.studio.project_id,
            job_id: job.id,
            slot_id: job.slots[0].id,
            attempt_id: job.slots[0].attempts[0].id,
        };
        let artist = set.artist(Some(sheet(&STILL.map(Some))), TerminalOutcome::Completed);
        let studio = &set.studio;
        studio.jobs.retry(&studio.projects, slot, Arc::new(artist))
    };
    let drawn = set.draw(set.walk(Facing::N), STILL);
    assert_eq!(retry().unwrap_err(), JobError::RetryNotEligible);
    set.approve(drawn);
    // An approved direction can be drawn again, also by a retry.
    retry().unwrap();
    set.wait(job.id, SlotStatus::Succeeded);
    assert_eq!(set.requests(), 3);
    let north = set.at(Facing::N);
    assert!(north.approved.is_some());
    assert!(
        matches!(north.pending, Some(PendingClip::InReview { job_id, .. }) if job_id == job.id)
    );
}

#[test]
fn an_approved_direction_drawn_again_becomes_its_next_revision() {
    let mut set = Set::new(&[Facing::Nw]);
    let first = set.draw(set.walk(Facing::Nw), STILL);
    let named = || ApproveAs::Asset {
        name: "Walk".into(),
    };
    // The editor alone cannot give a first approval.
    let unreviewed = set.open(first.target());
    assert_eq!(
        set.editor_approve(&unreviewed, named()),
        Err(ClipError::DirectionReviewRequired)
    );
    let r1 = set.approve(first);
    let asset = asset_id(&r1);
    let (r1_sheet, r1_png) = set.sheet_of(asset, None);
    // Local changes of the approved clip that nobody approved.
    let local = set.edit(r1.target, ClipAction::SetGround { y: 60 });

    let moved = [body(30, 50); 4];
    let second = set.draw(set.walk(Facing::Nw), moved);
    let both = set.at(Facing::Nw);
    assert_eq!(both.approved.as_ref().unwrap().asset_id, asset);
    assert_eq!(both.approved.as_ref().unwrap().revision.number, 1);
    assert!(matches!(
        both.pending,
        Some(PendingClip::InReview { result_id, replaces: None, .. })
            if result_id == second.result_id
    ));
    set.reject(second, wrong_camera()).unwrap();
    let both = set.at(Facing::Nw);
    assert!(both.approved.is_some());
    assert!(matches!(both.pending, Some(PendingClip::Rejected { .. })));

    let third = set.draw(set.walk(Facing::Nw), moved);
    let Some(PendingClip::InReview {
        replaces: Some(replaced),
        ..
    }) = set.at(Facing::Nw).pending
    else {
        panic!("the new clip must name the rejected one");
    };
    assert_eq!(replaced.result_id, second.result_id);
    assert_eq!(replaced.rejection, Some(wrong_camera()));
    let unreviewed = set.open(third.target());
    assert_eq!(
        unreviewed.direction.as_ref().unwrap().view,
        view(Facing::Nw)
    );
    assert_eq!(
        set.editor_approve(&unreviewed, named()),
        Err(ClipError::DirectionReviewRequired)
    );
    // An edit made before approval is part of what is approved.
    set.edit(
        third.target(),
        ClipAction::SetDuration {
            frame: 1,
            duration_ms: 160,
        },
    );
    let r2 = set.approve(third);
    assert_eq!((asset_id(&r2), r2.name.as_str()), (asset, r1.name.as_str()));
    assert_eq!(r2.base.revision.unwrap().number, 2);
    // A window that still shows the old edit can't pass as reviewed.
    assert!(r2.version > local.version);
    assert_eq!(r2.base.frames[0].duration_ms, 160);
    assert_eq!((r2.base.ground_y, &r2.changes), (51, &vec![]));
    assert_eq!(r2.origin.result_id, third.result_id);
    assert_eq!(r2.previous.as_ref().unwrap().revision.unwrap().number, 1);
    assert_eq!(set.at(Facing::Nw).pending, None);

    // Both generated clips now lead to their Asset, and R1 stays readable.
    assert_eq!(set.open(first.target()).target, r2.target);
    assert_eq!(set.open(third.target()).target, r2.target);
    let kept = set.sheet_of(asset, Some(r1_sheet.track.revision.unwrap().revision_id));
    assert_eq!(kept.1, r1_png);
    assert_eq!(kept.0.revisions.len(), 2);
    assert_eq!(
        set.reject(first, wrong_camera()),
        Err(ClipDirectionError::AlreadyApproved)
    );

    // Editing goes on, and a copy leaves the direction.
    let edited = set.edit(r2.target, ClipAction::SetGround { y: 58 });
    let r3 = set.editor_approve(&edited, ApproveAs::Revision).unwrap();
    assert_eq!(r3.base.revision.unwrap().number, 3);
    let edited = set.edit(r3.target, ClipAction::SetGround { y: 56 });
    let copy = set
        .editor_approve(
            &edited,
            ApproveAs::Asset {
                name: "Limp".into(),
            },
        )
        .unwrap();
    assert_ne!(asset_id(&copy), asset);
    let approved = set.at(Facing::Nw).approved.unwrap();
    assert_eq!((approved.asset_id, approved.revision.number), (asset, 3));

    let clips = set.clips();
    set.studio.reopen();
    assert_eq!(set.clips(), clips);
}

#[test]
fn a_damaged_revision_of_a_direction_is_never_replaced_unseen() {
    let set = Set::new(&[Facing::Nw]);
    set.approve(set.draw(set.walk(Facing::Nw), STILL));
    let second = set.draw(set.walk(Facing::Nw), STILL);
    let r2 = set.approve(second);
    let folder = format!(
        "{}.{}",
        asset_id(&r2),
        r2.base.revision.unwrap().revision_id
    );
    let picture = set
        .studio
        .folder()
        .join("clips")
        .join(folder)
        .join("pose-1.png");
    fs::write(picture, b"damaged").unwrap();

    let clips = set.clips();
    assert_eq!(clips.damaged, 1);
    assert!(clips.actions[0].clips.is_empty());
    let input = ApproveDirectionClipInput {
        version: 0,
        operation_id: Uuid::new_v4(),
        project_id: set.studio.project_id,
        job_id: second.job_id,
        result_id: second.result_id,
        answers: answers(),
    };
    assert_eq!(
        set.try_approve(input),
        Err(ClipDirectionError::ClipUnavailable)
    );
    let artist = set.artist(None, TerminalOutcome::Failed);
    assert_eq!(
        set.start(set.walk(Facing::Nw), artist).unwrap_err(),
        JobError::ArtifactUnavailable
    );
}

#[test]
fn an_approval_needs_the_seen_clip_and_every_answer() {
    let set = Set::new(&[Facing::N, Facing::E]);
    let north = set.draw(set.walk(Facing::N), STILL);
    let input = set.approval(north);
    let incomplete = ApproveDirectionClipInput {
        answers: ViewAnswers {
            equipment: vec![false],
            ..answers()
        },
        ..input.clone()
    };
    assert_eq!(
        set.try_approve(incomplete),
        Err(ClipDirectionError::ReviewIncomplete)
    );
    set.edit(north.target(), ClipAction::SetGround { y: 57 });
    assert_eq!(set.try_approve(input), Err(ClipDirectionError::ClipChanged));
    assert_eq!(
        set.reject(
            north,
            ViewRejection {
                reason: ViewProblem::Equipment { index: 1 },
                note: String::new(),
            }
        ),
        Err(ClipDirectionError::ClipChanged)
    );

    // A rejected clip is not approved before it is restored.
    let input = set.approval(north);
    set.reject(north, wrong_camera()).unwrap();
    assert_eq!(
        set.try_approve(input.clone()),
        Err(ClipDirectionError::ClipChanged)
    );
    // Nor while its direction is on its way again.
    let (release, hold) = mpsc::channel();
    let held = Artist {
        hold: Some(Mutex::new(hold)),
        ..set.artist(None, TerminalOutcome::Failed)
    };
    let again = set.start(set.walk(Facing::N), held).unwrap();
    set.wait(again.id, SlotStatus::Running);
    set.studio.set_aside(north.result_id, false);
    assert_eq!(
        set.try_approve(input.clone()),
        Err(ClipDirectionError::ClipBeingMade)
    );
    release.send(()).unwrap();
    assert!(
        set.studio
            .jobs
            .wait_for_project(set.studio.project_id, Duration::from_secs(10))
    );

    let saved = set.try_approve(input.clone()).unwrap();
    assert_eq!(saved.base.ground_y, 57);
    // A repeated request returns the same Revision; a new one is refused.
    assert_eq!(set.try_approve(input.clone()).unwrap(), saved);
    assert_eq!(
        set.try_approve(ApproveDirectionClipInput {
            operation_id: Uuid::new_v4(),
            ..input.clone()
        }),
        Err(ClipDirectionError::AlreadyApproved)
    );
    let east = set.draw(set.walk(Facing::E), STILL);
    assert_eq!(
        set.try_approve(ApproveDirectionClipInput {
            operation_id: input.operation_id,
            ..set.approval(east)
        }),
        Err(ClipDirectionError::ActionConflict)
    );
}

/// The knight's next Revision in the colors of a new palette.
fn recolored(set: &Set, colors: &[[u8; 3]]) -> (Uuid, Uuid) {
    let studio = &set.studio;
    let project_id = studio.project_id;
    let knight = studio.projects.current().unwrap().generation_records[0].clone();
    let palette = styles::save_palette(
        &studio.projects,
        SavePaletteInput {
            editing_id: None,
            project_id,
            name: "Ember".into(),
            colors: colors
                .iter()
                .map(|[r, g, b]| format!("#{r:02X}{g:02X}{b:02X}"))
                .collect(),
        },
    )
    .unwrap();
    let remap = PaletteRemapInput {
        project_id,
        result_id: knight.result_id,
        palette_id: palette.id,
    };
    let preview = editing::preview_palette_remap(&studio.projects, remap).unwrap();
    let input = ApplyPaletteRemapInput {
        remap,
        expected_sha256: preview.sha256,
    };
    let picture = editing::apply_palette_remap(&studio.projects, input)
        .unwrap()
        .candidate;
    let approval = assets::approve(
        &studio.projects,
        ApprovalInput {
            project_id,
            result_id: picture.result_id,
            expected_sha256: picture.sha256,
            prepared: None,
            correction_parent: knight.approved_revision,
            name: Some("Knight".into()),
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap();
    (approval.revision_id, palette.id)
}

#[test]
fn a_recolored_character_needs_clips_from_its_new_views() {
    let mut set = Set::new(&[Facing::N, Facing::E]);
    let north = asset_id(&set.approve(set.draw(set.walk(Facing::N), STILL)));
    let old = set.draw(set.walk(Facing::E), STILL);
    let (character, palette_id) = recolored(&set, &[[0; 3], [255, 0, 0], [255; 3]]);
    assert_eq!(
        set.try_approve(set.approval(old)),
        Err(ClipDirectionError::ClipOutdated)
    );
    set.reject(old, wrong_camera()).unwrap();
    // The approved clip is not lost.
    assert_eq!(set.at(Facing::N).approved.unwrap().asset_id, north);

    set.approve_view(Facing::N, character, Some(palette_id));
    let without_palette = set.walk(Facing::N);
    let artist = set.artist(None, TerminalOutcome::Failed);
    assert_eq!(
        set.start(without_palette, artist).unwrap_err(),
        JobError::InvalidRequest
    );
    let mut request = set.walk(Facing::N);
    request.palette_id = Some(palette_id);
    let redrawn = set.approve(set.draw(request, STILL));
    assert_eq!(asset_id(&redrawn), north);
    assert_eq!(set.only_action().palette.unwrap().id, palette_id);
}

#[test]
fn a_jump_keeps_its_heights_and_its_repeated_neutral() {
    let set = Set::new(&[Facing::Nw]);
    let jump = set.action(Facing::Nw, "Jump", ClipPreset::Custom, ClipPlays::Once);
    let drawn = set.draw(jump, JUMP);
    let clip = drawn.target();
    set.edit(clip, ClipAction::Repeat { frame: 1 });
    for (frame, root_offset) in [(2, 10), (3, 20)] {
        set.edit(clip, ClipAction::SetRootOffset { frame, root_offset });
    }
    let approved = set.approve(drawn);
    assert_eq!(approved.name, "Knight, north-west jump");
    assert_eq!(approved.base.plays, ClipPlays::Once);
    let offsets: Vec<_> = approved
        .base
        .frames
        .iter()
        .map(|frame| (frame.root_offset, frame.feet))
        .collect();
    assert_eq!(offsets, [(0, 0), (10, 10), (20, 20), (0, 0), (0, 0)]);
    assert_eq!(
        approved.base.frames[4].picture,
        approved.base.frames[0].picture
    );
    let row = set.at(Facing::Nw).approved.unwrap();
    assert_eq!((row.revision.frames, row.revision.length_ms), (5, 400));
    let (packed, _) = set.sheet_of(row.asset_id, None);
    assert_eq!(packed.width, packed.track.canvas.width * 5);
    // Four pictures were asked for in one request; the fifth cell is a repeat.
    assert_eq!(set.requests(), 1);
}

#[test]
fn the_shared_contract_examples_are_the_core_types() {
    fn same<T: serde::de::DeserializeOwned + serde::Serialize>(examples: &Value) {
        let examples = examples.as_array().unwrap();
        assert!(!examples.is_empty());
        for example in examples {
            let parsed: T = serde_json::from_value(example.clone()).unwrap();
            assert_eq!(&serde_json::to_value(parsed).unwrap(), example);
        }
    }
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/character-clips.json"
    ))
    .unwrap();
    same::<StartJob>(&fixture["startInputs"]);
    same::<CharacterViewsInput>(&fixture["clipsInputs"]);
    same::<CharacterClips>(&fixture["clips"]);
    same::<ApproveDirectionClipInput>(&fixture["approveInputs"]);
    same::<RejectDirectionClipInput>(&fixture["rejectInputs"]);
    same::<ClipMatchInput>(&fixture["matchInputs"]);
    same::<ClipMatch>(&fixture["matches"]);
    same::<SaveClipMatchInput>(&fixture["saveMatchInputs"]);
    same::<SavedClipMatch>(&fixture["savedMatches"]);
    same::<ClipDirectionError>(&fixture["errors"]);
}
