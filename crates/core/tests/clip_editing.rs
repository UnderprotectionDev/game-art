//! Clip editing at the core seam: a temporary Project folder, generated clips
//! with known pixels, and the documents and files a user would get back.
use gameartcraft_core::{
    animations::{
        ClipOptions, ClipPlays, ClipPreset, ClipReviewAction, Motion, ReplacementChoice,
        ReplacementResult, ReplacementTarget,
        clip_editor::{
            ApproveAs, ApproveClipInput, ClipAction, ClipChange, ClipDocument, ClipError, ClipList,
            ClipLoopNote, ClipTarget, ClipTrack, EdgeContact, EdgeSide, EditClipInput,
            OpenClipInput, OpenedClip, Point, SpriteSheet, SpriteSheetInput, WriteFailure,
        },
    },
    assets::{self, ApprovalInput},
    editing::{self, ApplyPixelGridInput, GridFit},
    generation::{GenerationSettings, Grid, TargetSize},
    jobs::{AttemptRequest, GenerationProvider, Jobs, ProviderEvent, StartJob, TerminalOutcome},
    library::{GalleryFilter, GalleryListInput, Library, SaveAssetTagsInput},
    projects::Projects,
};
use image::{Rgba, RgbaImage};
use serde::{Serialize, de::DeserializeOwned};
use serde_json::Value;
use std::{
    collections::BTreeMap,
    fs,
    path::{Path, PathBuf},
    sync::Arc,
    thread,
    time::{Duration, Instant},
};
use uuid::Uuid;

const KNIGHT: &[u8] = include_bytes!("fixtures/approved-knight/assets/knight/revision.png");

#[test]
fn contract_examples_round_trip() {
    fn round_trip<T: Serialize + DeserializeOwned>(example: &Value) {
        let parsed: T = serde_json::from_value(example.clone()).unwrap();
        assert_eq!(&serde_json::to_value(parsed).unwrap(), example);
    }
    let examples: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/clip-editing.json"
    ))
    .unwrap();
    round_trip::<OpenClipInput>(&examples["openInput"]);
    for input in examples["approveInputs"].as_array().unwrap() {
        round_trip::<ApproveClipInput>(input);
    }
    for action in examples["actions"].as_array().unwrap() {
        round_trip::<ClipAction>(action);
        let mut input = examples["openInput"].clone();
        input["action"] = action.clone();
        round_trip::<EditClipInput>(&input);
    }
    round_trip::<ClipDocument>(&examples["document"]);
    round_trip::<ClipDocument>(&examples["unsavedDocument"]);
    round_trip::<Vec<ClipChange>>(&examples["changes"]);
    round_trip::<ClipList>(&examples["list"]);
    round_trip::<Vec<SpriteSheetInput>>(&examples["spriteSheetInputs"]);
    round_trip::<Vec<SpriteSheet>>(&examples["spriteSheets"]);
    round_trip::<Vec<ClipError>>(&examples["errors"]);
}

/// Where a pose's block body stands in its 64 px cell. The body is 12 px wide
/// and 24 px high; `x` is its left column and `feet` its lowest row.
#[derive(Clone, Copy)]
struct Body {
    x: u32,
    feet: u32,
}

const fn body(x: u32, feet: u32) -> Body {
    Body { x, feet }
}

/// Every pose on row 53, so the default ground line is 54.
const STILL: [Body; 4] = [body(26, 53); 4];
/// Crouch, rise, peak and landing. The jump leaves the ground line at 54.
const JUMP: [Body; 4] = [body(26, 53), body(26, 43), body(26, 33), body(26, 53)];

fn knight_colour() -> Rgba<u8> {
    *image::load_from_memory(KNIGHT)
        .unwrap()
        .into_rgba8()
        .pixels()
        .find(|pixel| pixel[3] == 255)
        .unwrap()
}

fn draw(image: &mut RgbaImage, origin: (u32, u32), body: Body) {
    for y in body.feet - 23..=body.feet {
        for x in body.x..body.x + 12 {
            image.put_pixel(origin.0 + x, origin.1 + y, knight_colour());
        }
    }
}

fn png(image: &RgbaImage) -> Vec<u8> {
    let mut bytes = Vec::new();
    image
        .write_to(
            &mut std::io::Cursor::new(&mut bytes),
            image::ImageFormat::Png,
        )
        .unwrap();
    bytes
}

fn sheet(poses: &[Option<Body>; 4]) -> Vec<u8> {
    let mut image = RgbaImage::new(128, 128);
    for (index, pose) in (0..).zip(poses) {
        if let Some(body) = *pose {
            draw(&mut image, (index % 2 * 64, index / 2 * 64), body);
        }
    }
    png(&image)
}

struct Provider(PathBuf);

impl GenerationProvider for Provider {
    fn generate(
        &self,
        _: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        observe(ProviderEvent::BeforeSubmission);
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
        observe(ProviderEvent::ImageCompleted {
            thread_id: "thread".into(),
            turn_id: "turn".into(),
            tool_id: "image".into(),
            path: self.0.join("image.png"),
            observed_input_images: None,
        });
        TerminalOutcome::Completed
    }
}

struct Studio {
    root: tempfile::TempDir,
    projects: Projects,
    jobs: Jobs,
    project_id: Uuid,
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
        fs::create_dir(root.path().join("provider")).unwrap();
        let mut projects = Projects::default();
        let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
        let project_id = jobs.open_project(&mut projects, &folder).unwrap().id;
        Self {
            root,
            projects,
            jobs,
            project_id,
        }
    }

    fn folder(&self) -> PathBuf {
        self.root.path().join("project")
    }

    fn generate(&self, motion: Motion, image: &[u8]) -> ReplacementResult {
        let folder = self.root.path().join("provider");
        fs::write(folder.join("image.png"), image).unwrap();
        let reference = self.projects.current().unwrap().generation_records[0]
            .approved_revision
            .clone()
            .unwrap();
        let input = StartJob {
            project_id: self.project_id,
            request_id: Uuid::new_v4(),
            prompt: "Knight walk".into(),
            candidate_count: 1,
            settings: Some(GenerationSettings {
                target_size: Some(TargetSize {
                    width: 64,
                    height: 64,
                }),
                grid: Grid::None,
                ..GenerationSettings::default()
            }),
            reference_revision_id: Some(reference.revision_id),
            motion: Some(motion),
            edit_revision_id: None,
            style_profile_id: None,
            palette_id: None,
            palette_lock: false,
        };
        let job_id = self
            .jobs
            .start(&self.projects, input, Arc::new(Provider(folder)))
            .unwrap()
            .id;
        let deadline = Instant::now() + Duration::from_secs(20);
        loop {
            let jobs = self.jobs.list(&self.projects).unwrap();
            let slot = &jobs.iter().find(|job| job.id == job_id).unwrap().slots[0];
            if slot.status() == gameartcraft_core::jobs::SlotStatus::Succeeded {
                let result_id = slot.attempts[0].candidate.as_ref().unwrap().result_id;
                return ReplacementResult { job_id, result_id };
            }
            assert!(Instant::now() < deadline, "{slot:?}");
            thread::sleep(Duration::from_millis(5));
        }
    }

    fn clip(&self, preset: ClipPreset, frames: u8, poses: [Body; 4]) -> ClipTarget {
        let options = ClipOptions {
            preset,
            name: "Knight clip".into(),
            frames,
            plays: ClipPlays::Loop,
        };
        candidate(self.generate(Motion::Clip(options), &sheet(&poses.map(Some))))
    }

    fn try_open(&self, target: ClipTarget) -> Result<OpenedClip, ClipError> {
        self.jobs
            .clip_editor(&self.projects, self.project_id)?
            .open(target)
    }

    fn open(&self, target: ClipTarget) -> ClipDocument {
        self.try_open(target).unwrap().document
    }

    fn try_edit(&self, target: ClipTarget, action: ClipAction) -> Result<ClipDocument, ClipError> {
        self.jobs
            .clip_editor(&self.projects, self.project_id)?
            .edit(target, action)
    }

    fn edit(&self, target: ClipTarget, action: ClipAction) -> ClipDocument {
        self.try_edit(target, action).unwrap()
    }

    fn try_approve(
        &self,
        document: &ClipDocument,
        approve_as: ApproveAs,
        operation_id: Uuid,
    ) -> Result<ClipDocument, ClipError> {
        self.jobs
            .clip_editor(&self.projects, self.project_id)?
            .approve(ApproveClipInput {
                project_id: self.project_id,
                target: document.target,
                version: document.version,
                approve_as,
                operation_id,
            })
    }

    fn approve(&self, document: &ClipDocument, approve_as: ApproveAs) -> ClipDocument {
        self.try_approve(document, approve_as, Uuid::new_v4())
            .unwrap()
    }

    /// Applies a newly generated picture for one pose in clip review.
    fn replace_pose(&self, clip: ClipTarget, pose: usize, body: Body) {
        let ClipTarget::Candidate { job_id, result_id } = clip else {
            panic!("replacements belong to a generated clip")
        };
        let mut image = RgbaImage::new(64, 64);
        draw(&mut image, (0, 0), body);
        let target = ReplacementTarget {
            clip_job_id: job_id,
            clip_result_id: result_id,
            pose,
        };
        let result = self.generate(Motion::Replacement(target), &png(&image));
        self.jobs
            .prepare_preview(
                &self.projects,
                &self.project_id.to_string(),
                &job_id.to_string(),
                &result_id.to_string(),
            )
            .unwrap()
            .edit_clip(ClipReviewAction::ApplyReplacement {
                result,
                previous_result_id: result_id,
                choice: ReplacementChoice::Generated,
                identity_approved: true,
                pose_approved: true,
            })
            .unwrap();
    }

    fn list(&self) -> ClipList {
        self.jobs
            .clip_editor(&self.projects, self.project_id)
            .unwrap()
            .list()
            .unwrap()
    }

    fn sprite_sheet(
        &self,
        target: ClipTarget,
        revision_id: Option<Uuid>,
    ) -> Result<(SpriteSheet, Vec<u8>), ClipError> {
        let ClipTarget::Asset { asset_id } = target else {
            panic!("a sheet requires an approved clip");
        };
        self.jobs
            .clip_editor(&self.projects, self.project_id)?
            .sprite_sheet(SpriteSheetInput {
                project_id: self.project_id,
                asset_id,
                revision_id,
            })
    }

    /// Closes the Project and opens it again with an empty journal.
    fn reopen(&mut self) {
        self.projects.close();
        self.jobs = Jobs::new(
            &self
                .root
                .path()
                .join(format!("jobs-{}.sqlite3", Uuid::new_v4())),
        )
        .unwrap();
        let folder = self.folder();
        self.jobs.open_project(&mut self.projects, &folder).unwrap();
    }
}

