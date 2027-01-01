//! From a reviewed tileset to one ordinary Asset, and back to it after the
//! Project was closed, damaged or moved to another device.
#![cfg(any(unix, windows))]

mod tileset_support;

use gameartcraft_core::{
    ActionId,
    assets::{self, Approval, ApprovalError, ApprovalInput},
    editing::{
        self, ApplyPixelGridInput, CleanupError, CleanupInput, CleanupPoint, CleanupStroke,
        GridFit, PixelGrid, PixelGridError, SaveCleanupInput,
    },
    exports::{self, WritePngInput},
    generation::{ArtType, TargetSize},
    jobs::{JobError, StartJob},
    library::{GalleryPreviewInput, Library},
    tilesets::{MadeBy, PlatformSet, TextureRepeat, TilesetSlot, TilesetStep, TilesetWorkError},
};
use serde_json::{Value, json};
use std::fs;
use tileset_support::*;
use uuid::Uuid;

fn snow(studio: &Studio) -> Uuid {
    let job = studio.generate(
        studio.request(platform(PlatformSet::Hills)),
        vec![fixture("platform-snow-even.png")],
    );
    result_id(&job, 0)
}

fn approved_record(studio: &Studio, approval: &Approval) -> Value {
    serde_json::from_slice(&studio.read(&approval.revision.record_path)).unwrap()
}

#[test]
fn an_approved_answer_is_one_library_asset_that_holds_the_atlas() {
    let mut studio = Studio::new();
    let id = snow(&studio);
    let seen = studio.inspect(id);
    let before = studio.gallery();
    // Only the knight. The uncut sheet is reviewed with the tilesets.
    assert_eq!((before.approved.len(), before.candidates.len()), (1, 0));
    assert_eq!(
        studio.approve({
            let mut input = studio.approve_input(id);
            input.name = None;
            input
        }),
        Err(TilesetWorkError::NameRequired)
    );
    let mut stale = studio.approve_input(id);
    stale.expected_sha256 = sha(&fixture("platform-snow-even.png"));
    assert_eq!(studio.approve(stale), Err(TilesetWorkError::StalePreview));

    let approval = studio.approve(studio.approve_input(id)).unwrap();
    assert_eq!(approval.candidate_result_id, id);
    assert_eq!(studio.read(&approval.revision.image_path), seen.image);

    for journal_lost in [false, true] {
        if journal_lost {
            studio.lose_journal();
            assert!(studio.jobs.list(&studio.projects).unwrap().is_empty());
        } else {
            studio.reopen();
        }
        let project = studio.projects.current().unwrap();
        assert!(project.damaged_records.is_empty());
        let [tileset] = studio.list().try_into().ok().unwrap();
        assert_eq!(tileset.name, "Frozen cave");
        assert!(tileset.candidates.is_empty());
        let [revision] = tileset.revisions.try_into().ok().unwrap();
        assert_eq!(revision.number, 1);
        assert_eq!(revision.revision.revision_id, approval.revision_id);
        assert_eq!(revision.candidate_result_id, id);
        assert_eq!(revision.result, approval.revision);

        let gallery = studio.gallery();
        assert!(gallery.candidates.is_empty());
        let asset = gallery
            .approved
            .iter()
            .find(|entry| entry.result_id == approval.revision.result_id)
            .unwrap();
        assert_eq!(asset.asset_name.as_deref(), Some("Frozen cave"));
        let library = Library::new(studio.root.path());
        let input = GalleryPreviewInput {
            project_id: studio.project_id,
            result_id: asset.result_id,
        };
        let thumbnail = decode(&library.preview(&studio.projects, input).unwrap());
        assert_eq!(thumbnail.width(), 256);
        // Seen again, it shows the same checks.
        assert_eq!(
            studio.inspect(asset.result_id).inspection.detail,
            seen.inspection.detail
        );
    }

    let destination = studio.root.path().join("snow.png");
    let export = exports::prepare_png_export(
        &studio.projects,
        WritePngInput {
            project_id: studio.project_id,
            revision_id: approval.revision_id,
        },
    )
    .unwrap();
    export.run(&destination, None).unwrap();
    assert!(decode(&fs::read(destination).unwrap()) == decode(&seen.image));
}

