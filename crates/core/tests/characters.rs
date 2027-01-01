#![cfg(any(unix, windows))]
//! Direction views of one approved character, from the request to the review.

mod tileset_support;

use gameartcraft_core::{
    ActionId,
    assets::{self, Approval, ApprovalError, ApprovalInput, ConfirmImportInput, ResultMetadata},
    characters::{
        ApproveViewInput, CameraAngle, CarriedItem, CharacterView, CharacterViews,
        CharacterViewsInput, Facing, Held, ProjectCharacters, RejectViewInput, SavedView, Side,
        ViewAnswers, ViewChecks, ViewError, ViewIntent, ViewPlan, ViewPreview, ViewPreviewInput,
        ViewPreviewMetadata, ViewProblem, ViewRejection, prepare_characters,
    },
    editing::{
        self, ApplyPaletteLockInput, ApplyPaletteRemapInput, ApplyPixelGridInput, GridFit,
        PaletteRemapInput,
    },
    generation::{ArtType, GenerationSettings, Grid, RevisionReference, TargetSize},
    jobs::{
        AttemptRequest, GenerationJob, GenerationProvider, JobError, ProviderEvent, RetrySlot,
        SlotStatus, StartJob, TerminalOutcome,
    },
    styles::{self, SavePaletteInput},
};
use image::{Rgba, RgbaImage, imageops};
use serde_json::Value;
use std::{
    fs,
    path::PathBuf,
    sync::{Arc, Mutex, mpsc},
    thread,
    time::{Duration, Instant},
};
use tileset_support::{KNIGHT_REVISION, Studio, decode, encode, result_id, sha};
use uuid::Uuid;

const KNIGHT: &[u8] = include_bytes!("fixtures/approved-knight/assets/knight/revision.png");
const KNIGHT_ASSET: Uuid = Uuid::from_u128(0x81ca6336_3809_4716_a15d_1eaa75f5fe6b);
/// The lowest visible row of the knight.
const GROUND: u32 = 29;
const RED: Rgba<u8> = Rgba([180, 72, 73, 255]);

fn plan() -> ViewPlan {
    ViewPlan {
        camera: CameraAngle::HighTopDown,
        equipment: vec![
            CarriedItem {
                item: "Sword".into(),
                held: Held::Hand,
                side: Side::Right,
            },
            CarriedItem {
                item: "Shield".into(),
                held: Held::Arm,
                side: Side::Left,
            },
        ],
    }
}

/// The knight as a provider returns it, eight times larger.
fn knight() -> RgbaImage {
    imageops::resize(&decode(KNIGHT), 256, 256, imageops::FilterType::Nearest)
}

/// A block body on a 256 px answer, in pixels of a 32 px view.
fn body(image: &mut RgbaImage, columns: std::ops::Range<u32>, rows: std::ops::Range<u32>) {
    for y in rows.start * 8..rows.end * 8 {
        for x in columns.start * 8..columns.end * 8 {
            image.put_pixel(x, y, RED);
        }
    }
}

fn standing_on(ground: u32) -> Vec<u8> {
    let mut image = RgbaImage::new(256, 256);
    body(&mut image, 10..20, 5..ground + 1);
    encode(&image)
}

fn rejection(reason: ViewProblem) -> ViewRejection {
    ViewRejection {
        reason,
        note: "The shield is on the wrong arm".into(),
    }
}

fn answers() -> ViewAnswers {
    ViewAnswers {
        facing: true,
        camera: true,
        equipment: vec![true, true],
    }
}

fn wait(studio: &Studio, job_id: Uuid, status: SlotStatus) -> GenerationJob {
    let deadline = Instant::now() + Duration::from_secs(20);
    loop {
        let jobs = studio.jobs.list(&studio.projects).unwrap();
        let job = jobs.into_iter().find(|job| job.id == job_id).unwrap();
        if job.slots[0].status() == status {
            return job;
        }
        assert!(Instant::now() < deadline, "{job:?}");
        thread::sleep(Duration::from_millis(5));
    }
}

/// Answers with one picture and a chosen end. A held answer waits first.
struct Scripted {
    folder: PathBuf,
    answer: Option<Vec<u8>>,
    terminal: TerminalOutcome,
    hold: Option<Mutex<mpsc::Receiver<()>>>,
}

impl GenerationProvider for Scripted {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        observe(ProviderEvent::BeforeSubmission);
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

trait Views {
    fn characters(&self) -> ProjectCharacters;
    fn views(&self) -> CharacterViews;
    fn view_request(&self, facing: Facing) -> StartJob;
    fn scripted(&self, answer: Option<Vec<u8>>, terminal: TerminalOutcome) -> Scripted;
    fn draw(&self, facing: Facing, answer: Vec<u8>) -> Uuid;
    fn preview(&self, result_id: Uuid) -> Result<ViewPreview, ViewError>;
    fn approve_input(&self, result_id: Uuid) -> ApproveViewInput;
    fn approve_view(&self, result_id: Uuid) -> Approval;
    fn reject(&self, result_id: Uuid, rejection: ViewRejection)
    -> Result<ViewRejection, ViewError>;
    fn approve_picture(
        &self,
        picture: &ResultMetadata,
        parent: Option<RevisionReference>,
    ) -> ApprovalInput;
    fn on_grid(&self, result_id: Uuid) -> ResultMetadata;
    fn import(&self, art_type: ArtType, image: &RgbaImage) -> ResultMetadata;
    fn character(&self, art_type: ArtType, image: &RgbaImage) -> Uuid;
}

impl Views for Studio {
    fn characters(&self) -> ProjectCharacters {
        prepare_characters(&self.projects, self.project_id).unwrap()
    }

    fn views(&self) -> CharacterViews {
        self.characters().views(KNIGHT_ASSET).unwrap()
    }