fn candidate(result: ReplacementResult) -> ClipTarget {
    ClipTarget::Candidate {
        job_id: result.job_id,
        result_id: result.result_id,
    }
}

fn visible(track: &ClipTrack) -> Vec<u32> {
    track
        .frames
        .iter()
        .filter(|frame| !frame.hidden)
        .map(|frame| frame.id)
        .collect()
}

fn order(track: &ClipTrack) -> Vec<u32> {
    track.frames.iter().map(|frame| frame.id).collect()
}

fn feet(track: &ClipTrack) -> Vec<i32> {
    track.frames.iter().map(|frame| frame.feet).collect()
}

#[test]
fn a_generated_clip_opens_as_one_frame_per_playback_cell() {
    let studio = Studio::new();
    let target = studio.clip(ClipPreset::Walk, 6, STILL);
    let OpenedClip { document, pictures } = studio.try_open(target).unwrap();
    assert_eq!(document.target, target);
    assert_eq!(document.name, "Knight clip");
    assert_eq!((document.picture_size, document.version), (64, 0));
    assert_eq!(order(&document.edit), [1, 2, 3, 4, 5, 6]);
    assert_eq!(document.edit.length_ms, 480);
    assert_eq!(document.edit.ground_y, 54);
    assert_eq!(document.edit, document.base);
    for frame in &document.edit.frames {
        assert_eq!((frame.duration_ms, frame.hidden), (80, false));
        assert_eq!(frame.pivot, Point { x: 32, y: 54 });
        assert_eq!((frame.root_offset, frame.feet), (0, 0));
        assert_eq!(frame.position, Point { x: 0, y: 0 });
        assert_eq!(frame.edge, None);
        assert!(pictures.contains_key(&frame.picture));
    }
    assert!(document.changes.is_empty() && document.previous.is_none());
    assert!(!document.can_undo && !document.can_redo);
    assert!(studio.list().clips.is_empty());
}

#[test]
fn a_clip_with_an_empty_pose_is_unfinished() {
    let studio = Studio::new();
    let poses = [Some(STILL[0]), None, Some(STILL[2]), Some(STILL[3])];
    let target = candidate(studio.generate(Motion::Walk, &sheet(&poses)));
    assert_eq!(
        studio.try_open(target).unwrap_err(),
        ClipError::ClipUnfinished
    );
}

#[test]
fn hiding_deleting_and_moving_leave_the_chosen_visible_frames() {
    let studio = Studio::new();
    let clip = studio.clip(ClipPreset::Walk, 8, STILL);
    let hidden = studio.edit(
        clip,
        ClipAction::SetHidden {
            frame: 5,
            hidden: true,
        },
    );
    assert_eq!(visible(&hidden.edit), [1, 2, 3, 4, 6, 7, 8]);
    assert_eq!(order(&hidden.edit), [1, 2, 3, 4, 5, 6, 7, 8]);
    assert_eq!(hidden.edit.length_ms, 560);
    studio.edit(clip, ClipAction::Delete { frame: 2 });
    let moved = studio.edit(clip, ClipAction::Move { frame: 7, to: 2 });
    assert_eq!(order(&moved.edit), [1, 3, 7, 4, 5, 6, 8]);
    assert_eq!(visible(&moved.edit), [1, 3, 7, 4, 6, 8]);
    assert_eq!(moved.edit.length_ms, 480);
    assert_eq!(
        moved.changes,
        [
            ClipChange::Deleted { frame: 2 },
            ClipChange::Hidden { frame: 5 },
            ClipChange::Moved {
                frame: 7,
                after: Some(3)
            },
        ]
    );
    assert_eq!(moved.version, 3);
    let first = studio.edit(clip, ClipAction::Move { frame: 8, to: 0 });
    assert_eq!(
        first.changes.last(),
        Some(&ClipChange::Moved {
            frame: 8,
            after: None
        })
    );
    let shown = studio.edit(
        clip,
        ClipAction::SetHidden {
            frame: 5,
            hidden: false,
        },
    );
    assert!(!shown.changes.contains(&ClipChange::Hidden { frame: 5 }));
}

#[test]
fn an_edit_that_does_not_fit_the_clip_changes_nothing() {
    let studio = Studio::new();
    let clip = studio.clip(ClipPreset::Walk, 4, STILL);
    for frame in [1, 2, 3] {
        studio.edit(
            clip,
            ClipAction::SetHidden {
                frame,
                hidden: true,
            },
        );
    }
    let before = studio.open(clip);
    for action in [
        ClipAction::SetHidden {
            frame: 4,
            hidden: true,
        },
        ClipAction::Delete { frame: 4 },
        ClipAction::Delete { frame: 9 },
        ClipAction::Move { frame: 1, to: 4 },
        ClipAction::SetDuration {
            frame: 1,
            duration_ms: 0,
        },
        ClipAction::SetRootOffset {
            frame: 1,
            root_offset: i32::MAX,
        },
        ClipAction::SetGround { y: 257 },
        // One Frame has no loop point to judge.
        ClipAction::SetLoopNote {
            note: Some(ClipLoopNote::Intended),
        },
        ClipAction::Redo,
    ] {
        assert_eq!(
            studio.try_edit(clip, action).unwrap_err(),
            ClipError::EditInvalid,
            "{action:?}"
        );
    }
    assert_eq!(studio.open(clip), before);
    assert_eq!(before.edit.loop_point, None);
}

#[test]
fn a_contact_frame_can_play_twice_as_long_as_its_neighbour() {
    let studio = Studio::new();
    let clip = studio.clip(ClipPreset::Walk, 8, STILL);
    let document = studio.edit(
        clip,
        ClipAction::SetDuration {
            frame: 1,
            duration_ms: 160,
        },
    );
    assert_eq!(document.edit.frames[0].duration_ms, 160);
    assert_eq!(document.edit.frames[1].duration_ms, 80);
    assert_eq!(document.edit.length_ms, 720);
    assert_eq!(document.base.length_ms, 640);
    assert_eq!(
        document.changes,
        [ClipChange::Duration {
            frame: 1,
            from: 80,
            to: 160
        }]
    );
    // Setting the same value again is not an edit.
    let same = studio.edit(
        clip,
        ClipAction::SetDuration {
            frame: 1,
            duration_ms: 160,
        },
    );
    assert_eq!(same, document);
}

#[test]
fn resetting_a_repeated_frame_returns_it_to_what_it_repeated() {
    let studio = Studio::new();
    let clip = studio.clip(ClipPreset::Walk, 4, STILL);
    let duration = |frame, duration_ms| ClipAction::SetDuration { frame, duration_ms };
    studio.edit(clip, duration(1, 160));
    let repeated = studio.edit(clip, ClipAction::Repeat { frame: 1 });
    studio.edit(clip, duration(5, 200));
    let reset = studio.edit(clip, ClipAction::ResetFrame { frame: 5 });
    assert_eq!(reset.edit.frames, repeated.edit.frames);
    assert_eq!(reset.changes, repeated.changes);
}

