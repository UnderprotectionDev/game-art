//! A temporary Project with an approved knight and generated clips with known
//! pixels, shared by the clip tests.
#![allow(dead_code, reason = "Each test file uses its own part")]

use gameartcraft_core::{
    ActionId,
    animations::{
        ClipOptions, ClipPlays, ClipPreset, ClipReviewAction, Motion, ReplacementChoice,
        ReplacementResult, ReplacementTarget,
        clip_editor::{
            ApproveAs, ApproveClipInput, ClipAction, ClipDocument, ClipError, ClipList, ClipTarget,
            OpenedClip, SpriteSheet, SpriteSheetInput,
        },
    },
    characters::{
        ApproveDirectionClipInput, ApproveViewInput, CharacterView, Facing, ProjectCharacters,
        ViewAnswers, ViewIntent, prepare_characters,
    },
    generation::{GenerationSettings, Grid, TargetSize},
    jobs::{AttemptRequest, GenerationProvider, Jobs, ProviderEvent, StartJob, TerminalOutcome},
    projects::Projects,
};
use image::{Rgba, RgbaImage};
use std::{
    collections::BTreeMap,
    fs,
    path::{Path, PathBuf},
    sync::Arc,
    thread,
    time::{Duration, Instant},
};
use uuid::Uuid;

/// Project content only. Windows denies reads of the active ownership lock.
pub fn files(folder: &Path) -> BTreeMap<PathBuf, Vec<u8>> {
    let mut found = BTreeMap::new();
    let mut pending = vec![folder.to_owned()];
    let lock = folder.join(".gameartcraft.lock");
    while let Some(dir) = pending.pop() {
        for entry in fs::read_dir(dir).unwrap() {
            let path = entry.unwrap().path();
            if path.is_dir() {
                pending.push(path);
            } else if path != lock {
                let bytes = fs::read(&path).unwrap();
                found.insert(path, bytes);
            }
        }
    }
    found
}

pub const KNIGHT: &[u8] = include_bytes!("../fixtures/approved-knight/assets/knight/revision.png");

pub const KNIGHT_ASSET: Uuid = Uuid::from_u128(0x81ca6336_3809_4716_a15d_1eaa75f5fe6b);
const KNIGHT_REVISION: Uuid = Uuid::from_u128(0xad5076db_896d_45ba_aa7d_8cf6c54c1f83);

/// Where a pose's block body stands in its 64 px cell. The body is 12 px wide
/// and 24 px high; `x` is its left column and `feet` its lowest row.
#[derive(Clone, Copy)]
pub struct Body {
    pub x: u32,
    pub feet: u32,
}

pub const fn body(x: u32, feet: u32) -> Body {
    Body { x, feet }
}

/// Every pose on row 53, so the default ground line is 54.
pub const STILL: [Body; 4] = [body(26, 53); 4];
/// Crouch, rise, peak and landing. The jump leaves the ground line at 54.
pub const JUMP: [Body; 4] = [body(26, 53), body(26, 43), body(26, 33), body(26, 53)];

pub fn knight_colour() -> Rgba<u8> {
    *image::load_from_memory(KNIGHT)
        .unwrap()
        .into_rgba8()
        .pixels()
        .find(|pixel| pixel[3] == 255)
        .unwrap()
}

pub fn draw(image: &mut RgbaImage, origin: (u32, u32), body: Body) {
    for y in body.feet - 23..=body.feet {
        for x in body.x..body.x + 12 {
            image.put_pixel(origin.0 + x, origin.1 + y, knight_colour());
        }
    }
}

pub fn png(image: &RgbaImage) -> Vec<u8> {
    let mut bytes = Vec::new();
    image
        .write_to(
            &mut std::io::Cursor::new(&mut bytes),
            image::ImageFormat::Png,
        )
        .unwrap();
    bytes
}

pub fn sheet(poses: &[Option<Body>; 4]) -> Vec<u8> {
    let mut image = RgbaImage::new(128, 128);
    for (index, pose) in (0..).zip(poses) {
        if let Some(body) = *pose {
            draw(&mut image, (index % 2 * 64, index / 2 * 64), body);
        }
    }
    png(&image)
}

pub struct Provider(pub PathBuf);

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

