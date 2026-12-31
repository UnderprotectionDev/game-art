//! A temporary Project with one approved knight, and a provider that answers
//! tileset requests with sheets captured in 27.03 or edited copies of them.
#![allow(dead_code, reason = "Each test file uses its own part")]

use gameartcraft_core::{
    ActionId,
    assets::{Approval, ProjectAssetsInput, ResultMetadata},
    editing::{
        self, CleanupBrushStroke, CleanupInput, CleanupPoint, CleanupStroke, SaveCleanupInput,
    },
    generation::{ArtType, GenerationSettings, Grid, TargetSize},
    jobs::{
        AttemptRequest, GenerationJob, GenerationProvider, Jobs, ObservedInputImage, ProviderEvent,
        SlotStatus, StartJob, TerminalOutcome,
    },
    library::{Gallery, Library, SaveSetAsideInput},
    projects::Projects,
    tilesets::{
        ApproveTilesetInput, DeriveTilesetInput, Extras, FilledTile, GUIDE_GROUND,
        InspectedTileset, PlatformCheck, PlatformSet, TextureRepeat, TileNumber, Tileset,
        TilesetCandidate, TilesetContent, TilesetDetail, TilesetIntent, TilesetStep,
        TilesetWorkError,
    },
};
use image::{Rgba, RgbaImage};
use sha2::{Digest, Sha256};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    thread,
    time::{Duration, Instant},
};
use uuid::Uuid;

pub const KNIGHT_REVISION: &str = "ad5076db-896d-45ba-aa7d-8cf6c54c1f83";
pub const TILE: u32 = 32;

pub fn sha(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

pub fn fixture(name: &str) -> Vec<u8> {
    let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/tileset-strategy");
    fs::read(folder.join(name)).unwrap()
}

pub fn decode(bytes: &[u8]) -> RgbaImage {
    image::load_from_memory(bytes).unwrap().into_rgba8()
}

pub fn encode(image: &RgbaImage) -> Vec<u8> {
    let mut bytes = std::io::Cursor::new(Vec::new());
    image.write_to(&mut bytes, image::ImageFormat::Png).unwrap();
    bytes.into_inner()
}

/// The snow sheet with every drawing of some tiles painted over by the
/// background, as an answer that forgot them.
pub fn snow_without(tiles: &[u8]) -> Vec<u8> {
    let mut sheet = decode(&fixture("platform-snow-even.png"));
    let cell = f64::from(sheet.width()) / f64::from(GUIDE_GROUND.columns());
    for (column, row, tile) in GUIDE_GROUND.cells() {
        if !tiles.contains(&tile.get()) {
            continue;
        }
        let at = |index: u32| (f64::from(index) * cell).round() as u32;
        for y in at(row)..at(row + 1).min(sheet.height()) {
            for x in at(column)..at(column + 1).min(sheet.width()) {
                sheet.put_pixel(x, y, Rgba([255, 0, 255, 255]));
            }
        }
    }
    encode(&sheet)
}

pub fn tile(number: u8) -> TileNumber {
    TileNumber::new(number).unwrap()
}

/// What the provider was handed for one attempt.
#[derive(Clone)]
pub struct Sent {
    pub prompt: String,
    pub image: Option<Vec<u8>>,
}

struct Provider {
    folder: PathBuf,
    answers: Vec<Vec<u8>>,
    sent: Arc<Mutex<Vec<Sent>>>,
}

impl GenerationProvider for Provider {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        if !observe(ProviderEvent::BeforeSubmission) {
            return TerminalOutcome::UsageLimit;
        }
        let image = request.attached_pngs().first().map(|png| png.to_vec());
        let index = {
            let mut sent = self.sent.lock().unwrap();
            sent.push(Sent {
                prompt: request.provider_prompt(),
                image: image.clone(),
            });
            sent.len() - 1
        };
        let bound = || ("thread".to_owned(), "turn".to_owned());
        let (thread_id, turn_id) = bound();
        observe(ProviderEvent::Bound {
            thread_id,
            turn_id,
            artifact_root: self.folder.clone(),
            binary_version: "fixture".into(),
        });
        let (thread_id, turn_id) = bound();
        observe(ProviderEvent::ImageStarted {
            thread_id,
            turn_id,
            tool_id: "image".into(),
        });
        let path = self.folder.join(format!("{}.png", request.attempt_id));
        fs::write(&path, &self.answers[index % self.answers.len()]).unwrap();
        let (thread_id, turn_id) = bound();
        assert!(observe(ProviderEvent::ImageCompleted {
            thread_id,
            turn_id,
            tool_id: "image".into(),
            path,
            observed_input_images: image.map(|bytes| {
                vec![ObservedInputImage {
                    sha256: sha(&bytes),
                    matches_sent_reference: request.reference.is_some(),
                }]
            }),
        }));
        TerminalOutcome::Completed
    }
}