    fn view_request(&self, facing: Facing) -> StartJob {
        StartJob {
            project_id: self.project_id,
            request_id: Uuid::new_v4(),
            prompt: "Knight view. A red cape".into(),
            candidate_count: 1,
            settings: Some(GenerationSettings {
                art_type: ArtType::PixelArt,
                target_size: Some(TargetSize {
                    width: 32,
                    height: 32,
                }),
                grid: Grid::None,
                transparent_background: true,
            }),
            reference_revision_id: Some(KNIGHT_REVISION.parse().unwrap()),
            references: None,
            motion: None,
            ui_kit: None,
            vfx: None,
            tileset: None,
            view: Some(ViewIntent {
                character_asset_id: KNIGHT_ASSET,
                character_name: "Knight".into(),
                facing,
                plan: plan(),
            }),
            edit_revision_id: None,
            style_profile_id: None,
            palette_id: None,
            palette_lock: false,
        }
    }

    fn scripted(&self, answer: Option<Vec<u8>>, terminal: TerminalOutcome) -> Scripted {
        Scripted {
            folder: self.root.path().join("provider"),
            answer,
            terminal,
            hold: None,
        }
    }

    fn draw(&self, facing: Facing, answer: Vec<u8>) -> Uuid {
        result_id(&self.generate(self.view_request(facing), vec![answer]), 0)
    }

    fn preview(&self, result_id: Uuid) -> Result<ViewPreview, ViewError> {
        self.characters().preview(result_id)
    }

    fn approve_input(&self, result_id: Uuid) -> ApproveViewInput {
        ApproveViewInput {
            project_id: self.project_id,
            result_id,
            expected_sha256: self.preview(result_id).unwrap().metadata.sha256,
            answers: answers(),
        }
    }

    fn approve_view(&self, result_id: Uuid) -> Approval {
        let input = Views::approve_input(self, result_id);
        self.characters()
            .approve(input, ActionId::new(), Some(&self.jobs))
            .unwrap()
    }

    fn reject(
        &self,
        result_id: Uuid,
        rejection: ViewRejection,
    ) -> Result<ViewRejection, ViewError> {
        self.characters().reject(RejectViewInput {
            project_id: self.project_id,
            result_id,
            rejection,
        })
    }

    fn approve_picture(
        &self,
        picture: &ResultMetadata,
        parent: Option<RevisionReference>,
    ) -> ApprovalInput {
        ApprovalInput {
            project_id: self.project_id,
            result_id: picture.result_id,
            expected_sha256: picture.sha256.clone(),
            prepared: None,
            correction_parent: parent,
            name: Some("Archer".into()),
            tags: vec![],
            operation_id: None,
        }
    }

    fn on_grid(&self, result_id: Uuid) -> ResultMetadata {
        editing::apply_pixel_grid(
            &self.projects,
            ApplyPixelGridInput {
                sampling: None,
                project_id: self.project_id,
                result_id,
                target_size: TargetSize {
                    width: 32,
                    height: 32,
                },
                manual_grid: None,
                fit: GridFit::Pad,
                palette_id: None,
                alpha_threshold: None,
                guide_revision_id: None,
                colors: None,
                trim: false,
            },
        )
        .unwrap()
        .candidate
    }

    fn import(&self, art_type: ArtType, image: &RgbaImage) -> ResultMetadata {
        let path = self.root.path().join("import.png");
        let bytes = encode(image);
        fs::write(&path, &bytes).unwrap();
        let input = ConfirmImportInput {
            project_id: self.project_id,
            art_type: Some(art_type),
            target_size: None,
        };
        assets::import_confirmed_png(&self.projects, input, &path, &sha(&bytes)).unwrap()
    }

