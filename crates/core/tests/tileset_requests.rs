//! A tileset request on the normal Jobs path: what is admitted, what the
//! provider receives and what the portable record says about it.
#![cfg(any(unix, windows))]

mod tileset_support;

use gameartcraft_core::{
    generation::ArtType,
    jobs::{
        AttemptRequest, GenerationJob, GenerationProvider, JobError, ProviderEvent, SlotStatus,
        StartJob, TerminalOutcome,
    },
    styles::{self, SavePaletteInput, SaveStyleProfileInput},
    tilesets::{PlatformSet, TextureRepeat, TilesetSlot},
};
use serde_json::{Value, json};
use std::{
    fs,
    sync::Arc,
    thread,
    time::{Duration, Instant},
};
use tileset_support::*;
use uuid::Uuid;

fn record(studio: &Studio, job: &GenerationJob, slot: usize) -> Value {
    let candidate = job.slots[slot].attempts[0].candidate.as_ref().unwrap();
    serde_json::from_slice(&fs::read(studio.folder().join(&candidate.record_path)).unwrap())
        .unwrap()
}

/// A Style Profile with the knight as its Reference and a locked Palette.
fn profile(studio: &Studio) -> Uuid {
    let palette = styles::save_palette(
        &studio.projects,
        SavePaletteInput {
            editing_id: None,
            project_id: studio.project_id,
            name: "Ice".into(),
            colors: ["#10182A", "#4A6078", "#8FA8C0", "#F2F8FF"]
                .map(Into::into)
                .into(),
        },
    )
    .unwrap();
    styles::save_style_profile(
        &studio.projects,
        SaveStyleProfileInput {
            reference_names: None,
            editing_id: None,
            project_id: studio.project_id,
            name: "Winter".into(),
            rules: "Chunky shapes".into(),
            art_type: ArtType::PixelArt,
            palette_id: Some(palette.id),
            palette_lock: true,
            reference_revision_id: Some(KNIGHT_REVISION.parse().unwrap()),
        },
    )
    .unwrap()
    .id
}

#[test]
fn a_platform_request_sends_the_guide_as_its_only_picture() {
    let studio = Studio::new();
    let input = StartJob {
        style_profile_id: Some(profile(&studio)),
        ..studio.request(platform(PlatformSet::Hills))
    };
    let sheet = fixture("platform-snow-even.png");
    let job = studio.generate(input, vec![sheet.clone()]);

    let [sent] = studio.sent().try_into().ok().unwrap();
    let guide = sent.image.unwrap();
    assert!(decode(&guide) == decode(&fixture("guide-7x7.png")));
    for words in [
        "Thick white snow",
        "Cold blue-grey stone",
        "even and continuous everywhere",
        "no layers, no stripes",
        "#FF00FF",
        "32 logical pixels wide, so the whole image is 224 by 224",
        "Chunky shapes",
        "#8FA8C0",
    ] {
        assert!(sent.prompt.contains(words), "{words}: {}", sent.prompt);
    }
    // The normal sprite direction would fight the layout.
    assert!(!sent.prompt.contains("Design a sprite"));

    let record = record(&studio, &job, 0);
    assert_eq!(record["sha256"], json!(sha(&sheet)));
    assert_eq!(record["sourceSha256"], record["sha256"]);
    let generation = &record["generation"];
    // The knight belongs to the profile, but its picture never left.
    assert_eq!(generation["references"], json!([]));
    assert_eq!(generation["sentReferences"], json!([]));
    assert_eq!(generation["usedReferences"], Value::Null);
    assert_eq!(
        generation["sentSettings"]["tilesetGuide"]["sha256"],
        json!(sha(&guide))
    );
    assert_eq!(
        generation["requestedSettings"]["tileset"],
        json!({
            "name": "Frozen cave",
            "content": {
                "kind": "platform",
                "surface": "Thick white snow",
                "inside": "Cold blue-grey stone",
                "set": 23,
            },
        })
    );
}