#[test]
fn the_neutral_first_frame_can_close_the_clip_as_the_same_picture() {
    let studio = Studio::new();
    let clip = studio.clip(ClipPreset::Custom, 4, JUMP);
    studio.edit(clip, ClipAction::Repeat { frame: 1 });
    let document = studio.edit(clip, ClipAction::Repeat { frame: 1 });
    assert_eq!(order(&document.edit), [1, 2, 3, 4, 5, 6]);
    let (first, last) = (&document.edit.frames[0], &document.edit.frames[5]);
    assert_eq!(last.picture, first.picture);
    assert_eq!(last.pivot, first.pivot);
    assert_eq!(last.duration_ms, first.duration_ms);
    assert_eq!(
        document.changes,
        [
            ClipChange::Repeated { frame: 5, of: 1 },
            ClipChange::Repeated { frame: 6, of: 1 },
        ]
    );
    // A deleted number stays its own.
    studio.edit(clip, ClipAction::Delete { frame: 6 });
    let again = studio.edit(clip, ClipAction::Repeat { frame: 2 });
    assert_eq!(order(&again.edit), [1, 2, 3, 4, 5, 7]);
}

#[test]
fn pivots_and_the_ground_line_place_every_picture() {
    let studio = Studio::new();
    let clip = studio.clip(ClipPreset::Walk, 4, STILL);
    // The pivot is 2 px left of the middle and 4 px above the feet.
    let pivoted = studio.edit(
        clip,
        ClipAction::SetPivot {
            frame: 2,
            pivot: Point { x: 30, y: 50 },
        },
    );
    assert_eq!(feet(&pivoted.edit), [0, -4, 0, 0]);
    assert_eq!(pivoted.edit.frames[1].position, Point { x: 2, y: 4 });
    assert_eq!(pivoted.edit.frames[1].root_offset, 0);
    assert_eq!(
        pivoted.changes,
        [ClipChange::Pivot {
            frame: 2,
            from: Point { x: 32, y: 54 },
            to: Point { x: 30, y: 50 },
        }]
    );
    let standing = studio.edit(
        clip,
        ClipAction::SetRootOffset {
            frame: 2,
            root_offset: 0,
        },
    );
    assert_eq!(feet(&standing.edit), [0; 4]);
    assert_eq!(standing.edit.frames[1].position, Point { x: 2, y: 0 });
    studio.edit(clip, ClipAction::Undo);
    let all = studio.edit(clip, ClipAction::PivotToAll { frame: 2 });
    assert_eq!(feet(&all.edit), [-4; 4]);
    assert!(
        all.edit
            .frames
            .iter()
            .all(|frame| frame.pivot == Point { x: 30, y: 50 })
    );
    studio.edit(clip, ClipAction::Undo);

    let lowered = studio.edit(clip, ClipAction::SetGround { y: 60 });
    assert_eq!(lowered.edit.root, Point { x: 32, y: 60 });
    assert_eq!(feet(&lowered.edit), [0, -4, 0, 0]);
    assert_eq!(lowered.edit.frames[0].position, Point { x: 0, y: 6 });
    assert_eq!(lowered.edit.frames[1].position, Point { x: 2, y: 10 });
    assert_eq!(
        lowered.changes.last(),
        Some(&ClipChange::Ground { from: 54, to: 60 })
    );

    studio.edit(
        clip,
        ClipAction::SetHidden {
            frame: 2,
            hidden: true,
        },
    );
    studio.edit(clip, ClipAction::Move { frame: 2, to: 0 });
    let reset = studio.edit(clip, ClipAction::ResetFrame { frame: 2 });
    assert_eq!(order(&reset.edit), [2, 1, 3, 4]);
    let frame = &reset.edit.frames[0];
    assert_eq!((frame.hidden, frame.feet), (false, 0));
    assert_eq!(frame.pivot, Point { x: 32, y: 54 });
}

#[test]
fn keeping_a_frame_in_the_air_moves_nothing_and_settles_it() {
    let studio = Studio::new();
    let clip = studio.clip(ClipPreset::Custom, 4, JUMP);
    let opened = studio.open(clip);
    assert_eq!(feet(&opened.edit), [0, 10, 20, 0]);
    let kept = studio.edit(
        clip,
        ClipAction::SetRootOffset {
            frame: 3,
            root_offset: 20,
        },
    );
    assert_eq!(kept.edit.frames[2].position, opened.edit.frames[2].position);
    assert_eq!(
        (kept.edit.frames[2].feet, kept.edit.frames[2].root_offset),
        (20, 20)
    );
    let grounded = studio.edit(
        clip,
        ClipAction::SetRootOffset {
            frame: 2,
            root_offset: 0,
        },
    );
    assert_eq!(feet(&grounded.edit), [0, 0, 20, 0]);
    assert_eq!(
        grounded.changes,
        [
            ClipChange::Height {
                frame: 2,
                from: 10,
                to: 0,
                in_air: false
            },
            ClipChange::Height {
                frame: 3,
                from: 20,
                to: 20,
                in_air: true
            },
        ]
    );
}

/// Draws every visible Frame on the clip canvas and returns its opaque rows,
/// failing when a pixel falls outside.
fn drawn_rows(track: &ClipTrack, pictures: &BTreeMap<String, Vec<u8>>) -> Vec<(i32, i32)> {
    track
        .frames
        .iter()
        .filter(|frame| !frame.hidden)
        .map(|frame| {
            let picture = image::load_from_memory(&pictures[&frame.picture])
                .unwrap()
                .into_rgba8();
            assert_eq!(picture.dimensions(), (64, 64));
            let mut canvas = RgbaImage::new(track.canvas.width, track.canvas.height);
            let mut rows = vec![];
            for (x, y, pixel) in picture.enumerate_pixels().filter(|(_, _, p)| p[3] >= 128) {
                let at = (
                    x.cast_signed() + frame.position.x,
                    y.cast_signed() + frame.position.y,
                );
                let place = (u32::try_from(at.0).unwrap(), u32::try_from(at.1).unwrap());
                canvas.put_pixel(place.0, place.1, *pixel);
                rows.push(at.1);
            }
            let opaque = canvas.pixels().filter(|pixel| pixel[3] >= 128).count();
            assert_eq!(opaque, 12 * 24, "Frame {} is clipped", frame.id);
            (*rows.iter().min().unwrap(), *rows.iter().max().unwrap())
        })
        .collect()
}

#[test]
fn walk_and_jump_share_a_ground_line_without_clipping() {
    let studio = Studio::new();
    let uneven = [body(26, 53), body(27, 51), body(26, 53), body(25, 52)];
    let walk = studio
        .try_open(studio.clip(ClipPreset::Walk, 8, uneven))
        .unwrap();
    let track = &walk.document.edit;
    assert_eq!((track.canvas.width, track.canvas.height), (64, 64));
    assert_eq!(drawn_rows(track, &walk.pictures), [(30, 53); 8]);
    assert_eq!(track.root.y, 54);

    let clip = studio.clip(ClipPreset::Custom, 4, JUMP);
    for (frame, root_offset) in [(2, 10), (3, 40)] {
        studio.edit(clip, ClipAction::SetRootOffset { frame, root_offset });
    }
    let jump = studio.try_open(clip).unwrap();
    let track = &jump.document.edit;
    // At 40 px the 24 px body reaches 10 px above the picture square.
    assert_eq!((track.canvas.width, track.canvas.height), (64, 74));
    assert_eq!(track.root, Point { x: 32, y: 64 });
    assert_eq!(
        drawn_rows(track, &jump.pictures),
        [(40, 63), (30, 53), (0, 23), (40, 63)]
    );
    assert_eq!(
        track
            .frames
            .iter()
            .map(|frame| (frame.feet, frame.root_offset, frame.edge))
            .collect::<Vec<_>>(),
        [
            (0, 0, None),
            (10, 10, None),
            (
                40,
                40,
                Some(EdgeContact {
                    side: EdgeSide::Top,
                    at: 0,
                    from: 26,
                    to: 38
                })
            ),
            (0, 0, None)
        ]
    );
    // Hidden Frames do not size the canvas.
    let hidden = studio.edit(
        clip,
        ClipAction::SetHidden {
            frame: 3,
            hidden: true,
        },
    );
    assert_eq!(hidden.edit.canvas.height, 64);
}

