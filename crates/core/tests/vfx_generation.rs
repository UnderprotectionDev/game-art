//! A described spell with saved parts, from the request to the files a game
//! reads. The provider hands out drawn sheets; nothing here asks a real AI.
#![cfg(any(unix, windows))]

use gameartcraft_core::{
    animations::{
        ClipPlays,
        clip_editor::{
            ApproveAs, ApproveClipInput, ClipDocument, ClipError, ClipTarget, OpenedClip,
            SpriteSheet, SpriteSheetInput,
        },
    },
    assets::{
        Candidate, DiscardCandidatesInput, DiscardError, ProjectAssetsInput, discard_candidates,
        import_png,
    },
    exports::{self, GodotClipStatus, GodotClipTiming, StartGodotClipInput},
    generation::{GenerationSettings, Grid, TargetSize},
    jobs::{
        AttemptRequest, GenerationJob, GenerationProvider, JobError, Jobs, ObservedInputImage,
        ProviderEvent, RetrySlot, SlotStatus, StartJob, TerminalOutcome,
    },
    library::Library,
    projects::Projects,
    vfx::{
        Pictured, ProjectVfx, VfxError, VfxIntent, VfxKind, VfxPart, VfxPartRole, VfxSendPreview,
        VfxSendPreviewInput, prepare_vfx,
    },
};
use image::{Rgba, RgbaImage, imageops};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    collections::BTreeSet,
    fs,
    path::PathBuf,
    sync::{Arc, Mutex},
    time::Duration,
};
use uuid::Uuid;

const GLOW: &[u8] = include_bytes!("fixtures/vfx/part_glow.png");
const RING: &[u8] = include_bytes!("fixtures/vfx/part_ring.png");
const SPARKS: &[u8] = include_bytes!("fixtures/vfx/part_sparks.png");
const JOINED: &[u8] = include_bytes!("fixtures/vfx/partsboard2.png");
/// Eight 96 px frames on a transparent background.
const SHEET: &[u8] = include_bytes!("fixtures/vfx/sheet_raw.png");
/// The same frames at twice the size over flat green.
const GREEN_SHEET: &[u8] = include_bytes!("fixtures/vfx/green-sheet.png");
const GREEN: [u8; 3] = [0, 177, 64];
const PROMPT: &str = "A blue ring of light opens and fades";
const GODOT_PROJECT: &str =
    include_str!("../../../apps/desktop/tests/fixtures/godot-delivery/project.godot");

fn sha(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

fn decode(png: &[u8]) -> RgbaImage {
    image::load_from_memory(png).unwrap().into_rgba8()
}

fn encode(image: &RgbaImage) -> Vec<u8> {
    let mut bytes = Vec::new();
    image
        .write_to(
            &mut std::io::Cursor::new(&mut bytes),
            image::ImageFormat::Png,
        )
        .unwrap();
    bytes
}

/// The kit's frames, with nothing hidden in clear pixels.
fn kit_frames() -> Vec<RgbaImage> {
    let mut sheet = decode(SHEET);
    for pixel in sheet.pixels_mut().filter(|pixel| pixel[3] == 0) {
        *pixel = Rgba([0; 4]);
    }
    (0..8)
        .map(|frame| imageops::crop_imm(&sheet, frame * 96, 0, 96, 96).to_image())
        .collect()
}

fn side_by_side(frames: &[RgbaImage]) -> RgbaImage {
    let (width, height) = frames[0].dimensions();
    let mut sheet = RgbaImage::new(width * frames.len() as u32, height);
    for (index, frame) in (0..).zip(frames) {
        imageops::replace(&mut sheet, frame, index * i64::from(width), 0);
    }
    sheet
}

fn over(pixel: Rgba<u8>, background: [u8; 3]) -> [f64; 3] {
    let alpha = f64::from(pixel[3]) / 255.0;
    std::array::from_fn(|at| {
        f64::from(pixel[at]) * alpha + f64::from(background[at]) * (1.0 - alpha)
    })
}

#[derive(Clone, Debug, PartialEq)]
struct Sent {
    prompt: String,
    pictures: Vec<Vec<u8>>,
}

struct Provider {
    folder: PathBuf,
    sent: Mutex<Vec<Sent>>,
    /// The turns that fail before an image.
    failing: Mutex<usize>,
    /// Report the attached pictures as used.
    reports: bool,
}

impl GenerationProvider for Provider {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        observe(ProviderEvent::BeforeSubmission);
        let pictures: Vec<_> = request
            .attached_pngs()
            .into_iter()
            .map(<[u8]>::to_vec)
            .collect();
        let observed = pictures
            .iter()
            .map(|png| ObservedInputImage {
                sha256: sha(png),
                matches_sent_reference: true,
            })
            .collect();
        self.sent.lock().unwrap().push(Sent {
            prompt: request.provider_prompt(),
            pictures,
        });
        let thread_id = request.attempt_id.to_string();
        observe(ProviderEvent::Bound {
            thread_id: thread_id.clone(),
            turn_id: "turn".into(),
            artifact_root: self.folder.clone(),
            binary_version: "fixture".into(),
        });
        {
            let mut failing = self.failing.lock().unwrap();
            if *failing > 0 {
                *failing -= 1;
                return TerminalOutcome::Failed;
            }
        }
        observe(ProviderEvent::ImageStarted {
            thread_id: thread_id.clone(),
            turn_id: "turn".into(),
            tool_id: "image".into(),
        });
        observe(ProviderEvent::ImageCompleted {
            thread_id,
            turn_id: "turn".into(),
            tool_id: "image".into(),
            path: self.folder.join("image.png"),
            observed_input_images: self.reports.then_some(observed),
        });
        TerminalOutcome::Completed
    }
}