    fn character(&self, art_type: ArtType, image: &RgbaImage) -> Uuid {
        let imported = self.import(art_type, image);
        let input = self.approve_picture(&imported, None);
        assets::approve(&self.projects, input).unwrap().asset_id
    }
}

fn state(views: &CharacterViews, facing: Facing) -> Option<&CharacterView> {
    views.views.iter().find(|view| match view {
        CharacterView::InReview { facing: seen, .. }
        | CharacterView::Rejected { facing: seen, .. }
        | CharacterView::Approved { facing: seen, .. } => *seen == facing,
    })
}

#[test]
fn a_direction_is_one_request_that_tells_camera_facing_and_equipment_apart() {
    let studio = Studio::new();
    let before = studio.views();
    assert_eq!(before.revision.revision_id.to_string(), KNIGHT_REVISION);
    assert_eq!(
        (before.revision_number, before.name.as_str()),
        (1, "Asset 81ca6336")
    );
    assert_eq!((before.colors, before.ground_row), (8, GROUND));
    assert_eq!((before.palette, before.plan), (None, None));
    assert!(before.views.is_empty());

    let result_id = studio.draw(Facing::E, encode(&knight()));

    let [sent] = studio.sent().try_into().ok().unwrap();
    assert_eq!(sent.image.as_deref(), Some(KNIGHT));
    for words in [
        "Camera: high above the character",
        "Facing: east.",
        "- Sword: in its own right hand. In this view the right hand is on the near side",
        "- Shield: on its own left arm. In this view the left arm is on the far side",
        "Do not mirror or flip",
        "transparent margins",
        "32 by 32 pixels",
        "reference silhouette is 29 of 32 pixels tall",
        "margins in grid pixels: top 1, bottom 2",
        "flat horizontal baseline",
    ] {
        assert!(sent.prompt.contains(words), "{words}: {}", sent.prompt);
    }
    assert!(sent.prompt.ends_with("\n\nKnight view. A red cape"));

    let after = studio.views();
    assert_eq!(after.plan, Some(plan()));
    assert!(matches!(
        after.views.as_slice(),
        [CharacterView::InReview { facing: Facing::E, result_id: seen, .. }] if *seen == result_id
    ));
}

#[test]
fn an_approved_view_is_the_prepared_picture_that_was_reviewed() {
    let studio = Studio::new();
    // A shade next to the red of the knight, and feet four rows too high.
    let mut answer = RgbaImage::new(256, 256);
    body(&mut answer, 10..20, 5..GROUND - 3);
    for pixel in answer.pixels_mut().filter(|pixel| pixel[3] > 0) {
        *pixel = Rgba([182, 70, 75, 255]);
    }
    let job = studio.generate(studio.view_request(Facing::Nw), vec![encode(&answer)]);
    let raw = job.slots[0].attempts[0].candidate.as_ref().unwrap();
    let result_id = raw.result_id;

    let ViewPreview { metadata, png } = studio.preview(result_id).unwrap();
    let visible = 10 * (GROUND as usize - 8);
    assert_eq!(metadata.art_height, 21);
    assert_eq!(metadata.reference_art_height, 29);
    assert_eq!(
        metadata.checks,
        ViewChecks {
            size: TargetSize {
                width: 32,
                height: 32,
            },
            colors: 1,
            recolored_pixels: visible,
            ground_row: GROUND,
            ground_shift: 4,
        }
    );
    let picture = decode(&png);
    assert_eq!(picture.dimensions(), (32, 32));
    assert_eq!(
        picture.pixels().filter(|pixel| **pixel == RED).count(),
        visible
    );
    assert_eq!(*picture.get_pixel(10, GROUND), RED);
    assert_eq!(metadata.sha256, sha(&png));
    assert!(metadata.completed);

    // The other approvals never see the picture the review showed.
    let raw = studio.approve_picture(raw, None);
    assert_eq!(
        assets::approve(&studio.projects, raw),
        Err(ApprovalError::ArtifactUnavailable)
    );

    let approval = studio.approve_view(result_id);
    assert_eq!(studio.read(&approval.revision.image_path), png);
    let record: Value =
        serde_json::from_slice(&studio.read(&approval.revision.record_path)).unwrap();
    assert_eq!(record["assetName"], "Knight, north-west view");
    let parameters = &record["local"]["parameters"];
    assert_eq!(record["local"]["operation"], "characterView");
    assert_eq!(parameters["referenceRevisionId"], KNIGHT_REVISION);
    assert_eq!(parameters["view"]["facing"], "nw");
    assert_eq!(parameters["view"]["plan"], serde_json::json!(plan()));
    assert_eq!(parameters["checks"], serde_json::json!(metadata.checks));
    let revision = RevisionReference {
        asset_id: approval.asset_id,
        revision_id: approval.revision_id,
        source_id: approval.revision.source_id,
        sha256: approval.revision.sha256,
    };
    assert_eq!(
        studio.views().views,
        [CharacterView::Approved {
            facing: Facing::Nw,
            revision,
            revision_number: 1,
        }]
    );
    // The Library groups a view with its character by this.
    let project = studio.projects.current_snapshot().unwrap().unwrap();
    let saved = project
        .generation_records
        .iter()
        .find(|entry| entry.result_id == approval.revision.result_id);
    assert_eq!(
        saved.and_then(|entry| entry.view.clone()),
        Some(SavedView {
            character_asset_id: KNIGHT_ASSET,
            character_name: "Knight".into(),
            facing: Facing::Nw,
        })
    );
}

/// Codex drew a real shield on a finer grid than the view. One sample per pixel
/// lost the arms of its cross.
#[test]
fn a_shield_emblem_between_two_pixels_keeps_its_shape() {
    const GOLD: Rgba<u8> = Rgba([240, 198, 106, 255]);
    let studio = Studio::new();
    let mut answer = RgbaImage::new(320, 320);
    let mut fill = |columns: std::ops::Range<u32>, rows: std::ops::Range<u32>, color| {
        for y in rows {
            for x in columns.clone() {
                answer.put_pixel(x, y, color);
            }
        }
    };
    fill(105..205, 65..295, Rgba([180, 72, 73, 255]));
    // Seven of ten source pixels wide, and split between two rows of the view.
    fill(147..154, 126..165, GOLD);
    fill(136..165, 141..148, GOLD);
    fill(136..165, 137..141, GOLD);
    let result_id = studio.draw(Facing::S, encode(&answer));
    let view = decode(&studio.preview(result_id).unwrap().png);
    let row = |y: u32| {
        view.rows()
            .nth(y as usize)
            .unwrap()
            .filter(|p| **p == GOLD)
            .count()
    };
    let widths: Vec<_> = (0..32).map(row).filter(|width| *width > 0).collect();
    let widest = widths.iter().max().unwrap();
    assert!(*widest >= 3, "{widths:?}");
    assert!(
        widths.first() < Some(widest) && widths.last() < Some(widest),
        "{widths:?}"
    );
}

#[test]
fn a_character_on_the_border_still_tells_its_height() {
    let studio = Studio::new();
    let mut picture = decode(KNIGHT);
    // The plume reaches the first row.
    let top = *picture.get_pixel(15, 1);
    picture.put_pixel(15, 0, if top[3] == 0 { RED } else { top });
    let asset_id = studio.character(ArtType::PixelArt, &picture);
    let views = studio.characters().views(asset_id).unwrap();
    let mut request = studio.view_request(Facing::E);
    request.view.as_mut().unwrap().character_asset_id = asset_id;
    request.reference_revision_id = Some(views.revision.revision_id);
    studio.generate(request, vec![encode(&knight())]);
    let prompt = &studio.sent()[0].prompt;
    assert!(
        prompt.contains("reference silhouette is 30 of 32 pixels tall"),
        "{prompt}"
    );
}

#[test]
fn an_edited_copy_of_a_view_is_approved_as_an_ordinary_picture() {
    let studio = Studio::new();
    let result_id = studio.draw(Facing::S, encode(&knight()));
    let edited = studio.on_grid(result_id);
    let input = studio.approve_picture(&edited, None);
    assert!(assets::approve(&studio.projects, input).is_ok());
    assert!(matches!(
        state(&studio.views(), Facing::S),
        Some(CharacterView::InReview { .. })
    ));
}

#[test]
fn a_rejected_direction_is_drawn_again_alone() {
    let mut studio = Studio::new();
    let north = studio.approve_view(studio.draw(Facing::N, encode(&knight())));
    let east = studio.approve_view(studio.draw(Facing::E, standing_on(GROUND)));
    let bytes = |studio: &Studio| {
        [&north, &east].map(|approval| {
            [
                &approval.revision.image_path,
                &approval.revision.record_path,
            ]
            .map(|path| studio.read(path))
        })
    };
    let saved = bytes(&studio);
    let west = studio.draw(Facing::W, encode(&knight()));
    let reason = rejection(ViewProblem::Equipment { index: 1 });
    assert_eq!(studio.reject(west, reason.clone()), Ok(reason.clone()));

    let approved = |views: &CharacterViews| {
        [Facing::N, Facing::E].map(|facing| state(views, facing).unwrap().clone())
    };
    let before = studio.views();
    assert!(matches!(
        state(&before, Facing::W),
        Some(CharacterView::Rejected { result_id, rejection: Some(seen), .. })
            if (*result_id, seen) == (west, &reason)
    ));
    assert_eq!(before.views.len(), 3);

    // Every state comes from the project's own records.
    studio.reopen();
    assert_eq!(studio.views(), before);
    studio.lose_journal();
    assert_eq!(studio.views(), before);

    let redone = studio.draw(Facing::W, standing_on(GROUND));
    assert_eq!(studio.sent().len(), 1);
    let after = studio.views();
    assert!(matches!(
        state(&after, Facing::W),
        Some(CharacterView::InReview { result_id, .. }) if *result_id == redone
    ));
    assert_eq!(approved(&after), approved(&before));
    assert_eq!(bytes(&studio), saved);

    studio.approve_view(redone);
    let done = studio.views();
    assert!(matches!(
        state(&done, Facing::W),
        Some(CharacterView::Approved { .. })
    ));
    assert_eq!(approved(&done), approved(&before));
    assert_eq!(bytes(&studio), saved);
}

#[test]
fn a_request_that_cannot_join_the_approved_views_is_refused() {
    let studio = Studio::new();
    studio.approve_view(studio.draw(Facing::S, encode(&knight())));
    let refused = |change: &dyn Fn(&mut StartJob)| {
        let mut input = studio.view_request(Facing::N);
        change(&mut input);
        let result = studio.start(input, vec![encode(&knight())]);
        assert_eq!(result.unwrap_err(), JobError::InvalidRequest);
        assert!(studio.sent().is_empty());
    };
    fn view(input: &mut StartJob) -> &mut ViewIntent {
        input.view.as_mut().unwrap()
    }
    refused(&|input| view(input).facing = Facing::S);
    refused(&|input| view(input).plan.camera = CameraAngle::Side);
    refused(&|input| {
        view(input).plan.equipment.pop();
    });
    refused(&|input| view(input).character_asset_id = Uuid::new_v4());
    refused(&|input| view(input).character_name = " Knight".into());
    refused(&|input| view(input).plan.equipment[0].item = "x".repeat(25));
    refused(&|input| input.candidate_count = 2);
    refused(&|input| input.reference_revision_id = None);
    refused(&|input| input.palette_id = Some(Uuid::new_v4()));
    refused(&|input| {
        input.settings.as_mut().unwrap().target_size = Some(TargetSize {
            width: 64,
            height: 64,
        });
    });
    refused(&|input| input.settings.as_mut().unwrap().transparent_background = false);
    let accepted = studio.view_request(Facing::N);
    studio.generate(accepted, vec![encode(&knight())]);
}

#[test]
fn a_direction_in_flight_is_not_drawn_twice() {
    let studio = Studio::new();
    let (release, hold) = mpsc::channel();
    let held = Scripted {
        hold: Some(Mutex::new(hold)),
        ..studio.scripted(Some(encode(&knight())), TerminalOutcome::Completed)
    };
    let held = Arc::new(held);
    let first = studio.view_request(Facing::S);
    let start = |input: StartJob| studio.jobs.start(&studio.projects, input, held.clone());
    let job = start(first.clone()).unwrap();
    assert_eq!(
        start(studio.view_request(Facing::S)).unwrap_err(),
        JobError::InvalidRequest
    );
    // The same request sent again is the same job.
    assert_eq!(start(first).unwrap().id, job.id);
    let other = start(studio.view_request(Facing::N)).unwrap();
    release.send(()).unwrap();
    release.send(()).unwrap();
    wait(&studio, job.id, SlotStatus::Succeeded);
    wait(&studio, other.id, SlotStatus::Succeeded);
    assert_eq!(studio.views().views.len(), 2);
}

#[test]
fn a_failed_direction_is_retried_until_another_picture_is_approved() {
    let studio = Studio::new();
    let failing = Arc::new(studio.scripted(None, TerminalOutcome::Failed));
    let fail = |facing| {
        let input = studio.view_request(facing);
        let job = studio
            .jobs
            .start(&studio.projects, input, failing.clone())
            .unwrap();
        let job = wait(&studio, job.id, SlotStatus::Failed);
        RetrySlot {
            project_id: studio.project_id,
            job_id: job.id,
            slot_id: job.slots[0].id,
            attempt_id: job.slots[0].attempts[0].id,
        }
    };
    let retry = |slot| {
        let answer = studio.scripted(Some(encode(&knight())), TerminalOutcome::Completed);
        studio.jobs.retry(&studio.projects, slot, Arc::new(answer))
    };
    let (south, north) = (fail(Facing::S), fail(Facing::N));
    assert!(studio.views().views.is_empty());
    retry(south).unwrap();
    wait(&studio, south.job_id, SlotStatus::Succeeded);
    studio.approve_view(studio.draw(Facing::N, encode(&knight())));
    assert_eq!(retry(north).unwrap_err(), JobError::RetryNotEligible);
}

#[test]
fn an_approval_needs_the_seen_picture_and_every_answer() {
    let studio = Studio::new();
    let result_id = studio.draw(Facing::S, encode(&knight()));
    let input = Views::approve_input(&studio, result_id);
    let approve = |input: &ApproveViewInput, action| {
        studio
            .characters()
            .approve(input.clone(), action, Some(&studio.jobs))
    };

    let changed = ApproveViewInput {
        expected_sha256: "0".repeat(64),
        ..input.clone()
    };
    assert_eq!(
        approve(&changed, ActionId::new()),
        Err(ViewError::ViewChanged)
    );
    for incomplete in [
        ViewAnswers {
            equipment: vec![true],
            ..answers()
        },
        ViewAnswers {
            equipment: vec![true, false],
            ..answers()
        },
        ViewAnswers {
            facing: false,
            ..answers()
        },
    ] {
        let input = ApproveViewInput {
            answers: incomplete,
            ..input.clone()
        };
        assert_eq!(
            approve(&input, ActionId::new()),
            Err(ViewError::ReviewIncomplete)
        );
    }

    // A rejected picture has to be restored first, and that takes the reason.
    studio
        .reject(result_id, rejection(ViewProblem::Camera {}))
        .unwrap();
    assert_eq!(
        approve(&input, ActionId::new()),
        Err(ViewError::ViewChanged)
    );
    studio.set_aside(result_id, false);
    assert!(matches!(
        state(&studio.views(), Facing::S),
        Some(CharacterView::InReview { .. })
    ));
    studio.set_aside(result_id, true);
    assert!(matches!(
        state(&studio.views(), Facing::S),
        Some(CharacterView::Rejected {
            rejection: None,
            ..
        })
    ));
    studio.set_aside(result_id, false);

    let action = ActionId::new();
    let approval = approve(&input, action).unwrap();
    assert_eq!(approve(&input, action), Ok(approval));
    assert_eq!(
        approve(&input, ActionId::new()),
        Err(ViewError::AlreadyApproved)
    );
    assert_eq!(
        studio.reject(result_id, rejection(ViewProblem::Facing {})),
        Err(ViewError::AlreadyApproved)
    );

    // An action that already approved another view cannot name a second one.
    let north = Views::approve_input(&studio, studio.draw(Facing::N, encode(&knight())));
    assert_eq!(approve(&north, action), Err(ViewError::ActionConflict));
}

#[test]
fn a_verified_picture_is_approved_however_its_turn_ended() {
    let studio = Studio::new();
    let cut_off = |terminal| Arc::new(studio.scripted(Some(encode(&knight())), terminal));
    let job = studio
        .jobs
        .start(
            &studio.projects,
            studio.view_request(Facing::W),
            cut_off(TerminalOutcome::Interrupted),
        )
        .unwrap();
    let job = wait(&studio, job.id, SlotStatus::CandidateTurnIncomplete);
    let west = tileset_support::result_id(&job, 0);
    assert!(studio.preview(west).unwrap().metadata.completed);

    // The picture waits for a decision, so no second one is paid for.
    let retry = RetrySlot {
        project_id: studio.project_id,
        job_id: job.id,
        slot_id: job.slots[0].id,
        attempt_id: job.slots[0].attempts[0].id,
    };
    assert!(
        studio
            .jobs
            .retry(&studio.projects, retry, cut_off(TerminalOutcome::Completed))
            .is_err()
    );
    studio.approve_view(west);
    assert!(matches!(
        state(&studio.views(), Facing::W),
        Some(CharacterView::Approved { .. })
    ));
}

#[test]
fn a_rejection_names_a_part_of_the_plan() {
    let studio = Studio::new();
    let result_id = studio.draw(Facing::S, encode(&knight()));
    assert_eq!(
        studio.reject(result_id, rejection(ViewProblem::Equipment { index: 2 })),
        Err(ViewError::ViewChanged)
    );
    assert_eq!(
        studio.reject(Uuid::new_v4(), rejection(ViewProblem::Facing {})),
        Err(ViewError::ArtifactUnavailable)
    );
    studio
        .reject(result_id, rejection(ViewProblem::Facing {}))
        .unwrap();
    let last = rejection(ViewProblem::Camera {});
    studio.reject(result_id, last.clone()).unwrap();
    assert!(matches!(
        state(&studio.views(), Facing::S),
        Some(CharacterView::Rejected { rejection: Some(seen), .. }) if *seen == last
    ));
}

#[test]
fn a_picture_without_one_whole_character_can_only_be_rejected() {
    let studio = Studio::new();
    let mut clipped = RgbaImage::new(256, 256);
    body(&mut clipped, 0..10, 5..20);
    let mut pair = RgbaImage::new(256, 256);
    body(&mut pair, 3..10, 5..20);
    body(&mut pair, 15..22, 5..20);
    let mut wide = RgbaImage::new(256, 200);
    body(&mut wide, 10..20, 5..20);
    let faults = [
        (Facing::S, clipped),
        (Facing::N, pair),
        (Facing::E, wide),
        (Facing::W, RgbaImage::new(256, 256)),
    ];
    for (facing, answer) in faults {
        let result_id = studio.draw(facing, encode(&answer));
        assert_eq!(
            studio.preview(result_id).err(),
            Some(ViewError::ViewFrameInvalid),
            "{facing:?}"
        );
        studio
            .reject(result_id, rejection(ViewProblem::Facing {}))
            .unwrap();
    }
}

#[test]
fn a_whole_picture_with_a_narrow_margin_can_be_reviewed() {
    let studio = Studio::new();
    let mut wide = RgbaImage::new(256, 256);
    for (x, y) in (40..160).flat_map(|y| (3..253).map(move |x| (x, y))) {
        wide.put_pixel(x, y, Rgba([20, 30, 40, 255]));
    }
    let result_id = studio.draw(Facing::S, encode(&wide));
    assert!(studio.preview(result_id).is_ok());
}

#[test]
fn a_local_correction_does_not_replace_the_reviewed_view() {
    let studio = Studio::new();
    let approval = studio.approve_view(studio.draw(Facing::S, encode(&knight())));
    let parent = RevisionReference {
        asset_id: approval.asset_id,
        revision_id: approval.revision_id,
        source_id: approval.revision.source_id,
        sha256: approval.revision.sha256.clone(),
    };
    let edited = studio.erase(approval.revision.result_id, 0, GROUND, 32);
    let input = studio.approve_picture(&edited, Some(parent));
    let corrected = assets::approve(&studio.projects, input).unwrap();
    assert_ne!(corrected.revision.sha256, approval.revision.sha256);
    assert_eq!(studio.views().ground_row, GROUND);
    assert!(matches!(
        state(&studio.views(), Facing::S),
        Some(CharacterView::Approved { revision, revision_number: 1, .. })
            if revision.revision_id == approval.revision_id
    ));
}

#[test]
fn views_need_a_small_square_pixel_art_character() {
    let studio = Studio::new();
    let read = |asset_id| studio.characters().views(asset_id);
    let square = |edge| {
        let mut image = RgbaImage::new(edge, edge);
        for (_, _, pixel) in image
            .enumerate_pixels_mut()
            .filter(|(x, y, _)| (4..12).contains(x) && *y >= 4)
        {
            *pixel = RED;
        }
        image
    };
    let largest = studio.character(ArtType::PixelArt, &square(128));
    let views = read(largest).unwrap();
    assert_eq!(views.target_size.width, 128);
    assert_eq!((views.ground_row, views.name.as_str()), (127, "Archer"));
    let mut request = studio.view_request(Facing::S);
    request.settings.as_mut().unwrap().target_size = Some(views.target_size);
    request.reference_revision_id = Some(views.revision.revision_id);
    request.view.as_mut().unwrap().character_asset_id = largest;
    // Its feet touch the last row, so the view may put them there as well.
    let drawn = result_id(&studio.generate(request, vec![encode(&knight())]), 0);
    let checks = studio.preview(drawn).unwrap().metadata.checks;
    assert_eq!((checks.size, checks.ground_row), (views.target_size, 127));

    let mut gradient = square(32);
    for (x, y, pixel) in gradient.enumerate_pixels_mut() {
        *pixel = Rgba([x as u8, y as u8, 0, 255]);
    }
    for unsupported in [
        studio.character(ArtType::Hd, &square(33)),
        studio.character(ArtType::PixelArt, &square(15)),
        studio.character(ArtType::PixelArt, &square(129)),
        studio.character(ArtType::PixelArt, &gradient),
        studio.character(
            ArtType::PixelArt,
            &imageops::crop_imm(&square(40), 0, 0, 40, 30).to_image(),
        ),
    ] {
        assert_eq!(read(unsupported), Err(ViewError::CharacterUnsupported));
    }
    assert_eq!(read(Uuid::new_v4()), Err(ViewError::CharacterNotFound));
}

#[test]
fn views_share_the_saved_palette_of_a_locked_or_remapped_character() {
    let studio = Studio::new();
    let project_id = studio.project_id;
    let palette = styles::save_palette(
        &studio.projects,
        SavePaletteInput {
            editing_id: None,
            project_id,
            name: "Ember".into(),
            colors: vec!["#000000".into(), "#FF0000".into(), "#FFFFFF".into()],
        },
    )
    .unwrap();
    let imported = studio.import(ArtType::PixelArt, &decode(KNIGHT)).result_id;
    let locked = editing::apply_palette_lock(
        &studio.projects,
        ApplyPaletteLockInput {
            project_id,
            result_id: imported,
            palette_id: Some(palette.id),
        },
    )
    .unwrap()
    .candidate;
    let remap = PaletteRemapInput {
        project_id,
        result_id: imported,
        palette_id: palette.id,
    };
    let preview = editing::preview_palette_remap(&studio.projects, remap).unwrap();
    let remapped = editing::apply_palette_remap(
        &studio.projects,
        ApplyPaletteRemapInput {
            remap,
            expected_sha256: preview.sha256,
        },
    )
    .unwrap()
    .candidate;
    let characters = [locked, remapped].map(|picture| {
        let input = studio.approve_picture(&picture, None);
        assets::approve(&studio.projects, input).unwrap().asset_id
    });
    for asset_id in characters {
        let views = studio.characters().views(asset_id).unwrap();
        assert_eq!(views.palette.unwrap().id, palette.id);
        assert_eq!(views.colors, 3);
    }

    let mut request = studio.view_request(Facing::S);
    let views = studio.characters().views(characters[0]).unwrap();
    request.reference_revision_id = Some(views.revision.revision_id);
    request.palette_id = Some(palette.id);
    request.view.as_mut().unwrap().character_asset_id = characters[0];
    let drawn = result_id(&studio.generate(request, vec![standing_on(GROUND)]), 0);
    assert!(
        studio.sent()[0]
            .prompt
            .contains("Palette: Ember (#000000, #FF0000, #FFFFFF)")
    );
    let png = studio.preview(drawn).unwrap().png;
    assert_eq!(*decode(&png).get_pixel(12, 12), Rgba([255, 0, 0, 255]));

    fs::remove_file(
        studio
            .folder()
            .join(format!("palettes/{}.json", palette.id)),
    )
    .unwrap();
    let views = studio.characters().views(characters[0]).unwrap();
    assert_eq!(views.palette, None);
    // The request keeps the colors it was sent with.
    assert_eq!(studio.preview(drawn).unwrap().png, png);
}

#[test]
fn the_shared_contract_examples_are_the_core_types() {
    fn same<T: serde::de::DeserializeOwned + serde::Serialize>(examples: &Value) {
        for example in examples.as_array().unwrap() {
            let parsed: T = serde_json::from_value(example.clone()).unwrap();
            assert_eq!(&serde_json::to_value(parsed).unwrap(), example);
        }
    }
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/character-views.json"
    ))
    .unwrap();
    same::<StartJob>(&fixture["startInputs"]);
    same::<CharacterViewsInput>(&fixture["viewsInputs"]);
    same::<CharacterViews>(&fixture["views"]);
    same::<ViewPreviewInput>(&fixture["previewInputs"]);
    same::<ViewPreviewMetadata>(&fixture["previews"]);
    same::<RejectViewInput>(&fixture["rejectInputs"]);
    same::<Approval>(&fixture["approvals"]);
    same::<ViewError>(&fixture["errors"]);
    // The action crosses the boundary next to the input, not inside it.
    let inputs: Vec<_> = fixture["approveInputs"]
        .as_array()
        .unwrap()
        .iter()
        .map(|input| {
            let mut input = input.clone();
            input.as_object_mut().unwrap().remove("actionId").unwrap();
            input
        })
        .collect();
    same::<ApproveViewInput>(&Value::Array(inputs));
}