#[test]
fn a_sprite_sheet_matches_the_visible_approved_cells_and_keeps_translucent_pixels() {
    let studio = Studio::new();
    let mut source = image::load_from_memory(&sheet(&STILL.map(Some)))
        .unwrap()
        .into_rgba8();
    let [r, g, b, _] = knight_colour().0;
    source.put_pixel(26, 64 + 29, Rgba([r, g, b, 72]));
    let clip = candidate(studio.generate(
        Motion::Clip(ClipOptions {
            preset: ClipPreset::Walk,
            name: "Walk".into(),
            frames: 4,
            plays: ClipPlays::Loop,
        }),
        &png(&source),
    ));
    for action in [
        ClipAction::SetPivot {
            frame: 1,
            pivot: Point { x: 30, y: 50 },
        },
        ClipAction::SetGround { y: 58 },
        ClipAction::SetRootOffset {
            frame: 3,
            root_offset: 40,
        },
        ClipAction::SetHidden {
            frame: 2,
            hidden: true,
        },
        ClipAction::Move { frame: 3, to: 0 },
        ClipAction::Repeat { frame: 3 },
        ClipAction::Move { frame: 5, to: 1 },
    ] {
        studio.edit(clip, action);
    }
    let approved = studio.approve(
        &studio.open(clip),
        ApproveAs::Asset {
            name: "Walk".into(),
        },
    );
    let opened = studio.try_open(approved.target).unwrap();
    let (sheet, picture) = studio.sprite_sheet(approved.target, None).unwrap();
    let bytes = fs::read(studio.folder().join(&sheet.file.path)).unwrap();
    assert_eq!(picture, bytes);
    assert_eq!(sheet.failure, None);
    assert_eq!(sheet.file.name, "walk.png");
    assert_eq!(sheet.track, opened.document.base);
    assert_eq!(visible(&sheet.track), [3, 5, 1, 4]);
    assert_eq!(sheet.track.root, Point { x: 32, y: 65 });
    assert_eq!((sheet.width, sheet.height), (256, 71));
    assert_eq!((sheet.colours, sheet.hard_edges), (2, false));
    let raster = image::load_from_memory(&bytes).unwrap().into_rgba8();
    assert_eq!(raster.dimensions(), (256, 71));
    assert_eq!(*raster.get_pixel(26, 0), Rgba([r, g, b, 72]));
    assert_eq!(*raster.get_pixel(27, 0), Rgba([0; 4]));
    assert_eq!(*raster.get_pixel(64 + 26, 1), knight_colour());
    assert_eq!(*raster.get_pixel(128 + 28, 45), knight_colour());
    assert_eq!(*raster.get_pixel(192 + 26, 41), knight_colour());
    for (cell, frame) in (0..).zip(sheet.track.frames.iter().filter(|frame| !frame.hidden)) {
        let pose = image::load_from_memory(&opened.pictures[&frame.picture])
            .unwrap()
            .into_rgba8();
        let actual = image::imageops::crop_imm(&raster, cell * 64, 0, 64, 71).to_image();
        for (x, y, pixel) in actual.enumerate_pixels() {
            let source_x = x.cast_signed() - frame.position.x;
            let source_y = y.cast_signed() - frame.position.y;
            let expected = pose
                .get_pixel_checked(source_x.cast_unsigned(), source_y.cast_unsigned())
                .copied()
                .unwrap_or(Rgba([0; 4]));
            assert_eq!(*pixel, expected, "frame {} at ({x}, {y})", frame.id);
        }
    }
}

#[test]
fn a_sprite_sheet_over_the_raster_budget_keeps_the_approved_clip() {
    let studio = Studio::new();
    let clip = studio.clip(ClipPreset::Walk, 4, STILL);
    for (frame, x, offset) in [(1, -256, 256), (2, 256, -256)] {
        studio.edit(
            clip,
            ClipAction::SetPivot {
                frame,
                pivot: Point { x, y: x },
            },
        );
        studio.edit(
            clip,
            ClipAction::SetRootOffset {
                frame,
                root_offset: offset,
            },
        );
        studio.edit(
            clip,
            ClipAction::SetPivot {
                frame,
                pivot: Point { x, y: -x },
            },
        );
    }
    for _ in 0..20 {
        studio.edit(clip, ClipAction::Repeat { frame: 1 });
    }
    let approved = studio.approve(
        &studio.open(clip),
        ApproveAs::Asset {
            name: "Walk".into(),
        },
    );

    assert!(matches!(
        studio.sprite_sheet(approved.target, None),
        Err(ClipError::SheetTooLarge)
    ));
    assert!(!studio.folder().join("sprite-sheets").exists());
    assert_eq!(studio.open(approved.target).base, approved.base);
}

#[test]
fn a_frame_names_the_edge_of_the_clip_canvas_it_touches() {
    let studio = Studio::new();
    let clip = studio.clip(ClipPreset::Walk, 4, STILL);
    for (frame, pivot) in [
        (2, Point { x: 5, y: 54 }),
        (3, Point { x: 60, y: 54 }),
        (4, Point { x: 32, y: 40 }),
    ] {
        studio.edit(clip, ClipAction::SetPivot { frame, pivot });
    }
    let track = studio.open(clip).edit;
    assert_eq!((track.canvas.width, track.canvas.height), (67, 68));
    let contact = |side, at, from, to| Some(EdgeContact { side, at, from, to });
    assert_eq!(
        track
            .frames
            .iter()
            .map(|frame| (frame.feet_x, frame.edge))
            .collect::<Vec<_>>(),
        [
            (32, None),
            (32, contact(EdgeSide::Right, 67, 30, 54)),
            (32, contact(EdgeSide::Left, 0, 30, 54)),
            (32, contact(EdgeSide::Bottom, 68, 28, 40)),
        ]
    );
}

#[test]
fn a_faint_edge_does_not_hide_the_touched_side_of_the_clip_canvas() {
    let studio = Studio::new();
    let mut source = image::load_from_memory(&sheet(&STILL.map(Some)))
        .unwrap()
        .into_rgba8();
    let [r, g, b, _] = knight_colour().0;
    // One soft pixel right of the second body, which ends at column 38.
    source.put_pixel(64 + 38, 40, Rgba([r, g, b, 40]));
    let clip = candidate(studio.generate(
        Motion::Clip(ClipOptions {
            preset: ClipPreset::Walk,
            name: "Walk".into(),
            frames: 4,
            plays: ClipPlays::Loop,
        }),
        &png(&source),
    ));
    let pivot = Point { x: 5, y: 54 };
    let track = studio
        .edit(clip, ClipAction::SetPivot { frame: 2, pivot })
        .edit;
    assert_eq!(track.canvas.width, 66);
    assert_eq!(
        track.frames[1].edge,
        Some(EdgeContact {
            side: EdgeSide::Right,
            at: 65,
            from: 30,
            to: 54
        })
    );
}

#[test]
fn the_loop_point_tells_a_jump_from_a_hold() {
    let studio = Studio::new();
    let moving = |columns: [u32; 4]| {
        let clip = studio.clip(ClipPreset::Custom, 4, columns.map(|x| body(x, 53)));
        (clip, studio.open(clip).edit.loop_point.unwrap())
    };
    let (_, jump) = moving([26, 28, 30, 32]);
    assert_eq!((jump.last, jump.first), (4, 1));
    assert_eq!((jump.shift_x, jump.shift_y, jump.shift), (-6, 0, 6));
    assert!(jump.jump && !jump.hold);
    // A high step inside the clip does not hide a jump to the side.
    let hop = studio.clip(
        ClipPreset::Custom,
        4,
        [body(26, 53), body(29, 43), body(32, 33), body(34, 53)],
    );
    let hop = studio.open(hop).edit.loop_point.unwrap();
    assert_eq!((hop.shift_x, hop.shift_y), (-8, 0));
    assert!(hop.jump);
    // One pose out of line snaps back, though the step into it is as long.
    for (length, columns) in [
        (4, [26, 26, 26, 32]),
        (4, [32, 26, 26, 26]),
        (8, [26, 26, 26, 32]),
    ] {
        let lone = studio.clip(ClipPreset::Custom, length, columns.map(|x| body(x, 53)));
        let lone = studio.open(lone).edit.loop_point.unwrap();
        assert_eq!(lone.shift, 6);
        assert!(lone.jump, "{length} Frames, {columns:?}");
    }
    // Two even halves, and a clip that slows down before it returns.
    for columns in [[26, 26, 32, 32], [26, 30, 30, 28]] {
        assert!(!moving(columns).1.jump, "{columns:?}");
    }
    // The same step as inside the clip is even motion.
    let (even, measured) = moving([26, 28, 30, 28]);
    assert_eq!(measured.shift, 2);
    assert!(!measured.jump && !measured.hold);
    let held = studio
        .edit(
            even,
            ClipAction::SetDuration {
                frame: 4,
                duration_ms: 160,
            },
        )
        .edit
        .loop_point
        .unwrap();
    assert_eq!(
        (held.held_frame, held.held_ms, held.neighbour_ms),
        (4, 160, 80)
    );
    assert!(held.hold && !held.jump);
    // The measurement skips hidden Frames.
    let skipped = studio.edit(
        even,
        ClipAction::SetHidden {
            frame: 4,
            hidden: true,
        },
    );
    let measured = skipped.edit.loop_point.unwrap();
    assert_eq!((measured.last, measured.shift), (3, 4));
    assert!(measured.jump);
}

