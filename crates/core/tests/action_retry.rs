#![cfg(any(unix, windows))]

use gameartcraft_core::{
    ActionId,
    assets::{self, Candidate, ConfirmImportInput},
    editing::{
        self, AlphaProfile, AlphaThresholdInput, ApplyBackgroundInput, ApplyHdResizeInput,
        ApplyIntegerScaleInput, ApplyPaletteLockInput, ApplyPixelGridInput, BackgroundMethod,
        CleanupInput, CleanupPoint, ColorMapping, ColorVariantInput, GridFit, HdFit,
        PaletteRemapInput, PixelGrid,
    },
    generation::{ArtType, TargetSize},
    projects::Projects,
    styles::{self, PaletteError, SavePaletteInput},
};
use std::{
    collections::BTreeMap,
    fmt::Debug,
    fs,
    path::{Path, PathBuf},
    sync::Barrier,
    thread,
};
use uuid::Uuid;

struct Fixture {
    _root: tempfile::TempDir,
    folder: PathBuf,
    png: PathBuf,
    projects: Projects,
    project_id: Uuid,
}

impl Fixture {
    fn new(bytes: &[u8]) -> Self {
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join("project");
        let png = root.path().join("input.png");
        fs::create_dir(&folder).unwrap();
        fs::write(&png, bytes).unwrap();
        let mut projects = Projects::default();
        let project_id = projects.create(&folder, "Action retry").unwrap().id;
        Self {
            _root: root,
            folder,
            png,
            projects,
            project_id,
        }
    }

    fn prepare_import(&self, art_type: Option<ArtType>) -> assets::ImportOperation {
        assets::prepare_import(
            &self.projects,
            ConfirmImportInput {
                project_id: self.project_id,
                art_type,
                target_size: None,
            },
            self.png.clone(),
            None,
        )
        .unwrap()
    }

    fn palette(&self, name: &str, color: &str) -> SavePaletteInput {
        SavePaletteInput {
            editing_id: None,
            project_id: self.project_id,
            name: name.to_owned(),
            colors: vec![color.to_owned(), "#000000".into()],
        }
    }

    fn assert_no_staging(&self) {
        for folder in [&self.folder, &self.folder.join("palettes")] {
            if folder.exists() {
                for entry in fs::read_dir(folder).unwrap() {
                    assert!(
                        !entry
                            .unwrap()
                            .file_name()
                            .to_string_lossy()
                            .ends_with(".tmp")
                    );
                }
            }
        }
    }

    #[track_caller]
    fn exercise<E: Debug + PartialEq>(
        &self,
        apply: impl Fn(ActionId, bool) -> Result<Candidate, E>,
        conflict: E,
    ) -> Candidate {
        let id = Uuid::new_v4();
        let action: ActionId = id.to_string().parse().unwrap();
        let assets = self.folder.join("assets");
        let before = assets.read_dir().map_or(0, Iterator::count);
        let result = apply(action, false).unwrap();
        assert_eq!(result.result_id, id);
        let published = snapshot(&assets);
        assert_eq!(assets.read_dir().unwrap().count(), before + 1);
        assert_eq!(apply(action, false).unwrap(), result);
        assert_eq!(apply(action, true), Err(conflict));
        assert_eq!(snapshot(&assets), published);
        let fresh = apply(ActionId::new(), false).unwrap();
        assert_ne!(fresh.result_id, result.result_id);
        assert_eq!(fresh.sha256, result.sha256);
        assert_eq!(assets.read_dir().unwrap().count(), before + 2);
        self.assert_no_staging();
        result
    }
}

fn snapshot(folder: &Path) -> BTreeMap<PathBuf, Vec<u8>> {
    let mut files = BTreeMap::new();
    for entry in folder.read_dir().unwrap() {
        let path = entry.unwrap().path();
        if path.is_dir() {
            files.extend(snapshot(&path));
        } else {
            files.insert(path.clone(), fs::read(path).unwrap());
        }
    }
    files
}