pub fn write_knight(folder: &Path, side: u32) -> Vec<u8> {
    use sha2::{Digest, Sha256};

    let path = folder.join("assets/knight/revision.png");
    let image = image::load_from_memory(KNIGHT).unwrap().into_rgba8();
    image::imageops::resize(&image, side, side, image::imageops::FilterType::Nearest)
        .save(&path)
        .unwrap();
    let bytes = fs::read(&path).unwrap();
    let sha = Sha256::digest(&bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<String>();
    let mut record: serde_json::Value = serde_json::from_slice(include_bytes!(
        "../fixtures/approved-knight/assets/knight/revision.generation.json"
    ))
    .unwrap();
    record["sha256"] = sha.clone().into();
    record["sourceSha256"] = sha.into();
    record["width"] = side.into();
    record["height"] = side.into();
    record["targetSize"] = serde_json::json!({ "width": side, "height": side });
    fs::write(
        path.with_extension("generation.json"),
        serde_json::to_vec(&record).unwrap(),
    )
    .unwrap();
    bytes
}

pub struct Studio {
    pub root: tempfile::TempDir,
    pub projects: Projects,
    pub jobs: Jobs,
    pub project_id: Uuid,
}

impl Studio {
    pub fn new() -> Self {
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join("project");
        let knight = folder.join("assets/knight");
        fs::create_dir_all(&knight).unwrap();
        fs::write(
            folder.join("gameartcraft.json"),
            include_bytes!("../fixtures/approved-knight/gameartcraft.json"),
        )
        .unwrap();
        write_knight(&folder, 64);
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

    pub fn folder(&self) -> PathBuf {
        self.root.path().join("project")
    }

    pub fn generate(&self, motion: Motion, image: &[u8]) -> ReplacementResult {
        let reference_revision_id = match &motion {
            Motion::Clip(ClipOptions {
                view: Some(view), ..
            }) => self.approved_view(view.facing),
            Motion::Replacement(target) => {
                let jobs = self.jobs.list(&self.projects).unwrap();
                let clip = jobs.iter().find(|job| job.id == target.clip_job_id);
                clip.unwrap().request.reference_revision_id
            }
            _ => Some(KNIGHT_REVISION),
        };
        self.run(
            StartJob {
                reference_revision_id,
                motion: Some(motion),
                ..self.request(64)
            },
            image,
        )
    }

    fn request(&self, size: u32) -> StartJob {
        StartJob {
            ui_kit: None,
            vfx: None,
            tileset: None,
            view: None,
            project_id: self.project_id,
            request_id: Uuid::new_v4(),
            prompt: "Knight walk".into(),
            candidate_count: 1,
            settings: Some(GenerationSettings {
                target_size: Some(TargetSize {
                    width: size,
                    height: size,
                }),
                grid: Grid::None,
                ..GenerationSettings::default()
            }),
            reference_revision_id: Some(KNIGHT_REVISION),
            references: None,
            motion: None,
            edit_revision_id: None,
            style_profile_id: None,
            palette_id: None,
            palette_lock: false,
        }
    }

    fn run(&self, input: StartJob, image: &[u8]) -> ReplacementResult {
        let folder = self.root.path().join("provider");
        fs::write(folder.join("image.png"), image).unwrap();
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

    fn characters(&self) -> ProjectCharacters {
        prepare_characters(&self.projects, self.project_id).unwrap()
    }

    fn approved_view(&self, wanted: Facing) -> Option<Uuid> {
        let views = self.characters().views(KNIGHT_ASSET).unwrap().views;
        views.into_iter().find_map(|view| match view {
            CharacterView::Approved {
                facing, revision, ..
            } if facing == wanted => Some(revision.revision_id),
            _ => None,
        })
    }

    /// The knight's approved still view, which its clips are drawn from.
    pub fn approve_view(&self, view: &ViewIntent) {
        if self.approved_view(view.facing).is_some() {
            return;
        }
        let knight = image::open(self.folder().join("assets/knight/revision.png"))
            .unwrap()
            .into_rgba8();
        let request = StartJob {
            view: Some(view.clone()),
            ..self.request(knight.width())
        };
        let result_id = self.run(request, &png(&knight)).result_id;
        let expected_sha256 = self
            .characters()
            .preview(result_id)
            .unwrap()
            .metadata
            .sha256;
        let input = ApproveViewInput {
            project_id: self.project_id,
            result_id,
            expected_sha256,
            answers: yes(view),
        };
        self.characters()
            .approve(input, ActionId::new(), Some(&self.jobs))
            .unwrap();
    }

    /// Approves a generated clip with the answers for its direction.
    pub fn approve_direction(&self, document: &ClipDocument, view: &ViewIntent) -> ClipDocument {
        let ClipTarget::Candidate { job_id, result_id } = document.target else {
            panic!("only a generated clip has a direction to check")
        };
        let input = ApproveDirectionClipInput {
            project_id: self.project_id,
            job_id,
            result_id,
            version: document.version,
            answers: yes(view),
            operation_id: Uuid::new_v4(),
        };
        self.characters().approve_clip(input, &self.jobs).unwrap()
    }

    pub fn clip(&self, preset: ClipPreset, frames: u8, poses: [Body; 4]) -> ClipTarget {
        let options = ClipOptions {
            preset,
            name: "Knight clip".into(),
            frames,
            plays: ClipPlays::Loop,
            view: None,
            step: None,
            reskin: None,
        };
        candidate(self.generate(Motion::Clip(options), &sheet(&poses.map(Some))))
    }

    pub fn try_open(&self, target: ClipTarget) -> Result<OpenedClip, ClipError> {
        self.jobs
            .clip_editor(&self.projects, self.project_id)?
            .open(target)
    }

    pub fn open(&self, target: ClipTarget) -> ClipDocument {
        self.try_open(target).unwrap().document
    }

    pub fn try_edit(
        &self,
        target: ClipTarget,
        action: ClipAction,
    ) -> Result<ClipDocument, ClipError> {
        self.jobs
            .clip_editor(&self.projects, self.project_id)?
            .edit(target, action)
    }

    pub fn edit(&self, target: ClipTarget, action: ClipAction) -> ClipDocument {
        self.try_edit(target, action).unwrap()
    }

    pub fn try_approve(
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
                reskin_review: None,
            })
    }

    pub fn approve(&self, document: &ClipDocument, approve_as: ApproveAs) -> ClipDocument {
        self.try_approve(document, approve_as, Uuid::new_v4())
            .unwrap()
    }

    /// Applies a newly generated picture for one pose in clip review.
    pub fn replace_pose(&self, clip: ClipTarget, pose: usize, body: Body) {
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

    pub fn list(&self) -> ClipList {
        self.jobs
            .clip_editor(&self.projects, self.project_id)
            .unwrap()
            .list()
            .unwrap()
    }

    pub fn sprite_sheet(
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
    pub fn reopen(&mut self) {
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

fn yes(view: &ViewIntent) -> ViewAnswers {
    ViewAnswers {
        facing: true,
        camera: true,
        equipment: vec![true; view.plan.equipment.len().max(1)],
    }
}

pub fn candidate(result: ReplacementResult) -> ClipTarget {
    ClipTarget::Candidate {
        job_id: result.job_id,
        result_id: result.result_id,
    }
}