#[test]
fn a_loop_note_lasts_until_the_loop_point_changes() {
    let mut studio = Studio::new();
    let clip = studio.clip(ClipPreset::Walk, 4, STILL);
    let duration = |frame| ClipAction::SetDuration {
        frame,
        duration_ms: 160,
    };
    let note = ClipAction::SetLoopNote {
        note: Some(ClipLoopNote::Intended),
    };
    let noted = studio.edit(clip, note);
    assert_eq!(noted.loop_note, Some(ClipLoopNote::Intended));
    assert!(!noted.can_undo && noted.changes.is_empty());
    studio.reopen();
    assert_eq!(studio.open(clip).loop_note, Some(ClipLoopNote::Intended));
    assert_eq!(
        studio.edit(clip, duration(2)).loop_note,
        Some(ClipLoopNote::Intended)
    );
    assert_eq!(studio.edit(clip, duration(4)).loop_note, None);
    studio.edit(clip, note);
    let approved = studio.approve(
        &studio.open(clip),
        ApproveAs::Asset {
            name: "Walk".into(),
        },
    );
    assert_eq!(approved.loop_note, Some(ClipLoopNote::Intended));
    studio.reopen();
    let reopened = studio.open(approved.target);
    assert_eq!(reopened.loop_note, Some(ClipLoopNote::Intended));
    assert_eq!(
        studio
            .edit(approved.target, ClipAction::Delete { frame: 1 })
            .loop_note,
        None
    );
}

#[test]
fn undo_covers_every_edit_and_survives_reopening() {
    let mut studio = Studio::new();
    let clip = studio.clip(ClipPreset::Walk, 4, STILL);
    let duration = |duration_ms| ClipAction::SetDuration {
        frame: 1,
        duration_ms,
    };
    let generated = studio.open(clip).edit;
    studio.edit(clip, ClipAction::Delete { frame: 3 });
    let edited = studio.edit(clip, duration(100));
    let discarded = studio.edit(clip, ClipAction::Discard);
    assert_eq!(discarded.edit, generated);
    assert!(discarded.changes.is_empty() && discarded.can_undo);
    studio.reopen();
    assert_eq!(studio.edit(clip, ClipAction::Undo).edit, edited.edit);
    studio.edit(clip, ClipAction::Undo);
    let start = studio.edit(clip, ClipAction::Undo);
    assert_eq!(start.edit, generated);
    assert!(!start.can_undo && start.can_redo);
    studio.reopen();
    studio.edit(clip, ClipAction::Redo);
    assert_eq!(studio.edit(clip, ClipAction::Redo).edit, edited.edit);
    let branched = studio.edit(clip, duration(120));
    assert!(!branched.can_redo);
    for duration_ms in 201..=260 {
        studio.edit(clip, duration(duration_ms));
    }
    let mut steps = 0;
    while studio.open(clip).can_undo {
        studio.edit(clip, ClipAction::Undo);
        steps += 1;
    }
    assert_eq!(steps, 50);
    assert_eq!(studio.open(clip).edit.frames[0].duration_ms, 210);
}

fn revision_files(folder: &Path) -> BTreeMap<PathBuf, Vec<u8>> {
    let mut files = BTreeMap::new();
    let Ok(revisions) = fs::read_dir(folder.join("clips")) else {
        return files;
    };
    for revision in revisions {
        for file in fs::read_dir(revision.unwrap().path()).unwrap() {
            let path = file.unwrap().path();
            files.insert(path.clone(), fs::read(path).unwrap());
        }
    }
    files
}

#[test]
fn approved_revisions_reopen_and_keep_their_bytes() {
    let mut studio = Studio::new();
    let clip = studio.clip(ClipPreset::Walk, 4, STILL);
    for action in [
        ClipAction::SetHidden {
            frame: 3,
            hidden: true,
        },
        ClipAction::SetDuration {
            frame: 1,
            duration_ms: 160,
        },
        ClipAction::Move { frame: 4, to: 1 },
        ClipAction::SetPivot {
            frame: 2,
            pivot: Point { x: 30, y: 54 },
        },
    ] {
        studio.edit(clip, action);
    }
    let reviewed = studio.open(clip);
    let first = studio.approve(
        &reviewed,
        ApproveAs::Asset {
            name: " Walk ".into(),
        },
    );
    let ClipTarget::Asset { asset_id } = first.target else {
        panic!("{:?}", first.target)
    };
    assert_eq!(first.name, "Walk");
    assert_eq!(first.base.revision.unwrap().number, 1);
    assert!(first.changes.is_empty() && !first.can_undo && first.previous.is_none());
    assert_eq!(first.edit, reviewed.edit);
    assert!(first.version > reviewed.version);
    let saved = revision_files(&studio.folder());
    assert!(!saved.is_empty());

    // The generated clip now opens as the Asset, also after a restart.
    studio.reopen();
    let reopened = studio.open(clip);
    assert_eq!(reopened.target, first.target);
    assert_eq!(reopened.edit, reviewed.edit);
    assert_eq!(visible(&reopened.base), [1, 4, 2]);
    let listed = &studio.list().clips[0];
    assert_eq!((listed.asset_id, listed.separate), (asset_id, false));
    assert_eq!((listed.active.frames, listed.active.length_ms), (3, 320));
    assert!(!listed.edited);

    assert_eq!(
        studio
            .try_approve(&reopened, ApproveAs::Revision, Uuid::new_v4())
            .unwrap_err(),
        ClipError::NothingToApprove
    );
    let edited = studio.edit(first.target, ClipAction::Delete { frame: 2 });
    assert_eq!(visible(&edited.base), [1, 4, 2]);
    assert!(studio.list().clips[0].edited);
    assert_eq!(revision_files(&studio.folder()), saved);
    studio.reopen();
    assert_eq!(studio.open(first.target).edit, edited.edit);
    assert!(studio.list().clips[0].edited);

    let second = studio.approve(&studio.open(first.target), ApproveAs::Revision);
    assert_eq!(second.target, first.target);
    assert_eq!(second.base.revision.unwrap().number, 2);
    assert_eq!(second.previous.as_ref(), Some(&first.base));
    let files = revision_files(&studio.folder());
    assert!(saved.iter().all(|(path, bytes)| files[path] == *bytes));
    studio.reopen();
    let reopened = studio.open(first.target);
    assert_eq!(reopened.base, second.base);
    assert_eq!(reopened.previous, second.previous);
    assert!(!studio.list().clips[0].edited);
}

#[test]
fn a_separate_asset_leaves_the_original_on_its_revision() {
    let mut studio = Studio::new();
    let clip = studio.clip(ClipPreset::Walk, 4, STILL);
    let name = |name: &str| ApproveAs::Asset { name: name.into() };
    let original = studio.approve(&studio.open(clip), name("Walk"));
    let edited = studio.edit(original.target, ClipAction::Delete { frame: 2 });
    let limp = studio.approve(&edited, name("Limp"));
    assert_ne!(limp.target, original.target);
    assert_eq!(
        (limp.name.as_str(), limp.previous.is_none()),
        ("Limp", true)
    );
    assert_eq!(limp.base.revision.unwrap().number, 1);
    assert_eq!(order(&limp.edit), [1, 3, 4]);
    studio.reopen();
    let kept = studio.open(clip);
    assert_eq!(kept.target, original.target);
    assert_eq!(kept.base, original.base);
    assert!(kept.changes.is_empty());
    let list = studio.list().clips;
    assert_eq!(
        list.iter()
            .map(|clip| (clip.name.as_str(), clip.separate, clip.edited))
            .collect::<Vec<_>>(),
        [("Limp", true, false), ("Walk", false, false)]
    );
}