#[test]
fn a_repeated_approval_returns_the_same_revision() {
    let studio = Studio::new();
    let id = snow(&studio);
    let input = studio.approve_input(id);
    let action = ActionId::new();
    let first = studio.tilesets().approve(input.clone(), action).unwrap();
    assert_eq!(
        studio.tilesets().approve(input.clone(), action).as_ref(),
        Ok(&first)
    );
    assert_eq!(
        studio.tilesets().approve(input, ActionId::new()),
        Err(TilesetWorkError::AlreadyApproved)
    );
    assert_eq!(studio.list()[0].revisions.len(), 1);
    assert_eq!(
        studio.approve(studio.approve_input(first.revision.result_id)),
        Err(TilesetWorkError::AlreadyApproved)
    );
    let second = snow(&studio);
    let other = studio.approve_input(second);
    assert_eq!(
        studio.tilesets().approve(other, action),
        Err(TilesetWorkError::ActionConflict)
    );
}

#[test]
fn missing_tiles_block_approval_until_they_are_filled_or_drawn_again() {
    let studio = Studio::new();
    let mut input = studio.request(platform(PlatformSet::Hills));
    input.candidate_count = 2;
    let job = studio.generate(input, vec![snow_without(&[14]), snow_without(&[1])]);
    let slot = |id: Uuid| job.slots.iter().find(|slot| slot.id == id).unwrap();
    let ids = [0, 1].map(|index| result_id(&job, index));
    for id in ids {
        let mut input = studio.approve_input(id);
        input.accept_faults = true;
        assert_eq!(studio.approve(input), Err(TilesetWorkError::TilesMissing));
    }
    let mut again = studio.request(platform(PlatformSet::Hills));
    again.tileset.as_mut().unwrap().replaces = Some(TilesetSlot {
        tileset_id: job.id,
        slot_id: job.slots[1].id,
    });
    let replacement = studio.generate(again, vec![fixture("platform-snow-even.png")]);
    let [tileset] = studio.list().try_into().ok().unwrap();
    assert_eq!((tileset.id, tileset.active_revision_id), (job.id, None));
    // The new answer took the place of the one it stands in for.
    let [first, head] = tileset.candidates.try_into().ok().unwrap();
    assert_eq!(first.result_id, ids[0]);
    assert_eq!(head.result_id, result_id(&replacement, 0));
    assert_eq!(head.slot_id, job.slots[1].id);
    assert_eq!(head.ordinal, slot(head.slot_id).ordinal);
    // Undo brings the old answer back.
    studio.set_aside(head.result_id, true);
    assert_eq!(studio.list()[0].candidates[1].result_id, ids[1]);
    let tiles = vec![tile(14)];
    let filled = studio.derive(ids[0], TilesetStep::Fill { tiles }).unwrap();
    studio
        .approve(studio.approve_input(filled.result_id))
        .unwrap();
}