/// A Project with three saved effect parts.
struct Studio {
    root: tempfile::TempDir,
    projects: Projects,
    jobs: Jobs,
    project_id: Uuid,
    glow: Candidate,
    ring: Candidate,
    sparks: Candidate,
}

impl Studio {
    fn new() -> Self {
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join("project");
        fs::create_dir(&folder).unwrap();
        fs::create_dir(root.path().join("provider")).unwrap();
        let mut projects = Projects::default();
        let project_id = projects.create(&folder, "Spells").unwrap().id;
        let import = |name: &str, bytes: &[u8]| {
            let path = root.path().join(name);
            fs::write(&path, bytes).unwrap();
            import_png(&projects, ProjectAssetsInput { project_id }, &path).unwrap()
        };
        Self {
            glow: import("glow.png", GLOW),
            ring: import("ring.png", RING),
            sparks: import("sparks.png", SPARKS),
            jobs: Jobs::new(&root.path().join("jobs.sqlite3")).unwrap(),
            root,
            projects,
            project_id,
        }
    }

    fn folder(&self) -> PathBuf {
        self.root.path().join("project")
    }

    fn provider(&self, image: &[u8]) -> Provider {
        let folder = self.root.path().join("provider");
        fs::write(folder.join("image.png"), image).unwrap();
        Provider {
            folder,
            sent: Mutex::default(),
            failing: Mutex::default(),
            reports: true,
        }
    }

    fn all_parts(&self) -> Vec<VfxPart> {
        vec![
            part(&self.glow, VfxPartRole::Glow),
            part(&self.ring, VfxPartRole::Ring),
            part(&self.sparks, VfxPartRole::Sparks),
        ]
    }

    fn request(&self, parts: Vec<VfxPart>) -> StartJob {
        serde_json::from_value(json!({
            "projectId": self.project_id,
            "requestId": Uuid::new_v4(),
            "prompt": PROMPT,
            "candidateCount": 1,
            "settings": settings(96),
            "vfx": VfxIntent {
                effect: VfxKind::Aura,
                plays: ClipPlays::Loop,
                frames: 8,
                parts,
            },
        }))
        .unwrap()
    }

    fn run(&self, input: StartJob, provider: &Arc<Provider>) -> GenerationJob {
        let id = self
            .jobs
            .start(&self.projects, input, provider.clone())
            .unwrap()
            .id;
        self.finished(id)
    }

    fn finished(&self, id: Uuid) -> GenerationJob {
        assert!(
            self.jobs
                .wait_for_project(self.project_id, Duration::from_secs(30))
        );
        let jobs = self.jobs.list(&self.projects).unwrap();
        jobs.into_iter().find(|job| job.id == id).unwrap()
    }

    /// Generates one effect of `frames` frames from a drawn `sheet`.
    fn effect(&self, sheet: &[u8], frames: u8, size: u32, parts: Vec<VfxPart>) -> ClipTarget {
        let mut input = self.request(parts);
        input.settings = Some(settings(size));
        input.vfx.as_mut().unwrap().frames = frames;
        let job = self.run(input, &Arc::new(self.provider(sheet)));
        ClipTarget::Candidate {
            job_id: job.id,
            result_id: candidate(&job).result_id,
        }
    }

    fn open(&self, target: ClipTarget) -> Result<OpenedClip, ClipError> {
        self.jobs
            .clip_editor(&self.projects, self.project_id)
            .unwrap()
            .open(target)
    }