#[test]
fn a_library_search_finds_the_character_by_the_names_of_its_clips() {
    let studio = Studio::new();
    let library = Library::new(&studio.root.path().join("device"));
    let project_id = studio.project_id;
    let found = |text: &str, tag: Option<&str>| {
        let filter = Some(GalleryFilter {
            text: Some(text.into()),
            tag: tag.map(Into::into),
        });
        library
            .browse(&studio.projects, GalleryListInput { project_id, filter })
            .unwrap()
            .matched_results
            .unwrap()
    };
    let knight = studio.projects.current().unwrap().generation_records[0].clone();
    let r1 = knight.approved_revision.unwrap();
    let clip = studio.clip(ClipPreset::Walk, 4, STILL);
    let name = |name: &str| ApproveAs::Asset { name: name.into() };
    assert!(found("patrol", None).is_empty());

    // The same Library answers before and after, so an approval renews its index.
    let patrol = studio.approve(&studio.open(clip), name("Night patrol"));
    assert_eq!(found("PATROL", None), [knight.result_id]);
    assert!(found("limp", None).is_empty());
    let edited = studio.edit(patrol.target, ClipAction::Delete { frame: 2 });
    studio.approve(&edited, name("Limp"));
    assert_eq!(found("limp", None), [knight.result_id]);

    // A clip named after a preset's description is shown under the preset.
    let described =
        "Wind up, swing the equipped weapon once, follow through, then recover to guard.";
    let clip = studio.clip(ClipPreset::Custom, 4, STILL);
    studio.approve(&studio.open(clip), name(described));
    assert_eq!(found("attack", None), [knight.result_id]);
    assert!(found("wind up", None).is_empty());

    assert!(found("patrol", Some("Hero")).is_empty());
    library
        .save_asset_tags(
            &studio.projects,
            SaveAssetTagsInput {
                project_id,
                asset_id: r1.asset_id,
                tags: vec!["Hero".into()],
            },
        )
        .unwrap();
    assert_eq!(found("patrol", Some("Hero")), [knight.result_id]);

    // The clip was drawn from R1; the Asset's next Revision is found as well.
    let correction = editing::apply_pixel_grid(
        &studio.projects,
        ApplyPixelGridInput {
            project_id,
            result_id: knight.result_id,
            target_size: TargetSize {
                width: 64,
                height: 64,
            },
            manual_grid: None,
            sampling: None,
            guide_revision_id: None,
            fit: GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
        },
    )
    .unwrap()
    .candidate;
    let r2 = assets::approve(
        &studio.projects,
        ApprovalInput {
            project_id,
            result_id: correction.result_id,
            expected_sha256: correction.sha256,
            correction_parent: Some(r1),
            prepared: None,
            name: None,
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap();
    let both = found("patrol", None);
    assert_eq!(both.len(), 2);
    assert!(both.contains(&knight.result_id) && both.contains(&r2.revision.result_id));
}

#[test]
fn approval_checks_the_reviewed_version_and_replays_one_request() {
    let mut studio = Studio::new();
    let clip = studio.clip(ClipPreset::Walk, 4, STILL);
    let name = |name: &str| ApproveAs::Asset { name: name.into() };
    let reviewed = studio.open(clip);
    let operation = Uuid::new_v4();
    for (approve_as, error) in [
        (name("  "), ClipError::NameInvalid),
        (name(&"a".repeat(81)), ClipError::NameInvalid),
        (ApproveAs::Revision, ClipError::EditInvalid),
    ] {
        assert_eq!(
            studio
                .try_approve(&reviewed, approve_as, operation)
                .unwrap_err(),
            error
        );
    }
    let edited = studio.edit(clip, ClipAction::Delete { frame: 2 });
    assert_eq!(
        studio
            .try_approve(&reviewed, name("Walk"), operation)
            .unwrap_err(),
        ClipError::EditStale
    );
    let approved = studio
        .try_approve(&edited, name("Walk"), operation)
        .unwrap();
    let files = revision_files(&studio.folder());
    for _ in 0..2 {
        let again = studio
            .try_approve(&edited, name("Walk"), operation)
            .unwrap();
        assert_eq!(again.target, approved.target);
        assert_eq!(again.base, approved.base);
        assert_eq!(revision_files(&studio.folder()), files);
        studio.reopen();
    }
}

#[test]
fn an_approved_clip_opens_without_its_generation_record_or_journal() {
    let mut studio = Studio::new();
    let clip = studio.clip(ClipPreset::Walk, 4, STILL);
    let approved = studio.approve(
        &studio.open(clip),
        ApproveAs::Asset {
            name: "Walk".into(),
        },
    );
    studio.projects.close();
    for entry in fs::read_dir(studio.folder().join("assets")).unwrap() {
        let path = entry.unwrap().path();
        if !path.ends_with("knight") {
            fs::remove_dir_all(path).unwrap();
        }
    }
    studio.reopen();
    assert_eq!(studio.open(approved.target).base, approved.base);
    assert_eq!(studio.open(clip).target, approved.target);
    studio.edit(approved.target, ClipAction::Delete { frame: 2 });
}

#[test]
fn a_picture_replaced_while_the_clip_is_open_is_never_approved_unseen() {
    let studio = Studio::new();
    let clip = studio.clip(ClipPreset::Custom, 4, STILL);
    let seen = studio.edit(clip, ClipAction::Delete { frame: 4 });
    studio.replace_pose(clip, 1, body(30, 53));
    let wave = || ApproveAs::Asset {
        name: "Wave".into(),
    };
    assert_eq!(
        studio
            .try_approve(&seen, wave(), Uuid::new_v4())
            .unwrap_err(),
        ClipError::EditStale
    );
    let current = studio.open(clip);
    assert_ne!(current.edit.frames[1].picture, seen.edit.frames[1].picture);
    let approved = studio.approve(&current, wave());
    assert_eq!(approved.edit.frames, current.edit.frames);
}

#[test]
fn a_picture_applied_after_approval_is_a_change_of_the_working_edit() {
    let mut studio = Studio::new();
    let clip = studio.clip(ClipPreset::Custom, 4, STILL);
    // A replacement applied before the first approval is simply the clip.
    studio.replace_pose(clip, 0, body(24, 53));
    let first = studio.open(clip);
    assert!(first.changes.is_empty());
    let approved = studio.approve(
        &first,
        ApproveAs::Asset {
            name: "Wave".into(),
        },
    );
    let limp = studio.edit(approved.target, ClipAction::Delete { frame: 4 });
    let separate = studio.approve(
        &limp,
        ApproveAs::Asset {
            name: "Short wave".into(),
        },
    );
    assert!(studio.list().clips.iter().all(|clip| !clip.edited));

    let before = studio.open(approved.target);
    studio.replace_pose(clip, 1, body(30, 53));
    let picture = [ClipChange::Picture { frame: 2 }];
    assert_eq!(
        studio
            .list()
            .clips
            .iter()
            .map(|clip| (clip.name.as_str(), clip.edited))
            .collect::<Vec<_>>(),
        [("Short wave", false), ("Wave", true)]
    );
    let changed = studio.open(approved.target);
    assert_eq!(changed.changes, picture);
    assert_ne!(
        changed.edit.frames[1].picture,
        changed.base.frames[1].picture
    );
    assert_eq!(changed.base, approved.base);
    // An approval of the clip without this picture is out of date.
    assert_eq!(
        studio
            .try_approve(&before, ApproveAs::Revision, Uuid::new_v4())
            .unwrap_err(),
        ClipError::EditStale
    );
    assert!(studio.open(separate.target).changes.is_empty());

    let discarded = studio.edit(approved.target, ClipAction::Discard);
    assert!(discarded.changes.is_empty());
    assert_eq!(discarded.edit, approved.edit);
    assert_eq!(
        studio.edit(approved.target, ClipAction::Undo).changes,
        picture
    );
    let review = fs::read_dir(studio.folder().join("clip-reviews"))
        .unwrap()
        .next()
        .unwrap()
        .unwrap()
        .path();
    let readable = fs::read(&review).unwrap();
    fs::write(&review, b"{").unwrap();
    studio.reopen();
    assert!(studio.open(approved.target).changes.is_empty());
    fs::write(&review, readable).unwrap();

    let second = studio.approve(&studio.open(approved.target), ApproveAs::Revision);
    assert_eq!(second.base.frames, changed.edit.frames);
    studio.reopen();
    assert!(studio.open(approved.target).changes.is_empty());
    assert!(studio.list().clips.iter().all(|clip| !clip.edited));
}

/// Puts a file where a clip folder belongs, so nothing can be written there.
fn block(folder: &Path, name: &str) {
    let path = folder.join(name);
    if path.exists() {
        fs::rename(&path, folder.join(format!("{name}-moved"))).unwrap();
    }
    fs::write(path, b"in the way").unwrap();
}

fn unblock(folder: &Path, name: &str) {
    fs::remove_file(folder.join(name)).unwrap();
    let moved = folder.join(format!("{name}-moved"));
    if moved.exists() {
        fs::rename(moved, folder.join(name)).unwrap();
    }
}

#[test]
fn a_sprite_sheet_excludes_working_changes_even_when_the_edit_is_unsaved() {
    let studio = Studio::new();
    let candidate = studio.clip(ClipPreset::Custom, 4, STILL);
    let approved = studio.approve(
        &studio.open(candidate),
        ApproveAs::Asset {
            name: "Walk".into(),
        },
    );
    let target = approved.target;
    let (_, pristine) = studio.sprite_sheet(target, None).unwrap();
    studio.replace_pose(candidate, 1, body(30, 53));
    studio.open(target);
    let saved = studio.edit(target, ClipAction::Move { frame: 4, to: 0 });
    let edit_folder = studio.folder().join("clip-edits");
    let edit_path = fs::read_dir(edit_folder)
        .unwrap()
        .next()
        .unwrap()
        .unwrap()
        .path();
    let saved_bytes = fs::read(&edit_path).unwrap();
    let (sheet, picture) = studio.sprite_sheet(target, None).unwrap();
    assert_eq!(picture, pristine);
    assert!(saved.changes.contains(&ClipChange::Picture { frame: 2 }));
    assert_eq!(sheet.track, approved.base);
    assert_eq!(fs::read(&edit_path).unwrap(), saved_bytes);

    block(&studio.folder(), "clip-edits");
    let unsaved = studio.edit(target, ClipAction::Delete { frame: 1 });
    assert!(unsaved.unsaved.is_some());
    let (sheet, picture) = studio.sprite_sheet(target, None).unwrap();
    assert_eq!(picture, pristine);
    assert_eq!(sheet.track, approved.base);
    assert_eq!(studio.open(target), unsaved);
    unblock(&studio.folder(), "clip-edits");
    assert_eq!(fs::read(&edit_path).unwrap(), saved_bytes);
    assert_eq!(studio.edit(target, ClipAction::Undo).changes, saved.changes);
}

#[test]
fn a_sprite_sheet_can_pack_the_first_of_three_approved_revisions() {
    let mut studio = Studio::new();
    let clip = studio.clip(ClipPreset::Custom, 4, STILL);
    let first = studio.approve(
        &studio.open(clip),
        ApproveAs::Asset {
            name: "Walk".into(),
        },
    );
    let target = first.target;
    let (first_sheet, first_png) = studio.sprite_sheet(target, None).unwrap();
    let cut = studio.edit(target, ClipAction::Delete { frame: 2 });
    let second = studio.approve(&cut, ApproveAs::Revision);
    let cut = studio.edit(target, ClipAction::Delete { frame: 3 });
    let third = studio.approve(&cut, ApproveAs::Revision);
    studio.edit(target, ClipAction::Move { frame: 4, to: 0 });
    studio.reopen();

    let (older, picture) = studio
        .sprite_sheet(
            target,
            first.base.revision.map(|revision| revision.revision_id),
        )
        .unwrap();
    assert_eq!(picture, first_png);
    assert_eq!(older.file, first_sheet.file);
    assert_eq!(older.track, first.base);
    assert_eq!(
        older.revisions,
        [first.base, second.base, third.base.clone()].map(|track| track.revision.unwrap())
    );
    let (newest, newest_png) = studio.sprite_sheet(target, None).unwrap();
    assert_eq!(newest.track, third.base);
    assert_ne!(newest.file.path, older.file.path);
    assert_eq!(image::load_from_memory(&newest_png).unwrap().width(), 128);
    assert_eq!(
        studio.sprite_sheet(target, Some(Uuid::new_v4())),
        Err(ClipError::ClipUnavailable)
    );
    assert_eq!(
        studio.sprite_sheet(
            ClipTarget::Asset {
                asset_id: Uuid::new_v4()
            },
            None
        ),
        Err(ClipError::ClipUnavailable)
    );

    let edit = fs::read_dir(studio.folder().join("clip-edits"))
        .unwrap()
        .next()
        .unwrap()
        .unwrap()
        .path();
    fs::write(&edit, b"{").unwrap();
    assert_eq!(studio.sprite_sheet(target, None).unwrap().1, newest_png);
    assert_eq!(fs::read(edit).unwrap(), b"{");
    studio.projects.close();
    assert_eq!(
        studio.sprite_sheet(target, None),
        Err(ClipError::ProjectRequired)
    );
}

#[test]
fn a_sprite_sheet_retries_a_failed_write_and_leaves_matching_files_in_place() {
    let mut studio = Studio::new();
    let clip = studio.clip(ClipPreset::Walk, 4, STILL);
    let approved = studio.approve(
        &studio.open(clip),
        ApproveAs::Asset {
            name: "Walk".into(),
        },
    );
    let folder = studio.folder();
    block(&folder, "sprite-sheets");
    let (failed, preview) = studio.sprite_sheet(approved.target, None).unwrap();
    assert_eq!(failed.failure, Some(WriteFailure::WriteFailed));
    assert_eq!((failed.hard_edges, failed.colours), (true, 1));
    assert_eq!(
        image::load_from_memory(&preview)
            .unwrap()
            .into_rgba8()
            .get_pixel(26, 30),
        &knight_colour()
    );
    assert_eq!(
        fs::read(folder.join("sprite-sheets")).unwrap(),
        b"in the way"
    );
    unblock(&folder, "sprite-sheets");
    let (saved, picture) = studio.sprite_sheet(approved.target, None).unwrap();
    assert_eq!(saved.failure, None);
    assert_eq!(saved.file, failed.file);
    let path = folder.join(&saved.file.path);
    assert_eq!(fs::read(&path).unwrap(), preview);
    assert_eq!(picture, preview);
    let file = fs::File::options().write(true).open(&path).unwrap();
    let old_time = std::time::SystemTime::UNIX_EPOCH + Duration::from_secs(1_000_000_000);
    file.set_times(fs::FileTimes::new().set_modified(old_time))
        .unwrap();
    drop(file);
    let modified = fs::metadata(&path).unwrap().modified().unwrap();
    assert_eq!(
        studio.sprite_sheet(approved.target, None).unwrap(),
        (saved, picture)
    );
    assert_eq!(fs::metadata(&path).unwrap().modified().unwrap(), modified);

    let directory = path.parent().unwrap();
    let staging = directory.join(format!(".{}.tmp", Uuid::new_v4()));
    let user_file = directory.join(format!(".{}.tmp", Uuid::new_v4()));
    fs::write(&staging, &preview[..5]).unwrap();
    fs::write(&user_file, b"user's file").unwrap();
    studio.reopen();
    assert!(!staging.exists());
    assert_eq!(fs::read(user_file).unwrap(), b"user's file");
    assert_eq!(fs::read(path).unwrap(), preview);
}

#[test]
fn a_sprite_sheet_uses_the_reference_assets_current_ascii_name() {
    let studio = Studio::new();
    let clip = studio.clip(ClipPreset::Walk, 4, STILL);
    let approved = studio.approve(
        &studio.open(clip),
        ApproveAs::Asset {
            name: "Köprü".into(),
        },
    );
    let character = studio.projects.current().unwrap().generation_records[0]
        .approved_revision
        .as_ref()
        .unwrap();
    Library::new(&studio.root.path().join("library.sqlite3"))
        .rename_asset(
            &studio.projects,
            gameartcraft_core::library::RenameAssetInput {
                project_id: studio.project_id,
                asset_id: character.asset_id,
                name: "Şövalye Èğİ".into(),
            },
        )
        .unwrap();
    let (sheet, _) = studio.sprite_sheet(approved.target, None).unwrap();
    assert_eq!(sheet.reference_revision_id, character.revision_id);
    assert_eq!(sheet.file.name, "sovalye_egi_kopru.png");
    let ClipTarget::Asset { asset_id } = approved.target else {
        unreachable!()
    };
    let revision = approved.base.revision.unwrap().revision_id;
    assert_eq!(
        sheet.file.path,
        format!("sprite-sheets/{asset_id}.{revision}/sovalye_egi_kopru.png")
    );
}

#[test]
fn an_edit_the_disk_refuses_stays_in_memory_until_saved_or_dropped() {
    let mut studio = Studio::new();
    let clip = studio.clip(ClipPreset::Walk, 4, STILL);
    let delete = |frame| ClipAction::Delete { frame };
    let saved = studio.edit(clip, delete(2));
    block(&studio.folder(), "clip-edits");
    let unsaved = studio.edit(clip, delete(3));
    let failure = unsaved.unsaved.clone().unwrap();
    assert_eq!(failure.reason, WriteFailure::WriteFailed);
    assert_eq!(failure.changes, [ClipChange::Deleted { frame: 3 }]);
    assert_eq!(failure.saved, saved.changes);
    assert_eq!(unsaved.changes.len(), 2);
    assert_eq!(studio.open(clip), unsaved);
    assert_eq!(studio.edit(clip, ClipAction::Save), unsaved);
    // Going back to the base loses nothing that the disk still holds.
    let discarded = studio.edit(clip, ClipAction::Discard);
    assert_eq!(discarded.changes, []);
    assert_eq!(discarded.unsaved.unwrap().saved, saved.changes);
    studio.edit(clip, ClipAction::Undo);

    unblock(&studio.folder(), "clip-edits");
    let retried = studio.edit(clip, ClipAction::Save);
    assert_eq!(retried.unsaved, None);
    assert_eq!(retried.edit, unsaved.edit);
    studio.reopen();
    assert_eq!(studio.open(clip).edit, unsaved.edit);

    studio.edit(clip, ClipAction::Undo);
    block(&studio.folder(), "clip-edits");
    studio.edit(clip, delete(4));
    let dropped = studio.edit(clip, ClipAction::DropUnsaved);
    assert_eq!((dropped.unsaved, &dropped.edit), (None, &saved.edit));
    unblock(&studio.folder(), "clip-edits");
    studio.reopen();
    assert_eq!(studio.open(clip).edit, saved.edit);
}

#[test]
fn a_failed_approval_keeps_the_edit_and_publishes_nothing() {
    let mut studio = Studio::new();
    let clip = studio.clip(ClipPreset::Walk, 4, STILL);
    let edited = studio.edit(clip, ClipAction::Delete { frame: 2 });
    let walk = || ApproveAs::Asset {
        name: "Walk".into(),
    };
    block(&studio.folder(), "clips");
    let operation = Uuid::new_v4();
    assert_eq!(
        studio.try_approve(&edited, walk(), operation).unwrap_err(),
        ClipError::WriteFailed
    );
    assert_eq!(studio.open(clip), edited);
    assert!(studio.list().clips.is_empty());
    unblock(&studio.folder(), "clips");
    let staging = fs::read_dir(studio.folder()).unwrap().any(|entry| {
        let name = entry.unwrap().file_name();
        name.to_str().unwrap().ends_with(".tmp")
    });
    assert!(!staging);
    let approved = studio.try_approve(&edited, walk(), operation).unwrap();
    studio.reopen();
    assert_eq!(studio.open(clip).base, approved.base);
}

#[test]
fn an_interrupted_approval_is_cleaned_and_the_edit_survives() {
    let mut studio = Studio::new();
    let clip = studio.clip(ClipPreset::Walk, 4, STILL);
    let edited = studio.edit(clip, ClipAction::Delete { frame: 2 });
    let folder = studio.folder();
    let temporary = |name: &str| folder.join(name.replace("ID", &Uuid::new_v4().to_string()));
    let staging = temporary(".gameartcraft-ID.tmp");
    fs::create_dir(&staging).unwrap();
    fs::write(staging.join("pose-1.png"), &KNIGHT[..20]).unwrap();
    fs::write(staging.join("clip.json"), b"{\n  \"schemaVersion\": 1,").unwrap();
    let edit = temporary("clip-edits/.ID.tmp");
    fs::write(&edit, b"{\"schemaVersion\":1,\"cl").unwrap();
    // Files that only look similar belong to the user.
    let mixed = temporary(".gameartcraft-ID.tmp");
    fs::create_dir(&mixed).unwrap();
    fs::write(mixed.join("clip.json"), b"my notes").unwrap();
    let notes = temporary("clip-edits/.ID.tmp");
    fs::write(&notes, b"my notes").unwrap();
    studio.reopen();
    assert!(!staging.exists() && !edit.exists());
    assert_eq!(fs::read(mixed.join("clip.json")).unwrap(), b"my notes");
    assert_eq!(fs::read(notes).unwrap(), b"my notes");
    let reopened = studio.open(clip);
    assert_eq!(reopened.edit, edited.edit);
    assert_eq!(reopened.base.revision, None);
    assert_eq!(studio.list(), ClipList::default());
}

#[test]
fn an_edit_left_behind_by_its_own_approval_is_not_offered_again() {
    let mut studio = Studio::new();
    let clip = studio.clip(ClipPreset::Walk, 4, STILL);
    let walk = studio.approve(
        &studio.open(clip),
        ApproveAs::Asset {
            name: "Walk".into(),
        },
    );
    let edited = studio.edit(walk.target, ClipAction::Delete { frame: 2 });
    let ClipTarget::Asset { asset_id } = walk.target else {
        panic!("{:?}", walk.target)
    };
    let path = studio.folder().join(format!("clip-edits/{asset_id}.json"));
    let left_behind = fs::read(&path).unwrap();
    let second = studio.approve(&edited, ApproveAs::Revision);
    assert!(!path.exists());
    // The app stopped after the Revision appeared, before the file was removed.
    fs::write(&path, left_behind).unwrap();
    studio.reopen();
    let reopened = studio.open(walk.target);
    assert_eq!(reopened.base, second.base);
    assert!(reopened.changes.is_empty() && !reopened.can_undo);
    assert!(!studio.list().clips[0].edited);

    // A separate Asset takes the edit too, though this clip stays on R2.
    let edited = studio.edit(walk.target, ClipAction::Delete { frame: 3 });
    let left_behind = fs::read(&path).unwrap();
    studio.approve(
        &edited,
        ApproveAs::Asset {
            name: "Limp".into(),
        },
    );
    fs::write(&path, left_behind).unwrap();
    studio.reopen();
    let reopened = studio.open(walk.target);
    assert_eq!(reopened.base, second.base);
    assert!(reopened.changes.is_empty() && !reopened.can_undo);
    assert!(studio.list().clips.iter().all(|clip| !clip.edited));
    let next = studio.edit(walk.target, ClipAction::Delete { frame: 4 });
    studio.reopen();
    assert_eq!(studio.open(walk.target).edit, next.edit);
}

#[test]
fn a_damaged_or_newer_revision_is_reported_and_left_alone() {
    let mut studio = Studio::new();
    let name = |name: &str| ApproveAs::Asset { name: name.into() };
    let walk = studio.clip(ClipPreset::Walk, 4, STILL);
    let first = studio.approve(&studio.open(walk), name("Walk"));
    let edited = studio.edit(first.target, ClipAction::Delete { frame: 2 });
    let second = studio.approve(&edited, ApproveAs::Revision);
    let wave = studio.clip(ClipPreset::Custom, 4, JUMP);
    studio.approve(&studio.open(wave), name("Wave"));
    let ClipTarget::Asset { asset_id } = first.target else {
        panic!("{:?}", first.target)
    };
    let revision = studio.folder().join(format!(
        "clips/{asset_id}.{}",
        second.base.revision.unwrap().revision_id
    ));
    let document = fs::read(revision.join("clip.json")).unwrap();
    let mut newer: Value = serde_json::from_slice(&document).unwrap();
    newer["schemaVersion"] = 2.into();
    let newer = serde_json::to_vec(&newer).unwrap();
    let picture = fs::read(revision.join("pose-1.png")).unwrap();
    for (file, original, damaged) in [
        ("clip.json", &document, newer.as_slice()),
        ("clip.json", &document, b"{".as_slice()),
        ("pose-1.png", &picture, KNIGHT),
    ] {
        let path = revision.join(file);
        fs::write(&path, damaged).unwrap();
        studio.reopen();
        let list = studio.list();
        assert_eq!(list.damaged, 1, "{file}");
        assert_eq!(list.clips.len(), 1);
        assert_eq!(list.clips[0].name, "Wave");
        for target in [first.target, walk] {
            assert_eq!(
                studio.try_open(target).unwrap_err(),
                ClipError::ClipUnavailable
            );
            assert_eq!(
                studio
                    .try_edit(target, ClipAction::Delete { frame: 1 })
                    .unwrap_err(),
                ClipError::ClipUnavailable
            );
        }
        assert_eq!(fs::read(&path).unwrap(), damaged);
        fs::write(&path, original).unwrap();
    }
    studio.reopen();
    assert_eq!(studio.open(first.target).base, second.base);
}

#[test]
fn a_clip_opens_read_only_while_its_working_edit_is_damaged_or_newer() {
    let mut studio = Studio::new();
    let clip = studio.clip(ClipPreset::Walk, 4, STILL);
    let walk = studio.approve(
        &studio.open(clip),
        ApproveAs::Asset {
            name: "Walk".into(),
        },
    );
    studio.edit(walk.target, ClipAction::Delete { frame: 2 });
    let ClipTarget::Asset { asset_id } = walk.target else {
        panic!("{:?}", walk.target)
    };
    let path = studio.folder().join(format!("clip-edits/{asset_id}.json"));
    let saved = fs::read(&path).unwrap();
    let newer = String::from_utf8(saved.clone())
        .unwrap()
        .replace("\"schemaVersion\":1", "\"schemaVersion\":2");
    for damaged in [b"{".as_slice(), newer.as_bytes()] {
        fs::write(&path, damaged).unwrap();
        studio.reopen();
        // The list reads the file; the opened clip remembers what it found.
        let listed = |studio: &Studio| {
            let list = studio.list();
            assert_eq!((list.clips.len(), list.damaged), (1, 0));
            (list.clips[0].edited, list.clips[0].edit_unreadable)
        };
        assert_eq!(listed(&studio), (false, true));
        let opened = studio.open(walk.target);
        assert!(opened.edit_unreadable && opened.changes.is_empty());
        assert_eq!(opened.base, walk.base);
        assert_eq!(listed(&studio), (false, true));
        for action in [ClipAction::Delete { frame: 1 }, ClipAction::Discard] {
            assert_eq!(
                studio.try_edit(walk.target, action).unwrap_err(),
                ClipError::EditUnreadable
            );
        }
        assert_eq!(
            studio
                .try_approve(
                    &opened,
                    ApproveAs::Asset {
                        name: "Limp".into()
                    },
                    Uuid::new_v4()
                )
                .unwrap_err(),
            ClipError::EditUnreadable
        );
        assert_eq!(fs::read(&path).unwrap(), damaged);
    }
    // Opening the clip again is enough once the file is readable.
    studio.open(walk.target);
    fs::write(&path, saved).unwrap();
    assert_eq!(order(&studio.open(walk.target).edit), [1, 3, 4]);
}

#[test]
fn a_closed_project_ends_clip_work() {
    let mut studio = Studio::new();
    let clip = studio.clip(ClipPreset::Walk, 4, STILL);
    studio.open(clip);
    let editor = studio
        .jobs
        .clip_editor(&studio.projects, studio.project_id)
        .unwrap();
    assert_eq!(
        studio
            .jobs
            .clip_editor(&studio.projects, Uuid::new_v4())
            .err(),
        Some(ClipError::ProjectRequired)
    );
    studio.projects.close();
    assert_eq!(
        editor
            .edit(clip, ClipAction::Delete { frame: 1 })
            .unwrap_err(),
        ClipError::ProjectRequired
    );
    assert!(!studio.folder().join("clip-edits").exists());
}