#[test]
fn the_other_candidates_stay_open_after_an_approval() {
    let mut studio = Studio::new();
    let mut input = studio.request(platform(PlatformSet::Hills));
    input.candidate_count = 2;
    let job = studio.generate(input, vec![fixture("platform-snow-even.png")]);
    let ids = [0, 1].map(|index| result_id(&job, index));
    let (_, unused) = (
        studio.approve_input(ids[1]),
        studio.derive(ids[0], TilesetStep::ExtraTiles {}).unwrap(),
    );
    let chosen = studio.approve_input(ids[0]);
    let first = studio.approve(chosen.clone()).unwrap();
    for reopened in [false, true] {
        if reopened {
            studio.reopen();
        }
        let [tileset] = studio.list().try_into().ok().unwrap();
        assert!(tileset.candidates.is_empty(), "nothing changes the set");
        let others: Vec<_> = tileset
            .other_candidates
            .iter()
            .map(|c| c.result_id)
            .collect();
        assert_eq!(others, [ids[1]]);
        assert_eq!(tileset.active_revision_id, Some(first.revision_id));
        // A step left over from the approved candidate is not another one.
        assert_eq!(
            studio.approve(studio.approve_input(unused.result_id)),
            Err(TilesetWorkError::SetDecided)
        );
        assert_eq!(
            studio.approve(chosen.clone()),
            Err(TilesetWorkError::AlreadyApproved)
        );
    }
    // Only work on the approved Revision goes on.
    let extra = studio
        .derive(first.revision.result_id, TilesetStep::ExtraTiles {})
        .unwrap();
    assert_eq!(studio.candidate().result_id, extra.result_id);
    let second = studio
        .approve(studio.approve_input(extra.result_id))
        .unwrap();
    let [tileset] = studio.list().try_into().ok().unwrap();
    assert_eq!(tileset.active_revision_id, Some(second.revision_id));
    assert_eq!(tileset.revisions.len(), 2);
    assert_eq!(tileset.other_candidates.len(), 1);

    // The other candidate becomes a tileset of its own.
    let other = studio.approve(studio.approve_input(ids[1])).unwrap();
    assert_ne!(other.asset_id, second.asset_id);
    for reopened in [false, true] {
        if reopened {
            studio.reopen();
        }
        let [kept, added] = studio.list().try_into().ok().unwrap();
        assert_eq!((kept.id, added.id), (job.id, job.slots[1].id));
        assert_eq!(kept.active_revision_id, Some(second.revision_id));
        assert_eq!(added.active_revision_id, Some(other.revision_id));
        assert!(kept.other_candidates.is_empty() && added.other_candidates.is_empty());
    }
    let extra = studio
        .derive(other.revision.result_id, TilesetStep::ExtraTiles {})
        .unwrap();
    let [kept, added] = studio.list().try_into().ok().unwrap();
    assert!(kept.candidates.is_empty());
    assert_eq!(added.candidates[0].result_id, extra.result_id);
}

/// A Revision that no tileset check has seen must never replace a checked one.
#[test]
fn only_the_tileset_approval_adds_a_revision_to_a_tileset() {
    let studio = Studio::new();
    let approval = studio.approve(studio.approve_input(snow(&studio))).unwrap();
    let project = studio.gallery();
    let entry = |id| project.approved.iter().find(|entry| entry.result_id == id);
    assert!(entry(approval.revision.result_id).unwrap().tileset);
    assert_eq!(project.approved.iter().filter(|e| e.tileset).count(), 1);

    let mut edit = studio.request(platform(PlatformSet::Hills));
    edit.tileset = None;
    edit.edit_revision_id = Some(approval.revision_id);
    assert_eq!(
        studio.start(edit.clone(), vec![]).err(),
        Some(JobError::TilesetEditUnavailable)
    );
    assert!(studio.sent().is_empty());
    // It still works as a reference, and other Assets can still be edited.
    edit.reference_revision_id = edit.edit_revision_id.take();
    studio.generate(edit.clone(), vec![fixture("texture-dirt.png")]);
    edit.reference_revision_id = None;
    edit.request_id = Uuid::new_v4();
    edit.edit_revision_id = Some(KNIGHT_REVISION.parse().unwrap());
    studio.generate(edit, vec![fixture("texture-dirt.png")]);

    // Cut down to another size, the picture is no tileset any more.
    let small = TargetSize {
        width: 3 * TILE,
        height: TILE / 2,
    };
    let grid = ApplyPixelGridInput {
        sampling: None,
        guide_revision_id: None,
        colors: None,
        trim: false,
        project_id: studio.project_id,
        result_id: approval.revision.result_id,
        target_size: small,
        manual_grid: Some(PixelGrid {
            pitch_x: 4.0,
            pitch_y: 4.0,
            phase_x: 0.0,
            phase_y: 0.0,
        }),
        fit: GridFit::Pad,
        palette_id: None,
        alpha_threshold: None,
    };
    let smaller = editing::apply_pixel_grid(&studio.projects, grid).unwrap();
    let parent = studio.list()[0].revisions[0].revision.clone();
    let mut input = ApprovalInput {
        project_id: studio.project_id,
        result_id: smaller.candidate.result_id,
        expected_sha256: smaller.candidate.sha256.clone(),
        prepared: None,
        correction_parent: Some(parent),
        name: Some("Small".into()),
        tags: vec![],
        operation_id: None,
    };
    assert_eq!(
        assets::approve(&studio.projects, input.clone()),
        Err(ApprovalError::TilesetCheckRequired)
    );
    assert_eq!(studio.list()[0].revisions.len(), 1);
    // As an Asset of its own it replaces nothing.
    input.correction_parent = None;
    let separate = assets::approve(&studio.projects, input).unwrap();
    assert_ne!(separate.asset_id, approval.asset_id);
    assert_eq!(
        studio.list()[0].active_revision_id,
        Some(approval.revision_id)
    );
}