pub struct Studio {
    pub root: tempfile::TempDir,
    pub projects: Projects,
    pub jobs: Jobs,
    pub project_id: Uuid,
    sent: Arc<Mutex<Vec<Sent>>>,
}

impl Studio {
    pub fn new() -> Self {
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join("project");
        let approved = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/approved-knight");
        fs::create_dir_all(folder.join("assets/knight")).unwrap();
        for file in [
            "gameartcraft.json",
            "assets/knight/revision.png",
            "assets/knight/revision.generation.json",
        ] {
            fs::copy(approved.join(file), folder.join(file)).unwrap();
        }
        fs::create_dir(root.path().join("provider")).unwrap();
        let mut projects = Projects::default();
        let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
        let project_id = jobs.open_project(&mut projects, &folder).unwrap().id;
        Self {
            root,
            projects,
            jobs,
            project_id,
            sent: Arc::default(),
        }
    }

    pub fn folder(&self) -> PathBuf {
        self.root.path().join("project")
    }

    pub fn sent(&self) -> Vec<Sent> {
        self.sent.lock().unwrap().clone()
    }

    pub fn reopen(&mut self) {
        self.jobs
            .close_project(&mut self.projects, Duration::from_secs(10))
            .unwrap();
        let folder = self.folder();
        self.jobs.open_project(&mut self.projects, &folder).unwrap();
    }

    /// Open the Project on a device that never ran its jobs.
    pub fn lose_journal(&mut self) {
        self.jobs
            .close_project(&mut self.projects, Duration::from_secs(10))
            .unwrap();
        self.jobs = Jobs::new(&self.root.path().join("other-jobs.sqlite3")).unwrap();
        let folder = self.folder();
        self.jobs.open_project(&mut self.projects, &folder).unwrap();
    }

    pub fn start(
        &self,
        input: StartJob,
        answers: Vec<Vec<u8>>,
    ) -> Result<GenerationJob, gameartcraft_core::jobs::JobError> {
        self.sent.lock().unwrap().clear();
        let provider = Provider {
            folder: self.root.path().join("provider"),
            answers,
            sent: Arc::clone(&self.sent),
        };
        self.jobs.start(&self.projects, input, Arc::new(provider))
    }

    /// Start a job and wait until every slot has its picture.
    pub fn generate(&self, input: StartJob, answers: Vec<Vec<u8>>) -> GenerationJob {
        let id = self.start(input, answers).unwrap().id;
        let deadline = Instant::now() + Duration::from_secs(60);
        loop {
            let jobs = self.jobs.list(&self.projects).unwrap();
            let job = jobs.into_iter().find(|job| job.id == id).unwrap();
            if job
                .slots
                .iter()
                .all(|slot| slot.status() == SlotStatus::Succeeded)
            {
                return job;
            }
            assert!(Instant::now() < deadline, "{job:?}");
            thread::sleep(Duration::from_millis(5));
        }
    }

    /// A 32 px pixel art request of one candidate.
    pub fn request(&self, content: TilesetContent) -> StartJob {
        StartJob {
            project_id: self.project_id,
            request_id: Uuid::new_v4(),
            prompt: content.prompt(),
            candidate_count: 1,
            settings: Some(GenerationSettings {
                art_type: ArtType::PixelArt,
                target_size: Some(TargetSize {
                    width: TILE,
                    height: TILE,
                }),
                grid: Grid::None,
                transparent_background: matches!(content, TilesetContent::Platform { .. }),
            }),
            reference_revision_id: None,
            references: None,
            motion: None,
            ui_kit: None,
            vfx: None,
            tileset: Some(TilesetIntent {
                name: "Frozen cave".into(),
                content,
                replaces: None,
            }),
            view: None,
            edit_revision_id: None,
            style_profile_id: None,
            palette_id: None,
            palette_lock: false,
        }
    }
}

pub fn result_id(job: &GenerationJob, slot: usize) -> Uuid {
    let attempt = job.slots[slot].attempts.last().unwrap();
    attempt.candidate.as_ref().unwrap().result_id
}