#[test]
fn a_texture_request_sends_no_picture_of_its_own() {
    let studio = Studio::new();
    let input = studio.request(texture(TextureRepeat::Sideways));
    let job = studio.generate(input, vec![fixture("texture-dirt.png")]);
    let [sent] = studio.sent().try_into().ok().unwrap();
    assert!(sent.image.is_none());
    assert!(sent.prompt.contains("Warm brown packed dirt"));
    assert!(sent.prompt.contains("40 by 40 logical pixels"));
    let record = record(&studio, &job, 0);
    assert_eq!(
        record["generation"]["sentSettings"].get("tilesetGuide"),
        None
    );

    // A profile's Reference goes along as in any other job.
    let input = StartJob {
        style_profile_id: Some(profile(&studio)),
        ..studio.request(texture(TextureRepeat::EverySide))
    };
    studio.generate(input, vec![fixture("texture-dirt.png")]);
    let [sent] = studio.sent().try_into().ok().unwrap();
    let knight = include_bytes!("fixtures/approved-knight/assets/knight/revision.png");
    assert_eq!(sent.image.as_deref(), Some(&knight[..]));
}

#[test]
fn a_request_that_breaks_the_tileset_rules_is_refused() {
    let studio = Studio::new();
    let valid = studio.request(platform(PlatformSet::Hills));
    let changed = |change: &dyn Fn(&mut StartJob)| {
        let mut input = valid.clone();
        change(&mut input);
        input
    };
    fn settings(input: &mut StartJob) -> &mut gameartcraft_core::generation::GenerationSettings {
        input.settings.as_mut().unwrap()
    }
    let sized = |width, height| {
        changed(&|input| {
            settings(input).target_size =
                Some(gameartcraft_core::generation::TargetSize { width, height });
        })
    };
    let refused = [
        ("other words", changed(&|input| input.prompt.push('!'))),
        ("not square", sized(32, 48)),
        ("too small", sized(15, 15)),
        ("pixel art limit", sized(129, 129)),
        (
            "grid",
            changed(&|input| {
                settings(input).grid = gameartcraft_core::generation::Grid::Auto;
            }),
        ),
        (
            "opaque",
            changed(&|input| settings(input).transparent_background = false),
        ),
        (
            "reference",
            changed(&|input| input.reference_revision_id = KNIGHT_REVISION.parse().ok()),
        ),
        (
            "edit",
            changed(&|input| input.edit_revision_id = KNIGHT_REVISION.parse().ok()),
        ),
        (
            "untrimmed name",
            changed(&|input| input.tileset.as_mut().unwrap().name = " Cave".into()),
        ),
        (
            "unknown tileset",
            changed(&|input| {
                input.tileset.as_mut().unwrap().replaces = Some(TilesetSlot {
                    tileset_id: Uuid::new_v4(),
                    slot_id: Uuid::new_v4(),
                });
            }),
        ),
    ];
    for (why, input) in refused {
        assert_eq!(
            studio.start(input, vec![]).err(),
            Some(JobError::InvalidRequest),
            "{why}"
        );
    }
    assert!(studio.sent().is_empty());
}

#[test]
fn a_replacement_must_ask_for_the_same_tileset_and_keeps_its_place() {
    let studio = Studio::new();
    let sheet = fixture("platform-snow-even.png");
    let mut input = studio.request(platform(PlatformSet::Hills));
    input.candidate_count = 2;
    let first = studio.generate(input, vec![sheet.clone()]);
    let replacing = |tileset_id, slot_id| {
        let mut input = studio.request(platform(PlatformSet::Hills));
        input.tileset.as_mut().unwrap().replaces = Some(TilesetSlot {
            tileset_id,
            slot_id,
        });
        input
    };
    let good = replacing(first.id, first.slots[1].id);

    let mut two = good.clone();
    two.candidate_count = 2;
    let mut other_size = good.clone();
    other_size.settings.as_mut().unwrap().target_size =
        Some(gameartcraft_core::generation::TargetSize {
            width: 16,
            height: 16,
        });
    let mut other_words = replacing(first.id, first.slots[1].id);
    let content = platform(PlatformSet::AnyShape);
    other_words.tileset.as_mut().unwrap().content = content;
    for input in [
        two,
        other_size,
        other_words,
        replacing(first.id, Uuid::new_v4()),
    ] {
        assert_eq!(
            studio.start(input, vec![]).err(),
            Some(JobError::InvalidRequest)
        );
    }

    let second = studio.generate(good, vec![sheet]);
    assert_eq!(second.slots[0].ordinal, 2);
    // The root, never a replacement, is what a later request must name.
    assert_eq!(
        studio
            .start(replacing(second.id, second.slots[0].id), vec![])
            .err(),
        Some(JobError::InvalidRequest)
    );
}

