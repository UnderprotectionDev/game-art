#![cfg(any(unix, windows))]

use gameartcraft_core::{
    assets::{self, Approval, ApprovalInput, ProjectAssetsInput},
    generation::RevisionReference,
    projects::Projects,
    ui_kits::{
        DrawNineSliceInput, NineSliceCentre, NineSliceError, NineSliceFill, NineSliceMarginsInput,
        NineSliceSettings, ProjectNineSlice, SaveNineSliceInput, prepare_nine_slice,
    },
};
use image::{Rgba, RgbaImage};
use std::{fs, path::PathBuf};
use uuid::Uuid;

struct Session {
    root: tempfile::TempDir,
    folder: PathBuf,
    projects: Projects,
    id: Uuid,
}

impl Session {
    fn new() -> Self {
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join("project");
        fs::create_dir(&folder).unwrap();
        let mut projects = Projects::default();
        let id = projects.create(&folder, "UI").unwrap().id;
        Self {
            root,
            folder,
            projects,
            id,
        }
    }

    fn approve(&self, image: &RgbaImage, parent: Option<&Approval>) -> Approval {
        let path = self.root.path().join("picture.png");
        image.save(&path).unwrap();
        self.approve_file(&path, parent)
    }

    fn approve_file(&self, path: &std::path::Path, parent: Option<&Approval>) -> Approval {
        let candidate = assets::import_png(
            &self.projects,
            ProjectAssetsInput {
                project_id: self.id,
            },
            path,
        )
        .unwrap();
        assets::approve(
            &self.projects,
            ApprovalInput {
                project_id: self.id,
                result_id: candidate.result_id,
                expected_sha256: candidate.sha256,
                prepared: None,
                correction_parent: parent.map(|p| RevisionReference {
                    revision_id: p.revision_id,
                    asset_id: p.asset_id,
                    source_id: p.revision.source_id,
                    sha256: p.revision.sha256.clone(),
                }),
                name: Some("Panel".into()),
                tags: vec![],
                operation_id: None,
            },
        )
        .unwrap()
    }

    fn nine_slice(&self) -> ProjectNineSlice {
        prepare_nine_slice(&self.projects, self.id).unwrap()
    }
}

fn picture(width: u32, height: u32) -> RgbaImage {
    RgbaImage::from_fn(width, height, |x, y| Rgba([x as u8, y as u8, 73, 128]))
}

fn settings(fill: NineSliceFill) -> NineSliceSettings {
    NineSliceSettings {
        left: 2,
        top: 1,
        right: 3,
        bottom: 2,
        across: fill,
        down: fill,
        centre: NineSliceCentre::Draw,
    }
}

#[test]
fn drawing_keeps_all_four_corners_exact_at_both_panel_sizes() {
    let session = Session::new();
    let source = picture(13, 12);
    let approved = session.approve(&source, None);
    for width in [64, 112] {
        for fill in [
            NineSliceFill::Stretch,
            NineSliceFill::Tile,
            NineSliceFill::TileFit,
        ] {
            let (_, png) = session
                .nine_slice()
                .draw(DrawNineSliceInput {
                    project_id: session.id,
                    revision_id: approved.revision_id,
                    settings: settings(fill),
                    width,
                    height: 64,
                })
                .unwrap();
            let drawn = image::load_from_memory(&png).unwrap().into_rgba8();
            assert_eq!(drawn.dimensions(), (width, 64));
            for (x, source_x, columns) in [(0, 0, 2), (width - 3, 10, 3)] {
                for (y, source_y, rows) in [(0, 0, 1), (62, 10, 2)] {
                    for dx in 0..columns {
                        for dy in 0..rows {
                            assert_eq!(
                                drawn.get_pixel(x + dx, y + dy),
                                source.get_pixel(source_x + dx, source_y + dy)
                            );
                        }
                    }
                }
            }
        }
    }
}

impl Session {
    fn margins(
        &self,
        ids: &[Uuid],
    ) -> Result<gameartcraft_core::ui_kits::NineSliceMargins, NineSliceError> {
        self.nine_slice().margins(NineSliceMarginsInput {
            project_id: self.id,
            revision_ids: ids.to_vec(),
        })
    }

    fn save(
        &self,
        ids: &[Uuid],
        settings: NineSliceSettings,
    ) -> Result<gameartcraft_core::ui_kits::NineSliceMargins, NineSliceError> {
        self.nine_slice().save(SaveNineSliceInput {
            project_id: self.id,
            revision_ids: ids.to_vec(),
            settings,
        })
    }