pub fn platform(set: PlatformSet) -> TilesetContent {
    TilesetContent::Platform {
        surface: "Thick white snow".into(),
        inside: "Cold blue-grey stone".into(),
        set,
    }
}

pub fn texture(repeats: TextureRepeat) -> TilesetContent {
    TilesetContent::Texture {
        description: "Warm brown packed dirt".into(),
        repeats,
    }
}

impl Studio {
    pub fn tilesets(&self) -> gameartcraft_core::tilesets::ProjectTilesets {
        gameartcraft_core::tilesets::prepare_tilesets(&self.projects, self.project_id).unwrap()
    }

    pub fn list(&self) -> Vec<Tileset> {
        self.tilesets().list().unwrap()
    }

    /// The only candidate of the only tileset.
    pub fn candidate(&self) -> TilesetCandidate {
        let [tileset] = self.list().try_into().ok().unwrap();
        let [candidate] = tileset.candidates.try_into().ok().unwrap();
        candidate
    }

    pub fn inspect(&self, result_id: Uuid) -> InspectedTileset {
        self.tilesets().inspect(result_id).unwrap()
    }

    pub fn derive_input(&self, result_id: Uuid, step: TilesetStep) -> DeriveTilesetInput {
        DeriveTilesetInput {
            project_id: self.project_id,
            result_id,
            expected_sha256: self.inspect(result_id).inspection.sha256,
            step,
        }
    }

    pub fn derive(
        &self,
        result_id: Uuid,
        step: TilesetStep,
    ) -> Result<ResultMetadata, TilesetWorkError> {
        let input = self.derive_input(result_id, step);
        self.tilesets().derive(input, ActionId::new())
    }

    pub fn approve_input(&self, result_id: Uuid) -> ApproveTilesetInput {
        ApproveTilesetInput {
            project_id: self.project_id,
            result_id,
            expected_sha256: self.inspect(result_id).inspection.sha256,
            name: Some("Frozen cave".into()),
            accept_faults: false,
            operation_id: None,
        }
    }

    pub fn approve(&self, input: ApproveTilesetInput) -> Result<Approval, TilesetWorkError> {
        self.tilesets().approve(input, ActionId::new())
    }

    pub fn read(&self, relative: &Path) -> Vec<u8> {
        fs::read(self.folder().join(relative)).unwrap()
    }

    /// Erase a square of pixels, as a cleanup saved in the Editor.
    pub fn erase(&self, result_id: Uuid, x: u32, y: u32, size: u32) -> ResultMetadata {
        let input = CleanupInput {
            project_id: self.project_id,
            result_id,
            strokes: vec![CleanupStroke::Brush(CleanupBrushStroke {
                size,
                paths: vec![vec![CleanupPoint { x, y }]],
                clip: None,
            })],
        };
        let preview = editing::preview_cleanup(&self.projects, input.clone()).unwrap();
        let saved = SaveCleanupInput {
            input,
            expected_sha256: preview.metadata.sha256,
        };
        editing::apply_cleanup(&self.projects, saved).unwrap()
    }

    pub fn gallery(&self) -> Gallery {
        let library = Library::new(self.root.path());
        let input = ProjectAssetsInput {
            project_id: self.project_id,
        };
        library.list(&self.projects, input).unwrap()
    }

    pub fn set_aside(&self, result_id: Uuid, set_aside: bool) {
        let input = SaveSetAsideInput {
            project_id: self.project_id,
            result_ids: vec![result_id],
            set_aside,
        };
        Library::new(self.root.path())
            .save_set_aside(&self.projects, input)
            .unwrap();
    }
}

pub fn detail(tileset: &InspectedTileset) -> (PlatformSet, Extras, &[FilledTile], &PlatformCheck) {
    match &tileset.inspection.detail {
        TilesetDetail::Platform {
            set,
            extras,
            filled,
            check,
            ..
        } => (*set, *extras, filled, check),
        TilesetDetail::Texture { .. } | TilesetDetail::Terrain { .. } => {
            panic!("Expected a platform set")
        }
    }
}

/// One cell of an atlas, counted from 0.
pub fn cell(atlas: &RgbaImage, index: u32) -> RgbaImage {
    let (x, y) = (index % 12 * TILE, index / 12 * TILE);
    image::imageops::crop_imm(atlas, x, y, TILE, TILE).to_image()
}