    fn approve(&self, document: &ClipDocument, name: &str) -> ClipDocument {
        self.jobs
            .clip_editor(&self.projects, self.project_id)
            .unwrap()
            .approve(ApproveClipInput {
                project_id: self.project_id,
                target: document.target,
                version: document.version,
                approve_as: ApproveAs::Asset { name: name.into() },
                operation_id: Uuid::new_v4(),
                reskin_review: None,
            })
            .unwrap()
    }

    fn sprite_sheet(&self, asset_id: Uuid) -> (SpriteSheet, Vec<u8>) {
        self.jobs
            .clip_editor(&self.projects, self.project_id)
            .unwrap()
            .sprite_sheet(SpriteSheetInput {
                project_id: self.project_id,
                asset_id,
                revision_id: None,
            })
            .unwrap()
    }

    fn vfx(&self) -> ProjectVfx {
        prepare_vfx(&self.projects, self.project_id).unwrap()
    }

    fn preview(&self, request: &StartJob) -> Result<Pictured<VfxSendPreview>, VfxError> {
        self.vfx().send_preview(VfxSendPreviewInput {
            project_id: self.project_id,
            prompt: request.prompt.clone(),
            target_size: request.settings.unwrap().target_size.unwrap().width,
            vfx: request.vfx.clone().unwrap(),
        })
    }

    fn record(&self, candidate: &Candidate) -> Value {
        let path = self.folder().join(&candidate.record_path);
        serde_json::from_slice(&fs::read(path).unwrap()).unwrap()
    }

    /// Opens the Project again as a new start of the app would, after
    /// `change` to the saved jobs.
    fn restart(&mut self, change: impl FnOnce(&rusqlite::Connection)) {
        self.projects.close();
        let journal = self.root.path().join("jobs.sqlite3");
        change(&rusqlite::Connection::open(&journal).unwrap());
        self.jobs = Jobs::new(&journal).unwrap();
        let folder = self.folder();
        self.jobs.open_project(&mut self.projects, &folder).unwrap();
    }
}

fn settings(size: u32) -> GenerationSettings {
    GenerationSettings {
        target_size: Some(TargetSize {
            width: size,
            height: size,
        }),
        grid: Grid::None,
        ..GenerationSettings::default()
    }
}

fn part(candidate: &Candidate, role: VfxPartRole) -> VfxPart {
    VfxPart {
        result_id: candidate.result_id,
        role,
    }
}

fn candidate(job: &GenerationJob) -> &Candidate {
    let slot = &job.slots[0];
    assert_eq!(slot.status(), SlotStatus::Succeeded, "{slot:?}");
    slot.attempts.last().unwrap().candidate.as_ref().unwrap()
}

/// The picture of each Frame, in playing order.
fn drawn(opened: &OpenedClip) -> Vec<RgbaImage> {
    let track = &opened.document.base;
    track
        .frames
        .iter()
        .map(|frame| decode(&opened.pictures[&frame.picture]))
        .collect()
}

#[test]
fn three_parts_are_sent_as_one_joined_picture_with_the_shown_words() {
    let studio = Studio::new();
    let provider = Arc::new(studio.provider(SHEET));
    let request = studio.request(studio.all_parts());
    let preview = studio.preview(&request).unwrap();
    let job = studio.run(request.clone(), &provider);

    let sent = provider.sent.lock().unwrap();
    let [turn] = sent.as_slice() else {
        panic!("one Candidate is one request")
    };
    let [picture] = turn.pictures.as_slice() else {
        panic!("three parts are one picture")
    };
    assert_eq!(decode(picture), decode(JOINED));
    let expected = [
        "Left: the glow. Keep its shape and colour.",
        "Middle: the ring. Keep its shape and colour.",
        "Right: sparks. Use their colour only.",
        PROMPT,
        "8 frames in one row, looping. Transparent background, or flat #FF00FF if that is not possible.",
        "Pixel art aura for 96 x 96 pixel frames. Use equal square cells side by side. Center each frame in its cell. Leave the outer 10% of each cell empty on all four sides, even at peak brightness. Fade the glow completely before this margin so adjacent frames never touch. No text, grid lines or characters.",
        "Use the built-in image generation tool exactly once to create one final PNG image. Do not use scripts or draw a substitute image.",
    ];
    assert_eq!(preview.answer.text, expected);
    assert_eq!(turn.prompt, expected.join("\n\n"));
    assert_eq!(preview.answer.fallback_background, "#FF00FF");
    let shown = preview.answer.image.unwrap();
    assert_eq!(
        (shown.name, shown.width, shown.height),
        ("spell-parts.png", 420, 96)
    );
    assert_eq!(shown.picture, sha(picture));
    assert_eq!(&preview.pictures[&shown.picture], picture);

    let record = studio.record(candidate(&job));
    let generation = &record["generation"];
    assert_eq!(generation["prompt"], PROMPT);
    assert_eq!(generation["requestedSettings"]["vfx"], json!(request.vfx));
    assert_eq!(generation["sentSettings"]["prompt"], json!(turn.prompt));
    assert_eq!(
        generation["sentSettings"]["spellParts"],
        json!({ "version": 1, "sha256": sha(picture) })
    );
    let parts = [
        ("glow", &studio.glow),
        ("ring", &studio.ring),
        ("sparks", &studio.sparks),
    ]
    .map(|(role, part)| {
        json!({
            "role": role,
            "sourceId": part.source_id,
            "sourceVersion": part.result_id,
            "sha256": part.sha256,
        })
    });
    for field in ["references", "sentReferences", "usedReferences"] {
        assert_eq!(generation[field], json!(parts), "{field}");
    }
}

