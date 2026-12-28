#![cfg(unix)]
//! A Project with damaged records still opens. The damaged records and
//! everything built on them leave the usable set; no file is changed.

use gameartcraft_core::{
    assets::{self, Approval, ApprovalInput, PreparedApproval, ProjectAssetsInput},
    editing::{self, ApplyPixelGridInput, GridFit, PixelGrid},
    exports::{self, WritePngInput},
    generation::{RevisionReference, TargetSize},
    library::Library,
    projects::{DamageReason, DamagedRecordKind, Project, ProjectError, ProjectIdentity, Projects},
};
use sha2::{Digest, Sha256};
use std::{
    collections::BTreeMap,
    fs,
    path::{Path, PathBuf},
};
use uuid::Uuid;

const KNIGHT_CANDIDATE: Uuid = Uuid::from_u128(0x77777777_7777_4777_8777_777777777777);
const SOFT_PNG: &[u8] = include_bytes!("fixtures/pixel-grid-soft.png");

fn copy_tree(from: &Path, to: &Path) {
    fs::create_dir_all(to).unwrap();
    for entry in fs::read_dir(from).unwrap() {
        let entry = entry.unwrap();
        let target = to.join(entry.file_name());
        if entry.file_type().unwrap().is_dir() {
            copy_tree(&entry.path(), &target);
        } else {
            fs::copy(entry.path(), target).unwrap();
        }
    }
}

fn populated_project(folder: &Path) {
    let fixture = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/populated-project");
    copy_tree(&fixture, folder);
}

/// Every file path and its content hash, to prove open changes nothing.
fn snapshot(folder: &Path) -> BTreeMap<PathBuf, Vec<u8>> {
    fn walk(root: &Path, directory: &Path, files: &mut BTreeMap<PathBuf, Vec<u8>>) {
        for entry in fs::read_dir(directory).unwrap() {
            let path = entry.unwrap().path();
            if path.is_dir() {
                walk(root, &path, files);
            } else {
                let hash = Sha256::digest(fs::read(&path).unwrap()).to_vec();
                files.insert(path.strip_prefix(root).unwrap().to_path_buf(), hash);
            }
        }
    }
    let mut files = BTreeMap::new();
    walk(folder, folder, &mut files);
    files
}

/// Open and close, checking the folder is byte-for-byte unchanged.
fn open_untouched(folder: &Path) -> Project {
    let before = snapshot(folder);
    let mut projects = Projects::default();
    let project = projects.open(folder).unwrap();
    projects.close();
    assert_eq!(snapshot(folder), before);
    project
}

fn damaged(project: &Project) -> Vec<(Option<Uuid>, DamagedRecordKind, DamageReason)> {
    project
        .damaged_records
        .iter()
        .map(|record| (record.result_id, record.kind, record.reason))
        .collect()
}

fn active_assets(project: &Project) -> Vec<Uuid> {
    let mut assets: Vec<_> = project
        .generation_records
        .iter()
        .filter(|entry| entry.active_revision == Some(true))
        .filter_map(|entry| Some(entry.approved_revision.as_ref()?.asset_id))
        .collect();
    assets.sort();
    assets
}