#[test]
fn a_result_set_aside_in_the_library_keeps_the_note_without_a_reason() {
    let studio = Studio::new();
    let result_id = studio.draw(Facing::S, encode(&knight()));
    studio.set_aside(result_id, true);
    let note: Value = serde_json::from_slice(
        &fs::read(studio.folder().join(format!("set-aside/{result_id}.json"))).unwrap(),
    )
    .unwrap();
    assert_eq!(note.as_object().unwrap().len(), 2);
}

fn parent(approval: &Approval) -> RevisionReference {
    RevisionReference {
        asset_id: approval.asset_id,
        revision_id: approval.revision_id,
        source_id: approval.revision.source_id,
        sha256: approval.revision.sha256.clone(),
    }
}

#[test]
fn a_picture_redrawn_by_ai_does_not_replace_the_reviewed_direction() {
    let studio = Studio::new();
    let view = studio.approve_view(studio.draw(Facing::S, encode(&knight())));
    let mut edit = studio.view_request(Facing::S);
    edit.view = None;
    edit.reference_revision_id = None;
    edit.edit_revision_id = Some(view.revision_id);
    let redrawn = studio.generate(edit, vec![encode(&knight())]);
    let redrawn = studio.on_grid(result_id(&redrawn, 0));
    let input = studio.approve_picture(&redrawn, Some(parent(&view)));
    let corrected = assets::approve(&studio.projects, input).unwrap();
    assert_eq!(corrected.asset_id, view.asset_id);
    assert!(matches!(
        state(&studio.views(), Facing::S),
        Some(CharacterView::Approved { revision, revision_number: 1, .. })
            if revision.revision_id == view.revision_id
    ));
}