#[test]
fn fewer_parts_name_their_places_and_none_sends_words_only() {
    let studio = Studio::new();
    let mut parts = studio.all_parts();
    let mut request = studio.request(parts.clone());
    let words = |request: &StartJob| {
        let preview = studio.preview(request).unwrap().answer;
        (
            preview.image.map(|image| (image.width, image.height)),
            preview.text,
        )
    };

    parts.truncate(2);
    request.vfx.as_mut().unwrap().parts.clone_from(&parts);
    let (size, text) = words(&request);
    assert_eq!(size, Some((280, 96)));
    assert_eq!(text[0], "Left: the glow. Keep its shape and colour.");
    assert_eq!(text[1], "Right: the ring. Keep its shape and colour.");
    assert_eq!(text[2], PROMPT);

    parts.truncate(1);
    request.vfx.as_mut().unwrap().parts.clone_from(&parts);
    let (size, text) = words(&request);
    assert_eq!(size, Some((140, 96)));
    assert_eq!(text[0], "The picture: the glow. Keep its shape and colour.");
    assert_eq!(text[1], PROMPT);

    let intent = request.vfx.as_mut().unwrap();
    intent.parts.clear();
    intent.plays = ClipPlays::Once;
    intent.frames = 4;
    let (size, text) = words(&request);
    assert_eq!(size, None);
    assert_eq!(text[0], PROMPT);
    assert_eq!(
        text[1],
        "4 frames in one row, playing once. Transparent background, or flat #FF00FF if that is not possible."
    );

    let sheet = encode(&side_by_side(&kit_frames()[..4]));
    let provider = Arc::new(studio.provider(&sheet));
    let job = studio.run(request, &provider);
    let sent = provider.sent.lock().unwrap();
    assert_eq!(sent[0].pictures, Vec::<Vec<u8>>::new());
    assert_eq!(sent[0].prompt, text.join("\n\n"));
    let generation = studio.record(candidate(&job))["generation"].clone();
    assert_eq!(generation["references"], json!([]));
    assert_eq!(generation["sentSettings"].get("spellParts"), None);
}

#[test]
fn every_candidate_is_one_request_with_the_same_picture_and_words() {
    let studio = Studio::new();
    for count in 1..=4 {
        let provider = Arc::new(studio.provider(SHEET));
        let mut request = studio.request(studio.all_parts());
        request.candidate_count = count;
        let job = studio.run(request, &provider);
        let sent = provider.sent.lock().unwrap();
        assert_eq!(sent.len(), count as usize);
        assert!(sent.iter().all(|turn| *turn == sent[0]));
        assert!(
            job.slots
                .iter()
                .all(|slot| slot.status() == SlotStatus::Succeeded)
        );
    }
}

#[test]
fn a_missing_or_changed_part_never_reaches_the_provider() {
    let studio = Studio::new();
    let refused = |request: StartJob, error| {
        assert_eq!(
            studio
                .jobs
                .start_with_provider(&studio.projects, request, || panic!("refused request")),
            Err(error)
        );
    };
    let unknown = VfxPart {
        result_id: Uuid::new_v4(),
        role: VfxPartRole::Smoke,
    };
    let request = studio.request(vec![unknown]);
    assert_eq!(
        studio.preview(&request).err(),
        Some(VfxError::PartUnavailable)
    );
    refused(request, JobError::ArtifactUnavailable);

    let image = studio.folder().join(&studio.ring.image_path);
    fs::write(&image, GLOW).unwrap();
    let request = studio.request(studio.all_parts());
    assert_eq!(
        studio.preview(&request).err(),
        Some(VfxError::PartUnavailable)
    );
    refused(request.clone(), JobError::ArtifactUnavailable);
    fs::remove_file(&image).unwrap();
    refused(request, JobError::ArtifactUnavailable);

    let mut styled = studio.request(vec![]);
    styled.style_profile_id = Some(Uuid::new_v4());
    refused(styled, JobError::InvalidRequest);
    let mut coloured = studio.request(vec![]);
    coloured.palette_id = Some(Uuid::new_v4());
    refused(coloured, JobError::InvalidRequest);
    let twice = part(&studio.glow, VfxPartRole::Glow);
    refused(studio.request(vec![twice, twice]), JobError::InvalidRequest);
    assert!(studio.jobs.list(&studio.projects).unwrap().is_empty());
}