#[test]
fn retries_each_image_operation_and_rejects_a_changed_recipe() {
    let fixture = Fixture::new(include_bytes!("fixtures/pixel-grid-soft.png"));
    let project_id = fixture.project_id;
    let projects = &fixture.projects;
    let source = fixture.exercise(
        |action, changed| {
            fixture
                .prepare_import(changed.then_some(ArtType::Hd))
                .run(action)
        },
        assets::ImportError::ActionConflict,
    );
    let result_id = source.result_id;
    let palette = styles::save_palette(projects, fixture.palette("Retry", "#F01020")).unwrap();
    let alternative = styles::save_palette(projects, fixture.palette("Other", "#132AEA")).unwrap();

    fixture.exercise(
        |action, changed| {
            let input = ApplyPaletteLockInput {
                project_id,
                result_id,
                palette_id: (!changed).then_some(palette.id),
            };
            editing::prepare_palette_lock(projects, input)?
                .run(action)
                .map(|result| result.candidate)
        },
        editing::PaletteLockError::ActionConflict,
    );
    let grid = fixture.exercise(
        |action, changed| {
            let input = ApplyPixelGridInput {
                project_id,
                result_id,
                sampling: None,
                guide_revision_id: None,
                colors: None,
                trim: false,
                target_size: TargetSize {
                    width: if changed { 16 } else { 32 },
                    height: 32,
                },
                manual_grid: Some(PixelGrid {
                    pitch_x: 4.25,
                    pitch_y: 4.0,
                    phase_x: 0.25,
                    phase_y: 0.0,
                }),
                fit: GridFit::Pad,
                palette_id: None,
                alpha_threshold: None,
            };
            editing::prepare_pixel_grid(projects, input)?
                .run_checked(None, action)
                .map(|result| result.candidate)
        },
        editing::PixelGridError::ActionConflict,
    );
    fixture.exercise(
        |action, changed| {
            let input = ApplyIntegerScaleInput {
                project_id,
                result_id: grid.result_id,
                factor: if changed { 3 } else { 2 },
            };
            editing::prepare_integer_scale(projects, input)?
                .run(action)
                .map(|result| result.candidate)
        },
        editing::IntegerScaleError::ActionConflict,
    );
    fixture.exercise(
        |action, changed| {
            let input = ApplyHdResizeInput {
                project_id,
                result_id,
                target_size: Some(TargetSize {
                    width: 64,
                    height: 64,
                }),
                fit: if changed {
                    HdFit::Cover
                } else {
                    HdFit::Contain
                },
            };
            editing::prepare_hd_resize(projects, input)?
                .run(action)
                .map(|result| result.candidate)
        },
        editing::HdResizeError::ActionConflict,
    );
    let background = fixture.exercise(
        |action, changed| {
            let input = ApplyBackgroundInput {
                project_id,
                result_id,
                method: if changed {
                    BackgroundMethod::NativeAlpha
                } else {
                    BackgroundMethod::Auto
                },
                profile: AlphaProfile::SingleObject,
            };
            editing::prepare_background_operation(projects, input)?
                .run(action)
                .map(|result| result.candidate)
        },
        editing::BackgroundCandidateError::ActionConflict,
    );
    fixture.exercise(
        |action, changed| {
            let input = AlphaThresholdInput {
                project_id,
                result_id: background.result_id,
                threshold: if changed { 96 } else { 128 },
            };
            editing::prepare_alpha_threshold(projects, input)?
                .run(action)
                .map(|result| result.candidate)
        },
        editing::BackgroundCandidateError::ActionConflict,
    );
    fixture.exercise(
        |action, changed| {
            let input = PaletteRemapInput {
                project_id,
                result_id: grid.result_id,
                palette_id: if changed { alternative.id } else { palette.id },
            };
            let preview = editing::preview_palette_remap(projects, input)?;
            editing::prepare_palette_remap(projects, input)?
                .apply(&preview.sha256, action)
                .map(|result| result.candidate)
        },
        editing::PaletteRemapError::ActionConflict,
    );
    fixture.exercise(
        |action, changed| {
            let input = CleanupInput {
                project_id,
                result_id: grid.result_id,
                strokes: vec![
                    vec![vec![CleanupPoint {
                        x: u32::from(changed),
                        y: 0,
                    }]]
                    .into(),
                ],
            };
            let preview = editing::preview_cleanup(projects, input.clone())?;
            editing::prepare_cleanup(projects, input)?.apply(&preview.metadata.sha256, action)
        },
        editing::CleanupError::ActionConflict,
    );
    fixture.exercise(
        |action, changed| {
            let input = ColorVariantInput {
                project_id,
                result_id: grid.result_id,
                mappings: vec![ColorMapping {
                    source: [0, 0, 0],
                    target: [100, u8::from(changed), 100],
                }],
                mask: None,
                material: None,
            };
            let preview = editing::preview_color_variant(projects, input.clone())?;
            editing::prepare_color_variant(projects, input)?.run(&preview.metadata.sha256, action)
        },
        editing::ColorVariantError::ActionConflict,
    );
}

