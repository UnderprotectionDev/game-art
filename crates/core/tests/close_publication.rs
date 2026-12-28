#![cfg(any(unix, windows))]

use gameartcraft_core::{
    ActionId,
    assets::{self, ApprovalInput, Candidate, ConfirmImportInput, ProjectAssetsInput},
    editing::{
        self, AlphaProfile, AlphaThresholdInput, ApplyBackgroundInput, ApplyHdResizeInput,
        ApplyIntegerScaleInput, ApplyPixelGridInput, BackgroundMethod, GridFit, HdFit, PixelGrid,
    },
    exports::{self, ListExportsInput, WritePngInput},
    generation::{ArtType, RevisionReference, TargetSize},
    library::Library,
    projects::{Project, Projects},
    styles::{
        self, GetStyleProfileInput, ListPalettesInput, PaletteError, SavePaletteInput,
        SaveStyleProfileInput, StyleProfileError,
    },
};
use std::{
    collections::BTreeSet,
    fmt::Debug,
    fs,
    path::{Path, PathBuf},
    sync::Barrier,
    thread,
    time::Duration,
};
use uuid::Uuid;

#[derive(Clone, Copy, Debug)]
enum Operation {
    Import,
    Grid,
    Scale,
    HdResize,
    Background,
    Threshold,
    Approval,
    Correction,
}

const OPERATIONS: [Operation; 8] = [
    Operation::Import,
    Operation::Grid,
    Operation::Scale,
    Operation::Background,
    Operation::Threshold,
    Operation::HdResize,
    Operation::Approval,
    Operation::Correction,
];

type Save = Box<dyn FnOnce() -> Result<Uuid, String> + Send>;

fn saved<T, E: Debug>(result: Result<T, E>, id: impl FnOnce(T) -> Uuid) -> Result<Uuid, String> {
    result.map(id).map_err(|error| format!("{error:?}"))
}

struct Fixture {
    root: tempfile::TempDir,
    folder: PathBuf,
    projects: Projects,
    scope: ProjectAssetsInput,
    source: Candidate,
}

impl Fixture {
    fn new() -> Self {
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join("project");
        let path = root.path().join("input.png");
        fs::create_dir(&folder).unwrap();
        fs::write(&path, include_bytes!("fixtures/pixel-grid-soft.png")).unwrap();
        let mut projects = Projects::default();
        let project_id = projects.create(&folder, "Close during save").unwrap().id;
        let scope = ProjectAssetsInput { project_id };
        let source = assets::import_png(&projects, scope, &path).unwrap();
        Self {
            root,
            folder,
            projects,
            scope,
            source,
        }
    }

    fn grid(&self, result_id: Uuid) -> ApplyPixelGridInput {
        ApplyPixelGridInput {
            project_id: self.scope.project_id,
            result_id,
            sampling: None,
            guide_revision_id: None,
            colors: None,
            trim: false,
            target_size: TargetSize {
                width: 32,
                height: 32,
            },
            manual_grid: Some(PixelGrid {
                pitch_x: 4.0,
                pitch_y: 4.0,
                phase_x: 0.0,
                phase_y: 0.0,
            }),
            fit: GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
        }
    }

    fn background(&self) -> ApplyBackgroundInput {
        ApplyBackgroundInput {
            project_id: self.scope.project_id,
            result_id: self.source.result_id,
            method: BackgroundMethod::Auto,
            profile: AlphaProfile::SingleObject,
        }
    }

    fn approval(&self, source: &Candidate, parent: Option<RevisionReference>) -> ApprovalInput {
        ApprovalInput {
            project_id: self.scope.project_id,
            result_id: source.result_id,
            expected_sha256: source.sha256.clone(),
            correction_parent: parent,
            prepared: None,
            name: Some("Test Asset".into()),
            tags: vec!["terrain".into()],
            operation_id: None,
        }
    }