#[test]
fn work_on_an_approved_tileset_becomes_its_next_revision() {
    let mut studio = Studio::new();
    let first = studio.approve(studio.approve_input(snow(&studio))).unwrap();
    let thin = studio
        .derive(first.revision.result_id, TilesetStep::ThinPieces {})
        .unwrap();
    let head = studio.candidate();
    assert_eq!(head.made_by, MadeBy::ThinPieces);
    assert_eq!(head.input_result_id, Some(first.revision.result_id));
    assert_eq!(
        head.correction_parent.unwrap().revision_id,
        first.revision_id
    );
    let rival = studio
        .derive(first.revision.result_id, TilesetStep::ExtraTiles {})
        .unwrap();
    let mut input = studio.approve_input(thin.result_id);
    input.name = None;
    let second = studio.approve(input).unwrap();
    assert_eq!(second.asset_id, first.asset_id);
    studio.reopen();
    let [tileset] = studio.list().try_into().ok().unwrap();
    let numbers: Vec<_> = tileset
        .revisions
        .iter()
        .map(|revision| (revision.number, revision.revision.revision_id))
        .collect();
    assert_eq!(numbers, [(1, first.revision_id), (2, second.revision_id)]);
    // Made from R1, which is no longer the active Revision.
    assert!(tileset.candidates.is_empty());
    assert_eq!(
        studio.approve(studio.approve_input(rival.result_id)),
        Err(TilesetWorkError::CorrectionParentInvalid)
    );
}

#[test]
fn a_prepared_set_is_remembered_as_the_answer_it_came_from() {
    let studio = Studio::new();
    let id = snow(&studio);
    let prepared = studio.derive(id, TilesetStep::Prepare {}).unwrap();
    let input = studio.approve_input(prepared.result_id);
    let approval = studio.approve(input).unwrap();
    assert_eq!(approval.candidate_result_id, prepared.result_id);
    let revision = &studio.list()[0].revisions[0];
    assert_eq!(revision.candidate_result_id, prepared.result_id);
    assert_eq!(revision.candidate_prepared_from, Some(id));
}