#[test]
fn a_finished_picture_is_decided_before_its_direction_is_drawn_again() {
    let studio = Studio::new();
    let first = studio.draw(Facing::W, encode(&knight()));
    let again = |studio: &Studio| {
        studio
            .start(studio.view_request(Facing::W), vec![standing_on(GROUND)])
            .map(|job| job.id)
    };
    assert_eq!(again(&studio), Err(JobError::InvalidRequest));

    studio
        .reject(first, rejection(ViewProblem::Facing {}))
        .unwrap();
    let second = studio.draw(Facing::W, standing_on(GROUND));
    studio.set_aside(first, false);
    let older = Views::approve_input(&studio, first);
    assert_eq!(
        studio
            .characters()
            .approve(older, ActionId::new(), Some(&studio.jobs)),
        Err(ViewError::ViewChanged)
    );
    studio.approve_view(second);
}

#[test]
fn a_plan_without_items_still_asks_about_the_equipment() {
    let studio = Studio::new();
    let mut request = studio.view_request(Facing::S);
    request.view.as_mut().unwrap().plan.equipment.clear();
    let drawn = result_id(&studio.generate(request, vec![encode(&knight())]), 0);
    let mut input = Views::approve_input(&studio, drawn);
    input.answers.equipment.clear();
    let approve = |input: &ApproveViewInput| {
        studio
            .characters()
            .approve(input.clone(), ActionId::new(), Some(&studio.jobs))
            .map(|_| ())
    };
    assert_eq!(approve(&input), Err(ViewError::ReviewIncomplete));
    let unlisted = rejection(ViewProblem::Equipment { index: 0 });
    assert_eq!(studio.reject(drawn, unlisted.clone()), Ok(unlisted));
    studio.set_aside(drawn, false);
    input.answers.equipment.push(true);
    assert_eq!(approve(&input), Ok(()));
}