#[test]
fn a_retry_after_a_restart_sends_the_same_effect_again() {
    let mut studio = Studio::new();
    let provider = Arc::new(studio.provider(SHEET));
    *provider.failing.lock().unwrap() = 1;
    let request = studio.request(studio.all_parts());
    let job = studio.run(request.clone(), &provider);
    let slot = &job.slots[0];
    assert_eq!(slot.status(), SlotStatus::Failed);
    let retry = RetrySlot {
        project_id: studio.project_id,
        job_id: job.id,
        slot_id: slot.id,
        attempt_id: slot.attempts[0].id,
    };
    studio.restart(|_| {});
    studio
        .jobs
        .retry(&studio.projects, retry, provider.clone())
        .unwrap();
    let job = studio.finished(job.id);
    candidate(&job);
    assert_eq!(job.request, request);
    let sent = provider.sent.lock().unwrap();
    assert_eq!(sent.len(), 2);
    assert_eq!(sent[0], sent[1]);
}

#[test]
fn a_part_changed_after_the_first_try_stops_the_retry() {
    let studio = Studio::new();
    let provider = Arc::new(studio.provider(SHEET));
    *provider.failing.lock().unwrap() = 1;
    let job = studio.run(studio.request(studio.all_parts()), &provider);
    fs::write(studio.folder().join(&studio.ring.image_path), GLOW).unwrap();
    let slot = &job.slots[0];
    let retry = RetrySlot {
        project_id: studio.project_id,
        job_id: job.id,
        slot_id: slot.id,
        attempt_id: slot.attempts[0].id,
    };
    // Refused at once or when the attempt starts, but never sent.
    if studio
        .jobs
        .retry(&studio.projects, retry, provider.clone())
        .is_ok()
    {
        let job = studio.finished(job.id);
        assert_eq!(job.slots[0].status(), SlotStatus::Failed);
    }
    assert_eq!(provider.sent.lock().unwrap().len(), 1);
}

#[test]
fn an_image_the_journal_missed_is_recovered_as_the_same_effect() {
    let mut studio = Studio::new();
    let provider = Arc::new(studio.provider(SHEET));
    let job = studio.run(studio.request(studio.all_parts()), &provider);
    let forget = |journal: &rusqlite::Connection| {
        let changed = journal
            .execute(
                "UPDATE jobs SET snapshot = json_remove(snapshot, '$.slots[0].attempts[0].candidate', '$.slots[0].attempts[0].terminal')",
                [],
            )
            .unwrap();
        assert_eq!(changed, 1);
    };
    studio.restart(forget);
    let recovered = studio.finished(job.id);
    assert_eq!(
        recovered.slots[0].attempts[0].candidate,
        job.slots[0].attempts[0].candidate
    );
    assert_eq!(recovered.request, job.request);
    assert_eq!(provider.sent.lock().unwrap().len(), 1);
    let target = ClipTarget::Candidate {
        job_id: job.id,
        result_id: candidate(&job).result_id,
    };
    assert_eq!(drawn(&studio.open(target).unwrap()), kit_frames());
}

#[test]
fn the_library_offers_the_parts_but_never_the_sheet_as_one_picture() {
    let studio = Studio::new();
    studio.effect(SHEET, 8, 96, studio.all_parts());
    let gallery = Library::new(&studio.root.path().join("device"))
        .list(
            &studio.projects,
            ProjectAssetsInput {
                project_id: studio.project_id,
            },
        )
        .unwrap();
    let shown: BTreeSet<_> = gallery
        .candidates
        .iter()
        .chain(&gallery.imports)
        .map(|candidate| candidate.result.result_id)
        .collect();
    let parts = [&studio.glow, &studio.ring, &studio.sparks];
    assert_eq!(shown, parts.map(|part| part.result_id).into());
}