#[test]
fn an_edit_in_the_editor_stays_a_tileset_and_is_measured_again() {
    let studio = Studio::new();
    let id = snow(&studio);
    let prepared = studio.derive(id, TilesetStep::Prepare {}).unwrap();
    // The right side of tile 3, where another tile joins it.
    let edited = studio.erase(prepared.result_id, 2 * TILE + TILE - 1, TILE / 2, 6);
    let head = studio.candidate();
    assert_eq!(
        (head.result_id, head.made_by, head.input_result_id),
        (edited.result_id, MadeBy::Editor, Some(prepared.result_id))
    );
    assert_eq!(head.input_prepared_from, Some(id));
    let seen = studio.inspect(edited.result_id);
    let (_, _, _, check) = detail(&seen);
    let breaks = &check.joins.as_ref().unwrap().breaks;
    assert!(!breaks.is_empty());
    assert!(
        breaks
            .iter()
            .all(|found| [found.join.first, found.join.second].contains(&tile(3)))
    );

    let mut input = studio.approve_input(edited.result_id);
    assert_eq!(
        studio.approve(input.clone()),
        Err(TilesetWorkError::FaultsNotAccepted)
    );
    input.accept_faults = true;
    let approval = studio.approve(input).unwrap();
    let record = approved_record(&studio, &approval);
    assert_eq!(
        record["local"]["parameters"]["step"],
        json!({ "type": "approve", "acceptedFaults": true })
    );
    assert_eq!(studio.read(&approval.revision.image_path), seen.image);

    // Erasing the whole of tile 14, the second cell of the second row, leaves
    // it missing.
    let gone = studio.erase(
        prepared.result_id,
        13 * TILE % (12 * TILE) + 16,
        TILE + 16,
        32,
    );
    let seen = studio.inspect(gone.result_id);
    let (_, _, _, check) = detail(&seen);
    assert_eq!(check.missing[0].tile, tile(14));
}

#[test]
fn an_extra_flat_top_reports_its_own_atlas_cell() {
    let studio = Studio::new();
    let id = snow(&studio);
    let extra = studio.derive(id, TilesetStep::ExtraTiles {}).unwrap();
    let edited = studio.erase(extra.result_id, 12 * TILE - 1, TILE + TILE / 2, 6);
    let seen = studio.inspect(edited.result_id);
    let (_, _, _, check) = detail(&seen);
    let breaks = &check.joins.as_ref().unwrap().breaks;
    assert!(!breaks.is_empty());
    assert!(
        breaks
            .iter()
            .all(|fault| fault.cells.iter().all(|pair| pair.contains(&24)))
    );
    assert!(
        breaks
            .iter()
            .any(|fault| fault.cells.iter().any(|pair| pair[0] == 24))
    );

    let app_data = tempfile::tempdir().unwrap();
    let (cover, png) = studio
        .tilesets()
        .cover(extra.result_id, app_data.path())
        .unwrap();
    assert_eq!(cover.tiles, Some(29));
    assert_eq!(
        image::load_from_memory(&png)
            .unwrap()
            .to_rgba8()
            .dimensions(),
        (192, 32)
    );
    assert_eq!(
        studio
            .tilesets()
            .cover(extra.result_id, app_data.path())
            .unwrap()
            .1,
        png
    );
}

#[test]
fn setting_a_step_aside_brings_its_input_back() {
    let studio = Studio::new();
    let id = snow(&studio);
    let extra = studio.derive(id, TilesetStep::ExtraTiles {}).unwrap();
    assert_eq!(studio.candidate().result_id, extra.result_id);
    studio.set_aside(extra.result_id, true);
    assert_eq!(studio.candidate().result_id, id);
    studio.set_aside(extra.result_id, false);
    assert_eq!(studio.candidate().result_id, extra.result_id);
    assert!(studio.gallery().candidates.is_empty());
    // One answer makes one Asset: what was left of it does not come back.
    let thin = studio.derive(id, TilesetStep::ThinPieces {}).unwrap();
    studio
        .approve(studio.approve_input(thin.result_id))
        .unwrap();
    assert!(studio.list()[0].candidates.is_empty());
}