#[test]
fn views_follow_the_size_palette_and_ground_of_one_character() {
    let studio = Studio::new();
    let imported = studio.import(ArtType::PixelArt, &decode(KNIGHT));
    let input = studio.approve_picture(&imported, None);
    let archer = assets::approve(&studio.projects, input).unwrap();
    let views = || studio.characters().views(archer.asset_id).unwrap();
    let request = |facing| {
        let mut request = studio.view_request(facing);
        let views = views();
        request.reference_revision_id = Some(views.revision.revision_id);
        request.palette_id = views.palette.map(|palette| palette.id);
        request.view.as_mut().unwrap().character_asset_id = archer.asset_id;
        request
    };
    let draw = |facing| {
        result_id(
            &studio.generate(request(facing), vec![encode(&knight())]),
            0,
        )
    };
    let south = studio.approve_view(draw(Facing::S));
    let north = draw(Facing::N);

    // The feet of the corrected character end higher; approved views do not move.
    let lifted = studio.erase(archer.revision.result_id, 0, GROUND - 1, 32);
    let input = studio.approve_picture(&lifted, Some(parent(&archer)));
    let lifted = assets::approve(&studio.projects, input).unwrap();
    assert_eq!(views().revision.revision_id, lifted.revision_id);
    assert_eq!(views().ground_row, GROUND);
    let east = draw(Facing::E);
    assert_eq!(
        studio.preview(east).unwrap().metadata.checks.ground_row,
        GROUND
    );
    studio.approve_view(east);
    assert_eq!(views().views.len(), 3);

    // Another palette starts another set. Nothing already approved is lost.
    let palette = styles::save_palette(
        &studio.projects,
        SavePaletteInput {
            editing_id: None,
            project_id: studio.project_id,
            name: "Ember".into(),
            colors: vec!["#000000".into(), "#FF0000".into(), "#FFFFFF".into()],
        },
    )
    .unwrap();
    let remap = PaletteRemapInput {
        project_id: studio.project_id,
        result_id: lifted.revision.result_id,
        palette_id: palette.id,
    };
    let preview = editing::preview_palette_remap(&studio.projects, remap).unwrap();
    let locked = editing::apply_palette_remap(
        &studio.projects,
        ApplyPaletteRemapInput {
            remap,
            expected_sha256: preview.sha256,
        },
    )
    .unwrap()
    .candidate;
    let input = studio.approve_picture(&locked, Some(parent(&lifted)));
    assets::approve(&studio.projects, input).unwrap();
    let after = views();
    assert_eq!(after.palette.as_ref().unwrap().id, palette.id);
    assert_eq!(state(&after, Facing::S), None);
    assert!(studio.folder().join(&south.revision.image_path).is_file());
    let outdated = Views::approve_input(&studio, north);
    assert_eq!(
        studio
            .characters()
            .approve(outdated, ActionId::new(), Some(&studio.jobs)),
        Err(ViewError::ViewOutdated)
    );
    studio
        .reject(north, rejection(ViewProblem::Facing {}))
        .unwrap();
    studio.approve_view(draw(Facing::N));
    studio.approve_view(draw(Facing::S));
    assert_eq!(views().views.len(), 2);
}