fn grid_request(project_id: Uuid, result_id: Uuid, size: u32) -> ApplyPixelGridInput {
    ApplyPixelGridInput {
        sampling: None,
        guide_revision_id: None,
        colors: None,
        trim: false,
        project_id,
        result_id,
        target_size: TargetSize {
            width: size,
            height: size,
        },
        manual_grid: (size == 64).then_some(PixelGrid {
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

/// Import the soft knight and approve it as a new 32 px Asset.
fn approved_asset(projects: &Projects, project_id: Uuid, root: &Path, name: &str) -> Approval {
    let external = root.join(format!("{name}.png"));
    fs::write(&external, SOFT_PNG).unwrap();
    let source =
        assets::import_png(projects, ProjectAssetsInput { project_id }, &external).unwrap();
    let request = grid_request(project_id, source.result_id, 32);
    let preview = editing::preview_pixel_grid(projects, request).unwrap();
    assets::approve(
        projects,
        ApprovalInput {
            project_id,
            result_id: source.result_id,
            expected_sha256: source.sha256,
            prepared: Some(PreparedApproval {
                request,
                metadata: preview.metadata,
            }),
            correction_parent: None,
            name: Some(name.into()),
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap()
}

fn reference(approval: &Approval) -> RevisionReference {
    RevisionReference {
        asset_id: approval.asset_id,
        revision_id: approval.revision_id,
        source_id: approval.revision.source_id,
        sha256: approval.revision.sha256.clone(),
    }
}

/// Approve a 64 px grid correction of the Asset's active Revision.
fn corrected(projects: &Projects, project_id: Uuid, parent: &Approval) -> Approval {
    let candidate = editing::apply_pixel_grid(
        projects,
        grid_request(project_id, parent.revision.result_id, 64),
    )
    .unwrap()
    .candidate;
    assets::approve(
        projects,
        ApprovalInput {
            project_id,
            result_id: candidate.result_id,
            expected_sha256: candidate.sha256,
            prepared: None,
            correction_parent: Some(reference(parent)),
            name: None,
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap()
}

fn export(projects: &Projects, project_id: Uuid, revision_id: Uuid, path: &Path) -> bool {
    exports::prepare_png_export(
        projects,
        WritePngInput {
            project_id,
            revision_id,
        },
    )
    .and_then(|export| export.run(path, None))
    .is_ok()
}

#[test]
fn a_missing_source_png_leaves_out_its_dependents_and_keeps_the_rest_usable() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    populated_project(&folder);
    let mut projects = Projects::default();
    let project = projects.open(&folder).unwrap();
    let healthy = approved_asset(&projects, project.id, root.path(), "Healthy");
    projects.close();
    fs::remove_file(folder.join("assets/knight/source.png")).unwrap();

    let opened = open_untouched(&folder);
    let knight_source = Uuid::from_u128(0x33333333_3333_4333_8333_333333333333);
    assert_eq!(
        damaged(&opened),
        vec![
            (
                Some(KNIGHT_CANDIDATE),
                DamagedRecordKind::Candidate,
                DamageReason::BrokenLineage
            ),
            (
                Some(knight_source),
                DamagedRecordKind::Source,
                DamageReason::MissingImage
            ),
        ]
    );
    assert_eq!(active_assets(&opened), vec![healthy.asset_id]);
    assert!(
        opened
            .generation_records
            .iter()
            .all(|entry| entry.source_id != knight_source)
    );

    let project = projects.open(&folder).unwrap();
    // The Library keeps showing the healthy Asset and hides the knight.
    let library = Library::new(&root.path().join("device"));
    let gallery = library
        .list(
            &projects,
            ProjectAssetsInput {
                project_id: project.id,
            },
        )
        .unwrap();
    assert_eq!(gallery.approved.len(), 1);
    assert!(
        gallery
            .candidates
            .iter()
            .all(|candidate| candidate.result.result_id != KNIGHT_CANDIDATE)
    );
    // Writes built on the damaged Source fail like any unavailable result.
    assert!(
        editing::apply_pixel_grid(&projects, grid_request(project.id, KNIGHT_CANDIDATE, 32))
            .is_err()
    );
    // Healthy records still edit, approve and export.
    let correction = corrected(&projects, project.id, &healthy);
    let exported = root.path().join("exported-healthy.png");
    assert!(export(
        &projects,
        project.id,
        correction.revision_id,
        &exported
    ));
    assert!(exported.is_file());
}

#[test]
fn a_damaged_newer_revision_never_promotes_the_older_one() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Revisions").unwrap();
    let first = approved_asset(&projects, project.id, root.path(), "Knight");
    let second = corrected(&projects, project.id, &first);
    let other = approved_asset(&projects, project.id, root.path(), "Shield");
    projects.close();
    fs::remove_file(folder.join(&second.revision.image_path)).unwrap();

    let opened = open_untouched(&folder);
    let reasons: BTreeMap<_, _> = opened
        .damaged_records
        .iter()
        .map(|record| (record.result_id.unwrap(), (record.kind, record.reason)))
        .collect();
    assert_eq!(
        reasons[&second.revision.result_id],
        (DamagedRecordKind::Revision, DamageReason::MissingImage)
    );
    // The older Revision is not promoted: its whole Asset is left out.
    assert_eq!(
        reasons[&first.revision.result_id],
        (DamagedRecordKind::Revision, DamageReason::InvalidApproval)
    );
    assert_eq!(active_assets(&opened), vec![other.asset_id]);
    assert!(opened.generation_records.iter().all(|entry| {
        entry
            .approved_revision
            .as_ref()
            .is_none_or(|revision| revision.asset_id != first.asset_id)
    }));

    let project = projects.open(&folder).unwrap();
    assert!(
        editing::apply_pixel_grid(
            &projects,
            grid_request(project.id, first.revision.result_id, 64)
        )
        .is_err()
    );
    assert!(!export(
        &projects,
        project.id,
        first.revision_id,
        &root.path().join("exported-first.png")
    ));
    assert!(export(
        &projects,
        project.id,
        other.revision_id,
        &root.path().join("exported-other.png")
    ));
    // A snapshot after writes still names only the healthy Asset.
    let current = projects.current_snapshot().unwrap().unwrap();
    assert_eq!(active_assets(&current), vec![other.asset_id]);
}

#[test]
fn identity_follows_the_open_project_even_when_an_approval_breaks() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    assert_eq!(projects.identity(), None);

    let project = projects.create(&folder, "Art").unwrap();
    let identity = ProjectIdentity {
        id: project.id,
        folder: folder.canonicalize().unwrap(),
    };
    assert_eq!(projects.identity(), Some(identity.clone()));
    let approval = approved_asset(&projects, project.id, root.path(), "Knight");
    projects.close();
    assert_eq!(projects.identity(), None);

    projects.open(&folder).unwrap();
    assert_eq!(projects.identity(), Some(identity.clone()));
    assert!(projects.current_snapshot().is_ok());
    fs::write(folder.join(approval.revision.record_path), b"broken record").unwrap();
    assert_eq!(
        projects.current_snapshot(),
        Err(ProjectError::RecordInvalid)
    );
    assert_eq!(projects.identity(), Some(identity));
    projects.close();
    assert_eq!(projects.identity(), None);
}

#[test]
fn a_revision_record_that_cannot_name_its_asset_leaves_every_approval_out() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Unknown Asset").unwrap();
    let kept = approved_asset(&projects, project.id, root.path(), "Knight");
    let lost = approved_asset(&projects, project.id, root.path(), "Shield");
    projects.close();
    fs::write(folder.join(&lost.revision.record_path), b"{ not json").unwrap();

    let opened = open_untouched(&folder);
    let reasons: BTreeMap<_, _> = opened
        .damaged_records
        .iter()
        .map(|record| (record.result_id.unwrap(), record.reason))
        .collect();
    assert_eq!(
        reasons,
        BTreeMap::from([
            (lost.revision.result_id, DamageReason::InvalidRecord),
            (kept.revision.result_id, DamageReason::InvalidApproval),
        ])
    );
    assert!(active_assets(&opened).is_empty());
    // Both imported Sources stay usable as Candidates.
    assert_eq!(opened.generation_records.len(), 2);
}

#[test]
fn a_link_in_the_project_still_stops_the_open() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    populated_project(&folder);
    let png = folder.join("assets/knight/candidate.png");
    fs::remove_file(&png).unwrap();
    std::os::unix::fs::symlink(folder.join("assets/knight/source.png"), &png).unwrap();
    let before = snapshot(&folder);
    assert_eq!(
        Projects::default().open(&folder),
        Err(ProjectError::RecordInvalid)
    );
    assert_eq!(snapshot(&folder), before);
}