/// Fails the first slot, then runs until the user cancels the job.
struct NoPicture;

impl GenerationProvider for NoPicture {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        assert!(observe(ProviderEvent::BeforeSubmission));
        if request.tileset.as_ref().unwrap().ordinal == 1 {
            return TerminalOutcome::Failed;
        }
        while !request.cancellation.is_cancelled() {
            thread::sleep(Duration::from_millis(2));
        }
        TerminalOutcome::Cancelled
    }
}

#[test]
fn a_slot_that_stopped_before_its_picture_can_be_asked_for_again() {
    let mut studio = Studio::new();
    let mut input = studio.request(platform(PlatformSet::Hills));
    input.candidate_count = 3;
    let id = studio
        .jobs
        .start(&studio.projects, input, Arc::new(NoPicture))
        .unwrap()
        .id;
    let deadline = Instant::now() + Duration::from_secs(20);
    let wait = |studio: &Studio, wanted: [SlotStatus; 3]| loop {
        let jobs = studio.jobs.list(&studio.projects).unwrap();
        let job = jobs.into_iter().find(|job| job.id == id).unwrap();
        if [0, 1, 2].map(|slot| job.slots[slot].status()) == wanted {
            return job;
        }
        assert!(Instant::now() < deadline, "{job:?}");
        thread::sleep(Duration::from_millis(5));
    };
    use SlotStatus::{Cancelled, Failed, Running, Waiting};
    wait(&studio, [Failed, Running, Waiting]);
    studio
        .jobs
        .cancel(&studio.projects, studio.project_id, id)
        .unwrap();
    let job = wait(&studio, [Failed, Cancelled, Cancelled]);
    assert!(studio.list().is_empty(), "no picture was saved");

    let sheet = fixture("platform-snow-even.png");
    for (index, restarted) in [(0, false), (1, false), (2, true)] {
        if restarted {
            studio.reopen();
        }
        let mut again = studio.request(platform(PlatformSet::Hills));
        again.tileset.as_mut().unwrap().replaces = Some(TilesetSlot {
            tileset_id: id,
            slot_id: job.slots[index].id,
        });
        // It still has to ask for the same tiles.
        let mut other_words = again.clone();
        other_words.tileset.as_mut().unwrap().content = platform(PlatformSet::AnyShape);
        let mut other_size = again.clone();
        let size = other_size.settings.as_mut().unwrap();
        size.target_size.as_mut().unwrap().width = 16;
        size.target_size.as_mut().unwrap().height = 16;
        let mut other_art = again.clone();
        other_art.settings.as_mut().unwrap().art_type = ArtType::Hd;
        let mut other_slot = again.clone();
        let slot = other_slot.tileset.as_mut().unwrap().replaces.as_mut();
        slot.unwrap().slot_id = Uuid::new_v4();
        for input in [other_words, other_size, other_art, other_slot] {
            assert_eq!(
                studio.start(input, vec![]).err(),
                Some(JobError::InvalidRequest)
            );
        }
        let made = studio.generate(again, vec![sheet.clone()]);
        assert_eq!(made.slots[0].ordinal, job.slots[index].ordinal);
        let [tileset] = studio.list().try_into().ok().unwrap();
        assert_eq!((tileset.id, tileset.candidates.len()), (id, index + 1));
        let head = &tileset.candidates[index];
        assert_eq!(head.result_id, result_id(&made, 0));
        assert_eq!(head.slot_id, job.slots[index].id);
    }
}