#[test]
fn a_restored_picture_is_not_approved_while_its_direction_is_drawn_again() {
    let studio = Studio::new();
    let first = studio.draw(Facing::W, encode(&knight()));
    studio
        .reject(first, rejection(ViewProblem::Facing {}))
        .unwrap();
    let (release, hold) = mpsc::channel();
    let held = Scripted {
        hold: Some(Mutex::new(hold)),
        ..studio.scripted(None, TerminalOutcome::Failed)
    };
    let request = studio.view_request(Facing::W);
    let again = studio
        .jobs
        .start(&studio.projects, request, Arc::new(held))
        .unwrap();
    wait(&studio, again.id, SlotStatus::Running);
    studio.set_aside(first, false);
    let input = Views::approve_input(&studio, first);
    let approve = || {
        studio
            .characters()
            .approve(input.clone(), ActionId::new(), Some(&studio.jobs))
    };
    assert_eq!(approve(), Err(ViewError::ViewBeingMade));
    let sql = rusqlite::Connection::open(studio.root.path().join("jobs.sqlite3")).unwrap();
    let id = again.id.to_string();
    let snapshot: String = sql
        .query_row(
            "SELECT snapshot FROM jobs WHERE job_id = ?1",
            [&id],
            |row| row.get(0),
        )
        .unwrap();
    sql.execute(
        "UPDATE jobs SET snapshot = 'invalid' WHERE job_id = ?1",
        [&id],
    )
    .unwrap();
    let while_damaged = approve();
    sql.execute(
        "UPDATE jobs SET snapshot = ?2 WHERE job_id = ?1",
        [&id, &snapshot],
    )
    .unwrap();
    release.send(()).unwrap();
    assert_eq!(while_damaged, Err(ViewError::ViewBeingMade));
    assert!(
        studio
            .jobs
            .wait_for_project(studio.project_id, Duration::from_secs(10))
    );
    approve().unwrap();
}