#[test]
fn a_transparent_sheet_opens_as_its_own_frames_pixel_for_pixel() {
    let studio = Studio::new();
    let target = studio.effect(SHEET, 8, 96, studio.all_parts());
    let opened = studio.open(target).unwrap();
    let track = &opened.document.base;
    assert_eq!(opened.document.origin.reference_revision_id, None);
    assert_eq!(track.plays, ClipPlays::Loop);
    assert!(track.frames.iter().all(|frame| frame.duration_ms == 80));
    let pictures: BTreeSet<_> = track.frames.iter().map(|frame| &frame.picture).collect();
    assert_eq!(pictures.len(), 8);
    let frames = drawn(&opened);
    assert_eq!(frames, kit_frames());
    let soft = frames
        .iter()
        .flat_map(RgbaImage::pixels)
        .filter(|pixel| (1..255).contains(&pixel[3]))
        .count();
    assert!(soft > 1000, "{soft} soft pixels");
}

#[test]
fn a_flat_green_sheet_keeps_the_glow_soft_and_the_ring_solid() {
    let studio = Studio::new();
    for parts in [studio.all_parts(), vec![]] {
        let known = !parts.is_empty();
        let target = studio.effect(GREEN_SHEET, 8, 96, parts);
        let frames = drawn(&studio.open(target).unwrap());
        let mut levels = BTreeSet::new();
        let mut worst = 0.0_f64;
        let (mut solid, mut kept, mut soft, mut hardened) = (0, 0, 0, 0);
        for (frame, raw) in frames.iter().zip(kit_frames()) {
            for (clean, raw) in frame.pixels().zip(raw.pixels()) {
                levels.insert(clean[3]);
                let (seen, expected) = (over(*clean, GREEN), over(*raw, GREEN));
                for at in 0..3 {
                    worst = worst.max((seen[at] - expected[at]).abs());
                }
                if raw[3] == 255 {
                    solid += 1;
                    // A solid colour one step from a part colour is also that
                    // colour, a little clear.
                    kept += usize::from(clean == raw || (known && clean[3] >= 242));
                } else if raw[3] > 0 {
                    soft += 1;
                    hardened += usize::from(clean[3] == 255);
                }
            }
        }
        println!(
            "own colours {known}: recomposed within {worst:.2}, {} alpha levels, {kept} of {solid} solid pixels kept, {hardened} of {soft} soft pixels hardened",
            levels.len()
        );
        // Alpha has 256 steps, so an exact own colour can miss by a little.
        assert!(worst < 2.0, "recomposed {worst}");
        assert!(levels.len() > 100, "{} alpha levels", levels.len());
        assert!(kept * 100 >= solid * 99, "{kept} of {solid}");
        // Without own colours a bright glow cannot be told from a solid one.
        assert!(!known || hardened * 100 < soft, "{hardened} of {soft}");
    }
}

/// Two parts of one colour each, and a sheet of `pixel` blocks on black.
fn on_black(studio: &Studio, colours: &[[u8; 3]], pixel: [u8; 3]) -> ClipTarget {
    let parts = colours
        .iter()
        .zip([VfxPartRole::Glow, VfxPartRole::Ring])
        .map(|([red, green, blue], role)| {
            let path = studio.root.path().join("flat.png");
            let flat = RgbaImage::from_pixel(96, 96, Rgba([*red, *green, *blue, 255]));
            fs::write(&path, encode(&flat)).unwrap();
            let project_id = studio.project_id;
            let imported = import_png(&studio.projects, ProjectAssetsInput { project_id }, &path);
            part(&imported.unwrap(), role)
        })
        .collect();
    let [red, green, blue] = pixel;
    let sheet = RgbaImage::from_fn(384, 96, |x, y| {
        if (30..60).contains(&(x % 96)) && (30..60).contains(&y) {
            Rgba([red, green, blue, 255])
        } else {
            Rgba([0, 0, 0, 255])
        }
    });
    studio.effect(&encode(&sheet), 4, 96, parts)
}

#[test]
fn a_pixel_two_part_colours_explain_equally_is_the_same_every_time() {
    let studio = Studio::new();
    let target = on_black(&studio, &[[15, 255, 16], [16, 255, 15]], [8, 128, 8]);
    let first = drawn(&studio.open(target).unwrap());
    for _ in 0..24 {
        assert_eq!(drawn(&studio.open(target).unwrap()), first);
    }
}