    fn prepare(&self, operation: Operation) -> Save {
        match operation {
            Operation::Import => {
                let save = assets::prepare_import(
                    &self.projects,
                    ConfirmImportInput {
                        project_id: self.scope.project_id,
                        art_type: None,
                        target_size: None,
                    },
                    self.root.path().join("input.png"),
                    Some(self.source.sha256.clone()),
                )
                .unwrap();
                Box::new(move || {
                    saved(save.run(gameartcraft_core::ActionId::new()), |value| {
                        value.result_id
                    })
                })
            }
            Operation::Scale => {
                let grid =
                    editing::apply_pixel_grid(&self.projects, self.grid(self.source.result_id))
                        .unwrap();
                let save = editing::prepare_integer_scale(
                    &self.projects,
                    ApplyIntegerScaleInput {
                        project_id: self.scope.project_id,
                        result_id: grid.candidate.result_id,
                        factor: 2,
                    },
                )
                .unwrap();
                Box::new(move || {
                    saved(save.run(gameartcraft_core::ActionId::new()), |value| {
                        value.candidate.result_id
                    })
                })
            }
            Operation::HdResize => {
                let save = editing::prepare_hd_resize(
                    &self.projects,
                    ApplyHdResizeInput {
                        project_id: self.scope.project_id,
                        result_id: self.source.result_id,
                        target_size: Some(TargetSize {
                            width: 64,
                            height: 64,
                        }),
                        fit: HdFit::Contain,
                    },
                )
                .unwrap();
                Box::new(move || {
                    saved(save.run(gameartcraft_core::ActionId::new()), |value| {
                        value.candidate.result_id
                    })
                })
            }
            Operation::Grid => {
                let save =
                    editing::prepare_pixel_grid(&self.projects, self.grid(self.source.result_id))
                        .unwrap();
                Box::new(move || {
                    saved(save.run(gameartcraft_core::ActionId::new()), |value| {
                        value.candidate.result_id
                    })
                })
            }
            Operation::Background => {
                let save = editing::prepare_background_operation(&self.projects, self.background())
                    .unwrap();
                Box::new(move || {
                    saved(save.run(gameartcraft_core::ActionId::new()), |value| {
                        value.candidate.result_id
                    })
                })
            }
            Operation::Threshold => {
                let background =
                    editing::apply_background(&self.projects, self.background()).unwrap();
                let save = editing::prepare_alpha_threshold(
                    &self.projects,
                    AlphaThresholdInput {
                        project_id: self.scope.project_id,
                        result_id: background.candidate.result_id,
                        threshold: 128,
                    },
                )
                .unwrap();
                Box::new(move || {
                    saved(save.run(gameartcraft_core::ActionId::new()), |value| {
                        value.candidate.result_id
                    })
                })
            }
            Operation::Approval | Operation::Correction => {
                let input = if matches!(operation, Operation::Correction) {
                    let first =
                        assets::approve(&self.projects, self.approval(&self.source, None)).unwrap();
                    let parent = self
                        .projects
                        .current_snapshot()
                        .unwrap()
                        .unwrap()
                        .generation_records
                        .into_iter()
                        .find_map(|entry| entry.approved_revision)
                        .unwrap();
                    let correction = editing::apply_pixel_grid(
                        &self.projects,
                        self.grid(first.revision.result_id),
                    )
                    .unwrap();
                    self.approval(&correction.candidate, Some(parent))
                } else {
                    self.approval(&self.source, None)
                };
                let save = assets::prepare_approval(&self.projects, input).unwrap();
                Box::new(move || saved(save.run(), |value| value.revision.result_id))
            }
        }
    }

    fn verify_reopened(&mut self, result_id: Option<Uuid>) -> Project {
        // Open removes interrupted files, so inspect what the save left first.
        assert_no_staging(&self.folder);
        let saved_tags = entries(&self.folder.join("asset-tags"));
        let project = self.projects.open(&self.folder).unwrap();
        assert!(
            project.damaged_records.is_empty(),
            "{:?}",
            project.damaged_records
        );
        if let Some(result_id) = result_id {
            assert!(
                project
                    .generation_records
                    .iter()
                    .any(|entry| entry.result_id == result_id)
            );
        }
        let asset_ids: BTreeSet<_> = project
            .generation_records
            .iter()
            .filter_map(|entry| entry.approved_revision.as_ref())
            .map(|revision| format!("{}.json", revision.asset_id))
            .collect();
        for tags in saved_tags {
            assert!(
                asset_ids.contains(tags.file_name().unwrap().to_str().unwrap()),
                "orphaned tags {tags:?}"
            );
        }
        project
    }
}