#[test]
fn a_palette_edited_in_place_starts_another_set() {
    let studio = Studio::new();
    let save = |editing_id, colors: &[&str]| {
        styles::save_palette(
            &studio.projects,
            SavePaletteInput {
                editing_id,
                project_id: studio.project_id,
                name: "Ember".into(),
                colors: colors.iter().map(|color| (*color).into()).collect(),
            },
        )
        .unwrap()
    };
    let palette = save(None, &["#000000", "#FF0000"]);
    let imported = studio.import(ArtType::PixelArt, &decode(KNIGHT));
    let remap = PaletteRemapInput {
        project_id: studio.project_id,
        result_id: imported.result_id,
        palette_id: palette.id,
    };
    let preview = editing::preview_palette_remap(&studio.projects, remap).unwrap();
    let locked = editing::apply_palette_remap(
        &studio.projects,
        ApplyPaletteRemapInput {
            remap,
            expected_sha256: preview.sha256,
        },
    )
    .unwrap()
    .candidate;
    let input = studio.approve_picture(&locked, None);
    let character = assets::approve(&studio.projects, input).unwrap();
    let mut request = studio.view_request(Facing::S);
    request.reference_revision_id = Some(character.revision_id);
    request.palette_id = Some(palette.id);
    request.view.as_mut().unwrap().character_asset_id = character.asset_id;
    studio.approve_view(result_id(
        &studio.generate(request, vec![encode(&knight())]),
        0,
    ));
    let views = || studio.characters().views(character.asset_id).unwrap().views;
    assert_eq!(views().len(), 1);
    save(Some(palette.id), &["#000000"]);
    assert!(views().is_empty());
    save(Some(palette.id), &["#000000", "#0000FF"]);
    assert!(views().is_empty());
    save(Some(palette.id), &["#000000", "#FF0000"]);
    assert_eq!(views().len(), 1);
}