    fn note(&self, id: Uuid) -> PathBuf {
        self.folder.join("nine-slice").join(format!("{id}.json"))
    }
}

#[test]
fn drawing_samples_edges_and_centre_and_can_leave_the_centre_empty() {
    let session = Session::new();
    let approved = session.approve(&picture(13, 12), None);
    let mut input = DrawNineSliceInput {
        project_id: session.id,
        revision_id: approved.revision_id,
        settings: settings(NineSliceFill::Stretch),
        width: 22,
        height: 22,
    };
    let draw = |input| {
        let (_, png) = session.nine_slice().draw(input).unwrap();
        image::load_from_memory(&png).unwrap().into_rgba8()
    };
    for (fill, top_edge, left_edge) in [
        (
            NineSliceFill::Stretch,
            [2, 5, 6, 6, 9, 9],
            [1, 4, 5, 5, 8, 9],
        ),
        (NineSliceFill::Tile, [2, 9, 2, 3, 9, 2], [1, 8, 9, 1, 8, 1]),
        (
            NineSliceFill::TileFit,
            [2, 9, 2, 3, 8, 9],
            [1, 8, 9, 1, 7, 9],
        ),
    ] {
        input.settings = settings(fill);
        let drawn = draw(input);
        for (x, expected) in [2, 9, 10, 11, 17, 18].into_iter().zip(top_edge) {
            assert_eq!(
                *drawn.get_pixel(x, 0),
                Rgba([expected, 0, 73, 128]),
                "{fill:?} top"
            );
            assert_eq!(
                *drawn.get_pixel(x, 21),
                Rgba([expected, 11, 73, 128]),
                "{fill:?} bottom"
            );
        }
        for (y, expected) in [1, 8, 9, 10, 17, 19].into_iter().zip(left_edge) {
            assert_eq!(
                *drawn.get_pixel(0, y),
                Rgba([0, expected, 73, 128]),
                "{fill:?} left"
            );
            assert_eq!(
                *drawn.get_pixel(21, y),
                Rgba([12, expected, 73, 128]),
                "{fill:?} right"
            );
        }
        assert_eq!(
            *drawn.get_pixel(10, 10),
            Rgba([top_edge[2], left_edge[3], 73, 128])
        );
    }

    input.settings.centre = NineSliceCentre::Empty;
    let drawn = draw(input);
    assert_eq!(*drawn.get_pixel(10, 10), Rgba([0, 0, 0, 0]));
    assert_eq!(*drawn.get_pixel(10, 0), Rgba([2, 0, 73, 128]));
    input.width = 5;
    input.height = 3;
    let drawn = draw(input);
    assert_eq!(drawn.dimensions(), (5, 3));
    assert_eq!(*drawn.get_pixel(4, 2), Rgba([12, 11, 73, 128]));
}

#[test]
fn drawing_preserves_all_sixteen_bits_at_the_corners() {
    let session = Session::new();
    let path = session.root.path().join("sixteen.png");
    let image = image::ImageBuffer::from_fn(13, 12, |x, y| {
        Rgba([1281 + x as u16, 32767 + y as u16, 233, 12749])
    });
    image.save(&path).unwrap();
    let approved = session.approve_file(&path, None);
    let (_, png) = session
        .nine_slice()
        .draw(DrawNineSliceInput {
            project_id: session.id,
            revision_id: approved.revision_id,
            settings: settings(NineSliceFill::Stretch),
            width: 21,
            height: 19,
        })
        .unwrap();
    let image::DynamicImage::ImageRgba16(drawn) = image::load_from_memory(&png).unwrap() else {
        panic!("expected lossless RGBA16 output");
    };
    for (x, y, sx, sy) in [
        (0, 0, 0, 0),
        (20, 0, 12, 0),
        (0, 18, 0, 11),
        (20, 18, 12, 11),
    ] {
        assert_eq!(drawn.get_pixel(x, y), image.get_pixel(sx, sy));
    }
}