#[test]
fn a_nearly_solid_mix_of_a_part_colour_keeps_its_alpha() {
    let studio = Studio::new();
    // (15, 255, 16) at alpha 250 over black.
    let target = on_black(&studio, &[[15, 255, 16]], [15, 250, 16]);
    for frame in drawn(&studio.open(target).unwrap()) {
        assert_eq!(*frame.get_pixel(40, 40), Rgba([15, 255, 16, 250]));
    }
}

#[test]
fn every_column_of_an_uneven_sheet_is_in_exactly_one_frame() {
    let studio = Studio::new();
    let light = Rgba([90, 170, 255, 255]);
    let mut sheet = RgbaImage::new(385, 96);
    for frame in 0..4 {
        sheet.put_pixel(frame * 96 + 40, 40, light);
    }
    sheet.put_pixel(384, 20, light);
    let target = studio.effect(&encode(&sheet), 4, 96, vec![]);
    let lit = drawn(&studio.open(target).unwrap())
        .iter()
        .map(|frame| frame.pixels().filter(|pixel| pixel[3] > 0).count())
        .collect::<Vec<_>>();
    assert_eq!(lit, [1, 1, 1, 2]);
}

#[test]
fn a_closed_project_ends_a_preview_of_what_is_sent() {
    let mut studio = Studio::new();
    let request = studio.request(vec![]);
    let vfx = studio.vfx();
    studio.projects.close();
    let preview = vfx.send_preview(VfxSendPreviewInput {
        project_id: studio.project_id,
        prompt: request.prompt,
        target_size: 96,
        vfx: request.vfx.unwrap(),
    });
    assert_eq!(preview.err(), Some(VfxError::ProjectRequired));
}

#[test]
fn every_offered_frame_count_and_size_is_cut_from_any_row_of_squares() {
    let studio = Studio::new();
    let frames = kit_frames();
    for (count, size) in [(4_u8, 64), (6, 128), (8, 96)] {
        let row = side_by_side(&frames[..count.into()]);
        let mut taller = RgbaImage::new(row.width(), 400);
        imageops::replace(&mut taller, &row, 0, 200);
        for (sheet, name) in [(&row, "wide"), (&taller, "taller")] {
            let target = studio.effect(&encode(sheet), count, size, vec![]);
            let cut = drawn(&studio.open(target).unwrap());
            assert_eq!(cut.len(), usize::from(count), "{name}");
            assert!(cut.iter().all(|frame| frame.dimensions() == (size, size)));
            if size == 96 && name == "wide" {
                assert_eq!(cut, frames);
            }
            assert!(
                cut.iter()
                    .all(|frame| frame.pixels().any(|pixel| pixel[3] > 0))
            );
        }
    }
}

#[test]
fn a_frame_of_soft_pixels_is_art_and_an_empty_one_is_not() {
    let studio = Studio::new();
    let mut frames = kit_frames()[..4].to_vec();
    frames[3] = RgbaImage::new(96, 96);
    let empty = studio.effect(&encode(&side_by_side(&frames)), 4, 96, vec![]);
    assert!(matches!(
        studio.open(empty),
        Err(ClipError::ClipUnavailable)
    ));

    for x in 40..56 {
        for y in 40..56 {
            frames[3].put_pixel(x, y, Rgba([90, 170, 255, 9]));
        }
    }
    let soft = studio.effect(&encode(&side_by_side(&frames)), 4, 96, vec![]);
    let opened = studio.open(soft).unwrap();
    assert_eq!(drawn(&opened), frames);
    studio.approve(&opened.document, "Fading light");
}

#[test]
fn only_a_once_only_effect_can_end_on_a_clear_frame() {
    let mut studio = Studio::new();
    let mut frames = kit_frames()[..4].to_vec();
    frames[3] = RgbaImage::new(96, 96);
    let once = |frames: &[RgbaImage]| {
        let mut input = studio.request(vec![]);
        let intent = input.vfx.as_mut().unwrap();
        intent.frames = 4;
        intent.plays = ClipPlays::Once;
        let png = encode(&side_by_side(frames));
        let job = studio.run(input, &Arc::new(studio.provider(&png)));
        studio.open(ClipTarget::Candidate {
            job_id: job.id,
            result_id: candidate(&job).result_id,
        })
    };
    let opened = once(&frames).unwrap();
    assert_eq!(drawn(&opened), frames);
    for frame in &opened.document.base.frames {
        assert_eq!((frame.pivot.x, frame.pivot.y), (48, 48));
    }
    frames.swap(2, 3);
    assert!(matches!(once(&frames), Err(ClipError::ClipUnavailable)));
    let approved = studio.approve(&opened.document, "Fading spark");
    let ClipTarget::Asset { asset_id } = approved.target else {
        panic!()
    };
    let (sheet, png) = studio.sprite_sheet(asset_id);
    assert_eq!(sheet.track.frames.len(), 4);
    assert!(
        decode(&png)
            .enumerate_pixels()
            .all(|(x, _, p)| x < sheet.width * 3 / 4 || p[3] == 0)
    );
    studio.restart(|_| {});
    assert_eq!(
        studio.open(approved.target).unwrap().document.base,
        approved.base
    );
}