fn entries(folder: &Path) -> BTreeSet<PathBuf> {
    match fs::read_dir(folder) {
        Ok(entries) => entries.map(|entry| entry.unwrap().path()).collect(),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => BTreeSet::new(),
        Err(error) => panic!("read {folder:?}: {error}"),
    }
}

fn assert_no_staging(folder: &Path) {
    for path in entries(folder) {
        assert!(
            !path
                .extension()
                .is_some_and(|extension| extension == "tmp" || extension == "first-approval"),
            "{path:?}"
        );
        if path.is_dir() {
            assert_no_staging(&path);
        }
    }
}

fn observe<T>(worker: &thread::JoinHandle<T>, mut condition: impl FnMut() -> bool) -> bool {
    loop {
        if condition() {
            return true;
        }
        if worker.is_finished() {
            return condition();
        }
        thread::yield_now();
    }
}

#[test]
fn close_first_saves() {
    for operation in OPERATIONS {
        close_first(operation, "");
    }
}

#[test]
fn close_first_approval_tags() {
    close_first(Operation::Approval, "asset-tags");
}

fn close_first(operation: Operation, phase: &str) {
    let mut witnessed_close_first = false;
    for _ in 0..20 {
        let mut fixture = Fixture::new();
        let save = fixture.prepare(operation);
        let assets = fixture.folder.join("assets");
        let before = entries(&assets);
        let staging_folder = fixture.folder.join(phase);
        let staging_exists = || {
            entries(&staging_folder).iter().any(|path| {
                path.extension().is_some_and(|extension| extension == "tmp")
                    && (phase == "asset-tags"
                        || path.file_name().is_some_and(|name| {
                            name.to_string_lossy().starts_with(".gameartcraft-")
                        }) && path.is_dir())
            })
        };
        let worker = thread::spawn(save);
        let observed = observe(&worker, staging_exists);
        fixture.projects.close();
        let staged_at_close = observed && staging_exists();
        let at_close = entries(&assets);

        let result = worker.join().unwrap();
        assert_eq!(
            entries(&assets),
            at_close,
            "{operation:?} published after Close ({phase})"
        );
        if staged_at_close {
            assert_eq!(
                at_close, before,
                "{operation:?} published after Close ({phase})"
            );
            assert!(
                result.is_err(),
                "{operation:?} succeeded after Close ({phase})"
            );
        }
        if let Err(error) = &result {
            assert_eq!(error, "ProjectRequired", "{operation:?} ({phase})");
            assert_eq!(
                at_close, before,
                "{operation:?} partially published ({phase})"
            );
        }
        fixture.verify_reopened(result.ok());
        if staged_at_close {
            witnessed_close_first = true;
            break;
        }
    }
    assert!(
        witnessed_close_first,
        "Close never returned during {operation:?} staging ({phase})"
    );
}

#[test]
fn publish_first_retains_complete_results() {
    for operation in OPERATIONS {
        let mut fixture = Fixture::new();
        let save = fixture.prepare(operation);
        let assets = fixture.folder.join("assets");
        let before = entries(&assets);
        let worker = thread::spawn(save);
        assert!(
            observe(&worker, || entries(&assets) != before),
            "{operation:?} never published"
        );
        fixture.projects.close();
        let result_id = worker.join().unwrap().unwrap();
        let project = fixture.verify_reopened(Some(result_id));
        if matches!(operation, Operation::Approval | Operation::Correction) {
            let revision = project
                .generation_records
                .iter()
                .find(|entry| entry.result_id == result_id)
                .and_then(|entry| entry.approved_revision.as_ref())
                .unwrap();
            let library = Library::new(&fixture.root.path().join("device"));
            let gallery = library.list(&fixture.projects, fixture.scope).unwrap();
            assert_eq!(
                gallery.asset_tags[&revision.asset_id],
                Some(vec!["terrain".into()])
            );
        }
    }
}

#[test]
fn export_receipt_completes_after_destination_is_published() {
    let mut fixture = Fixture::new();
    let approval =
        assets::approve(&fixture.projects, fixture.approval(&fixture.source, None)).unwrap();
    let path = fixture.root.path().join("export.png");
    let destination = path.clone();
    let export = exports::prepare_png_export(
        &fixture.projects,
        WritePngInput {
            project_id: fixture.scope.project_id,
            revision_id: approval.revision_id,
        },
    )
    .unwrap();
    let worker = thread::spawn(move || export.run(&destination, None));
    assert!(observe(&worker, || path.exists()));
    fixture.projects.close();
    let receipt = worker.join().unwrap().unwrap();
    fixture.verify_reopened(Some(approval.revision.result_id));
    let history = exports::list_exports(
        &fixture.projects,
        ListExportsInput {
            project_id: fixture.scope.project_id,
            asset_id: approval.asset_id,
        },
    )
    .unwrap();
    assert!(history.issues.is_empty());
    assert_eq!(history.entries.len(), 1);
    assert_eq!(history.entries[0].receipt, receipt);
}