#[test]
fn margins_and_drawing_use_pixels_beyond_the_gallery_preview_size() {
    let session = Session::new();
    let source = picture(300, 32);
    let approved = session.approve(&source, None);
    let settings = NineSliceSettings {
        left: 130,
        right: 130,
        ..settings(NineSliceFill::Stretch)
    };
    let margins = session.save(&[approved.revision_id], settings).unwrap();
    assert_eq!(
        (margins.pictures[0].width, margins.pictures[0].height),
        (300, 32)
    );
    let (_, png) = session
        .nine_slice()
        .draw(DrawNineSliceInput {
            project_id: session.id,
            revision_id: approved.revision_id,
            settings,
            width: 260,
            height: 32,
        })
        .unwrap();
    let drawn = image::load_from_memory(&png).unwrap().into_rgba8();
    assert_eq!(drawn.get_pixel(259, 31), source.get_pixel(299, 31));
}

#[test]
fn saving_all_button_states_survives_reopen_without_editing_approved_files() {
    let mut session = Session::new();
    let approved = [
        session.approve(&picture(13, 12), None),
        session.approve(&picture(14, 12), None),
        session.approve(&picture(15, 12), None),
    ];
    let ids = approved.each_ref().map(|approval| approval.revision_id);
    let files = approved
        .iter()
        .flat_map(|approval| {
            [
                &approval.revision.image_path,
                &approval.revision.record_path,
            ]
        })
        .map(|path| {
            let path = session.folder.join(path);
            let bytes = fs::read(&path).unwrap();
            (path, bytes)
        })
        .collect::<Vec<_>>();
    let shared = settings(NineSliceFill::TileFit);
    session.save(&ids[..1], shared).unwrap();
    let result = session.margins(&ids).unwrap();
    assert_eq!(result.saved, None);
    assert_eq!(result.proposal.settings, shared);
    assert_eq!(result.proposal.from_revision_id, Some(ids[0]));
    let saved = session.save(&ids, shared).unwrap();
    assert_eq!(saved.saved, Some(shared));
    assert_eq!(
        saved
            .pictures
            .iter()
            .map(|p| p.revision_id)
            .collect::<Vec<_>>(),
        ids
    );
    let notes = ids.map(|id| fs::read(session.note(id)).unwrap());
    assert_eq!(session.save(&ids, shared).unwrap(), saved);
    assert_eq!(ids.map(|id| fs::read(session.note(id)).unwrap()), notes);
    session.projects.close();
    session.projects.open(&session.folder).unwrap();
    assert_eq!(session.margins(&ids).unwrap(), saved);
    for (path, bytes) in files {
        assert_eq!(fs::read(path).unwrap(), bytes);
    }
}

#[test]
fn revision_carries_an_older_note_as_a_proposal_until_its_own_save() {
    use gameartcraft_core::{
        editing::{self, ApplyPixelGridInput, GridFit, PixelGrid},
        generation::TargetSize,
    };
    let session = Session::new();
    let old = session.approve(&picture(13, 12), None);
    let old_settings = settings(NineSliceFill::Tile);
    session.save(&[old.revision_id], old_settings).unwrap();
    let correct = |previous: &Approval, width| {
        let candidate = editing::apply_pixel_grid(
            &session.projects,
            ApplyPixelGridInput {
                project_id: session.id,
                result_id: previous.revision.result_id,
                target_size: TargetSize { width, height: 14 },
                fit: GridFit::Pad,
                manual_grid: Some(PixelGrid {
                    pitch_x: 1.0,
                    pitch_y: 1.0,
                    phase_x: 0.0,
                    phase_y: 0.0,
                }),
                sampling: None,
                colors: None,
                palette_id: None,
                alpha_threshold: None,
                trim: false,
                guide_revision_id: None,
            },
        )
        .unwrap()
        .candidate;
        assets::approve(
            &session.projects,
            ApprovalInput {
                project_id: session.id,
                result_id: candidate.result_id,
                expected_sha256: candidate.sha256,
                prepared: None,
                name: None,
                tags: vec![],
                operation_id: None,
                correction_parent: Some(RevisionReference {
                    revision_id: previous.revision_id,
                    asset_id: previous.asset_id,
                    source_id: previous.revision.source_id,
                    sha256: previous.revision.sha256.clone(),
                }),
            },
        )
        .unwrap()
    };
    let middle = correct(&old, 15);
    let new = correct(&middle, 17);
    let proposed = session.margins(&[new.revision_id]).unwrap();
    assert_eq!(proposed.saved, None);
    assert_eq!(proposed.proposal.settings, old_settings);
    assert_eq!(proposed.proposal.from_revision_id, Some(old.revision_id));
    let new_settings = settings(NineSliceFill::Stretch);
    session.save(&[new.revision_id], new_settings).unwrap();
    assert_eq!(
        session.margins(&[old.revision_id]).unwrap().saved,
        Some(old_settings)
    );
    assert_eq!(
        session.margins(&[new.revision_id]).unwrap().saved,
        Some(new_settings)
    );
}