#[test]
fn an_approved_effect_is_a_sheet_of_eight_80_ms_frames_after_a_restart() {
    let mut studio = Studio::new();
    let target = studio.effect(SHEET, 8, 96, studio.all_parts());
    let approved = studio.approve(&studio.open(target).unwrap().document, "Blue ring");
    let ClipTarget::Asset { asset_id } = approved.target else {
        panic!("an approved effect is an Asset")
    };
    let (sheet, png) = studio.sprite_sheet(asset_id);
    assert_eq!(sheet.reference_revision_id, None);
    assert_eq!(sheet.failure, None);
    assert_eq!(sheet.track.frames.len(), 8);
    assert!(
        sheet
            .track
            .frames
            .iter()
            .all(|frame| frame.duration_ms == 80 && !frame.hidden)
    );
    assert_eq!(sheet.width, sheet.track.canvas.width * 8);
    let raster = decode(&png);
    for ((cell, frame), art) in (0..).zip(&sheet.track.frames).zip(kit_frames()) {
        let (width, height) = (sheet.track.canvas.width, sheet.height);
        let actual = imageops::crop_imm(&raster, cell * width, 0, width, height).to_image();
        let mut expected = RgbaImage::new(width, height);
        imageops::replace(
            &mut expected,
            &art,
            frame.position.x.into(),
            frame.position.y.into(),
        );
        assert_eq!(actual, expected, "frame {}", frame.id);
    }

    let before = studio.open(target).unwrap();
    studio.restart(|_| {});
    let after = studio.open(target).unwrap();
    assert_eq!(after.document.base, before.document.base);
    assert_eq!(after.pictures, before.pictures);
    assert_eq!(
        studio.open(approved.target).unwrap().document.base,
        approved.base
    );
    assert_eq!(studio.sprite_sheet(asset_id).1, png);
}

#[test]
fn an_approved_effect_is_delivered_to_a_godot_project() {
    let studio = Studio::new();
    let target = studio.effect(SHEET, 8, 96, vec![]);
    let approved = studio.approve(&studio.open(target).unwrap().document, "Blue ring");
    let ClipTarget::Asset { asset_id } = approved.target else {
        panic!("an approved effect is an Asset")
    };
    let revision_id = approved.base.revision.unwrap().revision_id;
    let game = studio.root.path().canonicalize().unwrap().join("game");
    fs::create_dir(&game).unwrap();
    fs::write(game.join("project.godot"), GODOT_PROJECT).unwrap();
    let godot = exports::prepare_godot(&studio.projects, studio.project_id).unwrap();
    godot.save_target(&game).unwrap();
    let preview = godot.clip(asset_id, revision_id).unwrap();
    assert_eq!((preview.clip.pivot.x, preview.clip.pivot.y), (48, 48));
    let delivery = godot
        .start_clip(&StartGodotClipInput {
            project_id: studio.project_id,
            asset_id,
            revision_id,
            replaces: None,
            seen: preview.seen,
            timing: GodotClipTiming::Clip,
        })
        .unwrap();
    godot.advance_clip(delivery.delivery_id).unwrap();
    let delivered = godot.advance_clip(delivery.delivery_id).unwrap();
    assert_eq!(delivered.status, GodotClipStatus::Delivered);
    let folder = game.join("gameartcraft");
    let frames = fs::read_to_string(folder.join("blue_ring.tres")).unwrap();
    assert_eq!(frames.matches("type=\"AtlasTexture\"").count(), 8);
    assert_eq!(
        fs::read(folder.join("blue_ring.png")).unwrap(),
        studio.sprite_sheet(asset_id).1
    );
}

#[test]
fn a_part_of_an_effect_cannot_be_discarded() {
    let studio = Studio::new();
    studio.effect(SHEET, 8, 96, vec![part(&studio.ring, VfxPartRole::Ring)]);
    let discard = |candidate: &Candidate| {
        discard_candidates(
            &studio.projects,
            DiscardCandidatesInput {
                project_id: studio.project_id,
                result_ids: vec![candidate.result_id],
            },
        )
        .map(|_| ())
    };
    assert!(matches!(discard(&studio.ring), Err(DiscardError::InUse)));
    discard(&studio.glow).unwrap();
}