#[test]
fn the_ordinary_approval_and_tools_refuse_an_unreviewed_tileset() {
    let studio = Studio::new();
    let mut input = studio.request(platform(PlatformSet::Hills));
    let settings = input.settings.as_mut().unwrap();
    settings.art_type = ArtType::Hd;
    let job = studio.generate(input, vec![fixture("platform-moss-hd.png")]);
    let id = result_id(&job, 0);
    let prepared = studio.derive(id, TilesetStep::Prepare {}).unwrap();
    let edited = studio.erase(prepared.result_id, 40, 40, 2);
    for result_id in [id, prepared.result_id, edited.result_id] {
        let expected_sha256 = if result_id == id {
            sha(&fixture("platform-moss-hd.png"))
        } else {
            studio.inspect(result_id).inspection.sha256
        };
        assert_eq!(
            assets::approve(
                &studio.projects,
                ApprovalInput {
                    project_id: studio.project_id,
                    result_id,
                    expected_sha256,
                    prepared: None,
                    correction_parent: None,
                    name: Some("Moss".into()),
                    tags: vec![],
                    operation_id: None,
                },
            ),
            Err(ApprovalError::ArtifactUnavailable)
        );
    }
    // An uncut sheet still has its background, so no tool may save a result.
    let input = CleanupInput {
        project_id: studio.project_id,
        result_id: id,
        strokes: vec![CleanupStroke::Legacy(vec![vec![CleanupPoint {
            x: 40,
            y: 40,
        }]])],
    };
    let preview = editing::preview_cleanup(&studio.projects, input.clone()).unwrap();
    assert_eq!(
        editing::apply_cleanup(
            &studio.projects,
            SaveCleanupInput {
                input,
                expected_sha256: preview.metadata.sha256,
            },
        ),
        Err(CleanupError::WriteFailed)
    );
    let grid = ApplyPixelGridInput {
        sampling: None,
        guide_revision_id: None,
        colors: None,
        trim: false,
        project_id: studio.project_id,
        result_id: snow(&studio),
        target_size: TargetSize {
            width: 32,
            height: 32,
        },
        manual_grid: None,
        fit: GridFit::Pad,
        palette_id: None,
        alpha_threshold: None,
    };
    assert_eq!(
        editing::apply_pixel_grid(&studio.projects, grid).err(),
        Some(PixelGridError::WriteFailed)
    );
    assert!(studio.gallery().candidates.is_empty());
}

#[test]
fn a_texture_is_approved_like_a_set() {
    let studio = Studio::new();
    let job = studio.generate(
        studio.request(texture(TextureRepeat::Sideways)),
        vec![fixture("texture-dirt.png")],
    );
    let id = result_id(&job, 0);
    let seen = studio.inspect(id);
    let approval = studio.approve(studio.approve_input(id)).unwrap();
    assert_eq!(studio.read(&approval.revision.image_path), seen.image);
    // An edited edge jumps again, and only the user can accept that.
    let edited = studio.erase(approval.revision.result_id, 0, 10, 3);
    let mut input = studio.approve_input(edited.result_id);
    assert_eq!(
        studio.approve(input.clone()),
        Err(TilesetWorkError::FaultsNotAccepted)
    );
    input.accept_faults = true;
    assert_eq!(studio.approve(input).unwrap().asset_id, approval.asset_id);
}

#[test]
fn a_damaged_result_leaves_the_rest_of_the_tileset_usable() {
    let mut studio = Studio::new();
    let mut input = studio.request(platform(PlatformSet::Hills));
    input.candidate_count = 2;
    let job = studio.generate(input, vec![fixture("platform-snow-even.png")]);
    let extra = studio
        .derive(result_id(&job, 0), TilesetStep::ExtraTiles {})
        .unwrap();
    // A layout its request never asked for.
    let path = studio.folder().join(&extra.record_path);
    let mut record: Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
    record["local"]["parameters"]["layout"]["tileSize"] = json!(64);
    fs::write(&path, serde_json::to_vec(&record).unwrap()).unwrap();
    studio.reopen();
    assert_eq!(studio.projects.current().unwrap().damaged_records.len(), 1);
    let [tileset] = studio.list().try_into().ok().unwrap();
    let heads: Vec<_> = tileset
        .candidates
        .iter()
        .map(|candidate| candidate.result_id)
        .collect();
    assert_eq!(heads, [0, 1].map(|index| result_id(&job, index)));
}