#[test]
fn invalid_revisions_and_margins_stop_the_entire_save_before_the_first_note() {
    let session = Session::new();
    let approved = session.approve(&picture(13, 12), None);
    let narrow = session.approve(&picture(5, 12), None);
    let shared = settings(NineSliceFill::Stretch);
    assert_eq!(
        session.save(&[approved.revision_id, narrow.revision_id], shared),
        Err(NineSliceError::MarginsDoNotFit)
    );
    assert_eq!(
        session.save(&[approved.revision_id, Uuid::new_v4()], shared),
        Err(NineSliceError::RevisionUnavailable)
    );
    assert!(!session.note(approved.revision_id).exists());
    session.save(&[approved.revision_id], shared).unwrap();
    let margins = session
        .margins(&[approved.revision_id, narrow.revision_id])
        .unwrap();
    assert_eq!(margins.saved, None);
    assert_eq!(margins.proposal.from_revision_id, None);
    assert!(margins.proposal.settings.left + margins.proposal.settings.right < 5);
    let draw = DrawNineSliceInput {
        project_id: session.id,
        revision_id: approved.revision_id,
        settings: shared,
        width: 4,
        height: 22,
    };
    assert_eq!(
        session.nine_slice().draw(draw),
        Err(NineSliceError::MarginsDoNotFit)
    );
    let changed = session.folder.join(&approved.revision.image_path);
    let original = fs::read(&changed).unwrap();
    picture(14, 12).save(&changed).unwrap();
    assert_eq!(
        session.margins(&[approved.revision_id]),
        Err(NineSliceError::RevisionUnavailable)
    );
    fs::write(&changed, original).unwrap();
    fs::remove_file(&changed).unwrap();
    assert_eq!(
        session
            .nine_slice()
            .draw(DrawNineSliceInput { width: 22, ..draw }),
        Err(NineSliceError::RevisionUnavailable)
    );
}

#[test]
fn a_damaged_or_newer_note_is_reported_and_preserved() {
    let session = Session::new();
    let first = session.approve(&picture(13, 12), None).revision_id;
    let second = session.approve(&picture(14, 12), None).revision_id;
    let original = settings(NineSliceFill::Tile);
    session.save(&[second], original).unwrap();
    let note = session.note(second);
    let mut newer: serde_json::Value = serde_json::from_slice(&fs::read(&note).unwrap()).unwrap();
    newer["schemaVersion"] = 2.into();
    for invalid in [b"broken".to_vec(), serde_json::to_vec(&newer).unwrap()] {
        fs::write(&note, &invalid).unwrap();
        assert_eq!(session.margins(&[second]), Err(NineSliceError::ReadFailed));
        assert_eq!(
            session.save(&[first, second], settings(NineSliceFill::Stretch)),
            Err(NineSliceError::ReadFailed)
        );
        assert!(!session.note(first).exists());
        assert_eq!(fs::read(&note).unwrap(), invalid);
    }
}

#[test]
fn guesses_for_the_approved_size_of_the_design_art() {
    let session = Session::new();
    let panel = include_bytes!(
        "../../../.claude/skills/verify-gameartcraft/journeys/fixtures/ui-kit/panel.png"
    );
    let ready = include_bytes!(
        "../../../.claude/skills/verify-gameartcraft/journeys/fixtures/ui-kit/ready.png"
    );
    for (bytes, width, height) in [(panel.as_slice(), 48, 48), (ready.as_slice(), 72, 24)] {
        let image = image::load_from_memory(bytes)
            .unwrap()
            .resize_exact(width, height, image::imageops::FilterType::Nearest)
            .into_rgba8();
        let approved = session.approve(&image, None);
        let result = session.margins(&[approved.revision_id]).unwrap();
        assert_eq!(result.proposal.from_revision_id, None);
        let proposal = result.proposal.settings;
        assert_eq!(proposal.left, proposal.right);
        assert_eq!(proposal.top, proposal.bottom);
        if width == 48 {
            assert_eq!((proposal.left, proposal.top), (8, 8));
        } else {
            assert!((8..=12).contains(&proposal.left));
            assert!((6..=10).contains(&proposal.top));
        }
    }
}