#[test]
fn waiter_tracks_ownership_until_the_last_operation_drops() {
    let mut fixture = Fixture::new();
    let operation = fixture.prepare(Operation::Import);
    let waiter = fixture.projects.closed_projects_waiter();
    fixture.projects.close();
    assert!(!waiter.wait(Duration::ZERO));
    drop(operation);
    assert!(waiter.wait(Duration::ZERO));
    fixture.verify_reopened(None);
}

#[test]
fn style_saves_publish_before_close_or_leave_no_record() {
    for close_first in [true, false] {
        let mut fixture = Fixture::new();
        let project_id = fixture.scope.project_id;
        let styles = styles::prepare_styles(&fixture.projects);
        let start = Barrier::new(3);
        thread::scope(|scope| {
            let palette = scope.spawn(|| {
                start.wait();
                styles.save_palette(
                    SavePaletteInput {
                        editing_id: None,
                        project_id,
                        name: "Warm".into(),
                        colors: vec!["#ff0000".into()],
                    },
                    ActionId::new(),
                )
            });
            let profile = scope.spawn(|| {
                start.wait();
                styles.save_style_profile(SaveStyleProfileInput {
                    editing_id: None,
                    project_id,
                    name: "Portraits".into(),
                    rules: "Use large shapes".into(),
                    art_type: ArtType::PixelArt,
                    palette_id: None,
                    palette_lock: false,
                    reference_revision_id: None,
                    reference_names: None,
                })
            });
            if close_first {
                fixture.projects.close();
                start.wait();
            } else {
                start.wait();
                fixture.projects.close();
            }
            let palette_files = || {
                entries(&fixture.folder.join("palettes"))
                    .into_iter()
                    .filter(|path| path.extension().is_some_and(|ext| ext == "json"))
                    .collect::<BTreeSet<_>>()
            };
            let profile_path = fixture.folder.join("style-profile.json");
            let at_close = (palette_files(), profile_path.exists());
            let palette = palette.join().unwrap();
            let profile = profile.join().unwrap();

            assert_eq!(at_close, (palette_files(), profile_path.exists()));
            match palette {
                Ok(palette) => {
                    assert!(!close_first);
                    assert_eq!(
                        palette_files(),
                        BTreeSet::from([fixture
                            .folder
                            .join(format!("palettes/{}.json", palette.id))])
                    );
                }
                Err(error) => {
                    assert_eq!(error, PaletteError::ProjectRequired);
                    assert!(palette_files().is_empty());
                }
            }
            match profile {
                Ok(_) => {
                    assert!(!close_first);
                    assert!(profile_path.is_file());
                }
                Err(error) => {
                    assert_eq!(error, StyleProfileError::ProjectRequired);
                    assert!(!profile_path.exists());
                }
            }
            assert_no_staging(&fixture.folder);
        });
    }
}

#[test]
fn prepared_reads_reject_a_closed_project() {
    let mut fixture = Fixture::new();
    let project_id = fixture.scope.project_id;
    let imports = assets::prepare_import_list(&fixture.projects, fixture.scope).unwrap();
    let palette_lock =
        editing::prepare_palette_lock_list(&fixture.projects, fixture.scope).unwrap();
    let styles = styles::prepare_styles(&fixture.projects);

    fixture.projects.close();

    assert_eq!(imports.run(), Err(assets::ImportError::ProjectRequired));
    assert_eq!(
        palette_lock.run(),
        Err(editing::PaletteLockError::ProjectRequired)
    );
    assert_eq!(
        styles.list_palettes(ListPalettesInput { project_id }),
        Err(PaletteError::ProjectRequired)
    );
    assert_eq!(
        styles.get_style_profile(GetStyleProfileInput { project_id }),
        Err(StyleProfileError::ProjectRequired)
    );
}