#[test]
fn closing_the_project_ends_tileset_work() {
    let mut studio = Studio::new();
    let id = snow(&studio);
    let work = studio.tilesets();
    studio.projects.close();
    assert_eq!(
        work.inspect(id).err(),
        Some(TilesetWorkError::ProjectRequired)
    );
}

#[test]
fn a_locked_request_reopens_with_its_untouched_answer() {
    let mut studio = Studio::new();
    let palette = gameartcraft_core::styles::save_palette(
        &studio.projects,
        gameartcraft_core::styles::SavePaletteInput {
            editing_id: None,
            project_id: studio.project_id,
            name: "Ice".into(),
            colors: vec!["#10182A".into(), "#F2F8FF".into()],
        },
    )
    .unwrap();
    let input = StartJob {
        palette_id: Some(palette.id),
        palette_lock: true,
        ..studio.request(platform(PlatformSet::Hills))
    };
    let job = studio.generate(input, vec![fixture("platform-snow-even.png")]);
    let approval = studio
        .approve(studio.approve_input(result_id(&job, 0)))
        .unwrap();
    studio.reopen();
    let jobs = studio.jobs.list(&studio.projects).unwrap();
    assert_eq!(jobs[0].slots, job.slots);
    let project = studio.projects.current().unwrap();
    assert!(project.damaged_records.is_empty());
    assert_eq!(
        studio.list()[0].revisions[0].revision.revision_id,
        approval.revision_id
    );
}

/// The names the renderer and the worker know.
#[test]
fn tileset_messages_match_the_shared_contract() {
    fn round_trip<T: serde::de::DeserializeOwned + serde::Serialize>(example: &Value) {
        let parsed: T = serde_json::from_value(example.clone()).unwrap();
        assert_eq!(serde_json::to_value(parsed).unwrap(), *example);
    }
    fn each<T: serde::de::DeserializeOwned + serde::Serialize>(examples: &Value) {
        let examples = examples.as_array().unwrap();
        assert!(!examples.is_empty());
        examples.iter().for_each(round_trip::<T>);
    }
    use gameartcraft_core::tilesets::{
        ApproveTilesetInput, BuildTerrainInput, DeriveTilesetInput, DrawTerrainInput,
        TerrainPicture, TerrainSourceInput, Tileset, TilesetInspection, TilesetStepResult,
    };
    let examples: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/tilesets.json"
    ))
    .unwrap();
    each::<StartJob>(&examples["startInputs"]);
    each::<Tileset>(&examples["list"]);
    each::<TilesetInspection>(&examples["inspections"]);
    let inputs = |key: &str| {
        let wrapped = examples[key].as_array().unwrap();
        Value::Array(wrapped.iter().map(|entry| entry["input"].clone()).collect())
    };
    each::<DeriveTilesetInput>(&inputs("deriveInputs"));
    each::<ApproveTilesetInput>(&inputs("approveInputs"));
    each::<DrawTerrainInput>(&examples["drawTerrainInputs"]);
    each::<BuildTerrainInput>(&inputs("buildTerrainInputs"));
    each::<TerrainSourceInput>(&examples["terrainSourceInputs"]);
    round_trip::<TerrainPicture>(&examples["terrainPicture"]);
    round_trip::<assets::ResultMetadata>(&examples["derived"]);
    round_trip::<TilesetStepResult>(&json!({ "Ok": examples["derived"] }));
    // The worker adds the free space.
    round_trip::<TilesetStepResult>(&json!({ "StorageFull": examples["storageFull"][1] }));
    assert_eq!(
        serde_json::to_value(TilesetStepResult::from(Err(
            TilesetWorkError::SourceChanged
        )))
        .unwrap(),
        json!({ "Err": "SOURCE_CHANGED" })
    );
    round_trip::<Approval>(&examples["approval"]);
    each::<TilesetWorkError>(&examples["errors"]);
}