#[test]
fn a_reopened_project_reuses_the_result_and_rejects_damaged_media() {
    let mut fixture = Fixture::new(include_bytes!("fixtures/palette-lock.png"));
    let action = ActionId::new();
    let original = fixture.prepare_import(None).run(action).unwrap();
    drop(std::mem::take(&mut fixture.projects));
    let reopened = fixture.projects.open(&fixture.folder).unwrap();
    assert_eq!(reopened.generation_records.len(), 1);
    assert_eq!(fixture.prepare_import(None).run(action).unwrap(), original);

    fs::write(fixture.folder.join(&original.image_path), b"damaged PNG").unwrap();
    let assets = fixture.folder.join("assets");
    let damaged = snapshot(&assets);
    assert_eq!(
        fixture.prepare_import(None).run(action),
        Err(assets::ImportError::ActionConflict)
    );
    assert_eq!(snapshot(&assets), damaged);
    fixture.assert_no_staging();
}

#[test]
fn palette_creation_replays_until_the_record_is_edited() {
    let mut fixture = Fixture::new(include_bytes!("fixtures/palette-lock.png"));
    let id = Uuid::new_v4();
    let action = id.to_string().parse().unwrap();
    let request = fixture.palette("Created once", "#F01020");
    let original =
        styles::save_palette_with_action(&fixture.projects, request.clone(), action).unwrap();
    assert_eq!(original.id, id);
    let palettes = fixture.folder.join("palettes");
    let stored = snapshot(&palettes);
    assert_eq!(stored.len(), 1);
    drop(std::mem::take(&mut fixture.projects));
    fixture.projects.open(&fixture.folder).unwrap();
    let write = |input, action| styles::save_palette_with_action(&fixture.projects, input, action);
    assert_eq!(write(request.clone(), action).unwrap(), original);
    let changed = fixture.palette("Different", "#F01020");
    assert_eq!(
        write(changed.clone(), action),
        Err(PaletteError::ActionConflict)
    );
    assert_eq!(snapshot(&palettes), stored);
    let fresh = write(request.clone(), ActionId::new()).unwrap();
    assert_ne!(fresh.id, original.id);
    assert_eq!(palettes.read_dir().unwrap().count(), 2);

    let edited = write(
        SavePaletteInput {
            editing_id: Some(id),
            ..changed
        },
        ActionId::new(),
    )
    .unwrap();
    assert_eq!(edited.id, id);
    let edited_files = snapshot(&palettes);
    assert_eq!(write(request, action), Err(PaletteError::ActionConflict));
    assert_eq!(snapshot(&palettes), edited_files);
    fixture.assert_no_staging();
}

#[test]
fn concurrent_identical_writes_return_the_same_image_and_palette() {
    let fixture = Fixture::new(include_bytes!("fixtures/pixel-grid-soft.png"));
    let action = ActionId::new();
    let barrier = Barrier::new(2);
    thread::scope(|scope| {
        let write = || {
            let import = fixture.prepare_import(None);
            barrier.wait();
            import.run(action).unwrap()
        };
        let first = scope.spawn(write);
        let second = scope.spawn(write);
        assert_eq!(first.join().unwrap(), second.join().unwrap());
    });
    assert_eq!(fixture.folder.join("assets").read_dir().unwrap().count(), 1);

    let palette = fixture.palette("Concurrent", "#111111");
    thread::scope(|scope| {
        let write = || {
            barrier.wait();
            styles::save_palette_with_action(&fixture.projects, palette.clone(), action).unwrap()
        };
        let first = scope.spawn(write);
        let second = scope.spawn(write);
        assert_eq!(first.join().unwrap(), second.join().unwrap());
    });
    assert_eq!(
        fixture.folder.join("palettes").read_dir().unwrap().count(),
        1
    );
    fixture.assert_no_staging();
}

#[test]
fn legacy_project_opens_without_changing_its_records() {
    let fixture = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/populated-project");
    let folder = tempfile::tempdir().unwrap();
    fs::create_dir_all(folder.path().join("assets/knight")).unwrap();
    for path in snapshot(&fixture).into_keys() {
        fs::copy(
            &path,
            folder.path().join(path.strip_prefix(&fixture).unwrap()),
        )
        .unwrap();
    }
    let assets = folder.path().join("assets");
    let legacy = snapshot(&assets);
    let project = Projects::default().open(folder.path()).unwrap();
    assert_eq!(project.generation_records.len(), 2);
    assert_eq!(snapshot(&assets), legacy);
}

#[test]
fn a_nil_uuid_is_not_an_action_id() {
    assert!(
        "00000000-0000-0000-0000-000000000000"
            .parse::<ActionId>()
            .is_err()
    );
}
