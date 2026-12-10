#![cfg(unix)]
use gameartcraft_core::{
    assets::{self, ApprovalInput, PreparedApproval, ProjectAssetsInput},
    editing::{self, ApplyPixelGridInput, GridFit},
    generation::TargetSize,
    projects::Projects,
};
use std::fs;

#[test]
fn selected_prepared_candidate_becomes_one_immutable_revision() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    let original = include_bytes!("fixtures/pixel-grid-soft.png");
    fs::write(&external, original).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Approval").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let candidate = assets::import_png(&projects, scope, &external).unwrap();
    let other = assets::import_png(&projects, scope, &external).unwrap();
    let request = ApplyPixelGridInput {
        project_id: project.id,
        result_id: candidate.result_id,
        target_size: TargetSize {
            width: 32,
            height: 32,
        },
        manual_grid: None,
        fit: GridFit::Pad,
        palette_id: None,
        alpha_threshold: None,
    };
    let preview = editing::preview_pixel_grid(&projects, request).unwrap();
    projects.close();
    let before = projects.open(&folder).unwrap();
    assert_eq!(before.generation_records.len(), 2);
    assert!(
        before
            .generation_records
            .iter()
            .all(|record| record.approved_revision.is_none())
    );
    let input = ApprovalInput {
        project_id: project.id,
        result_id: candidate.result_id,
        expected_sha256: candidate.sha256.clone(),
        correction_parent: None,
        prepared: Some(PreparedApproval {
            request,
            metadata: preview.metadata,
        }),
    };
    let approval = assets::approve(&projects, input.clone()).unwrap();
    assert_eq!(approval.candidate_result_id, candidate.result_id);
    assert_eq!(assets::approve(&projects, input).unwrap(), approval);
    let actual =
        image::load_from_memory(&fs::read(folder.join(&approval.revision.image_path)).unwrap())
            .unwrap()
            .into_rgba8();
    assert_eq!(actual.dimensions(), (32, 32));
    assert_eq!(actual.get_pixel(0, 0).0, [230, 40, 30, 255]);
    assert_eq!(
        actual,
        image::load_from_memory(&preview.target_png)
            .unwrap()
            .into_rgba8()
    );
    assert_eq!(
        fs::read(folder.join(&candidate.image_path)).unwrap(),
        original
    );
    assert_eq!(fs::read(folder.join(&other.image_path)).unwrap(), original);
    assert_eq!(
        projects
            .reference_preview(project.id, approval.revision_id)
            .unwrap(),
        preview.target_png
    );
    projects.close();
    let reopened = projects.open(&folder).unwrap();
    let approved: Vec<_> = reopened
        .generation_records
        .iter()
        .filter_map(|entry| entry.approved_revision.as_ref())
        .collect();
    assert_eq!(approved.len(), 1);
    assert_eq!(approved[0].asset_id, approval.asset_id);
    assert_eq!(approved[0].revision_id, approval.revision_id);
}

#[test]
fn invalid_or_stale_candidates_and_failed_publication_do_not_approve_anything() {
    use gameartcraft_core::assets::ApprovalError;
    use std::os::unix::fs::PermissionsExt;
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    let original = include_bytes!("fixtures/pixel-grid-soft.png");
    fs::write(&external, original).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Approval").unwrap();
    let candidate = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let request = ApplyPixelGridInput {
        project_id: project.id,
        result_id: candidate.result_id,
        target_size: TargetSize {
            width: 32,
            height: 32,
        },
        manual_grid: None,
        fit: GridFit::Pad,
        palette_id: None,
        alpha_threshold: None,
    };
    let preview = editing::preview_pixel_grid(&projects, request).unwrap();
    let input = ApprovalInput {
        project_id: project.id,
        result_id: candidate.result_id,
        expected_sha256: candidate.sha256.clone(),
        correction_parent: None,
        prepared: Some(PreparedApproval {
            request,
            metadata: preview.metadata,
        }),
    };
    let mut stale = input.clone();
    stale.prepared.as_mut().unwrap().metadata.target_sha256 = "0".repeat(64);
    assert_eq!(
        assets::approve(&projects, stale),
        Err(ApprovalError::StalePreview)
    );
    let saved = folder.join(&candidate.image_path);
    fs::write(&saved, b"not a PNG").unwrap();
    assert_eq!(
        assets::approve(&projects, input.clone()),
        Err(ApprovalError::ArtifactUnavailable)
    );
    fs::remove_file(&saved).unwrap();
    assert_eq!(
        assets::approve(&projects, input.clone()),
        Err(ApprovalError::ArtifactUnavailable)
    );
    fs::write(&saved, original).unwrap();

    let permissions = fs::metadata(&folder).unwrap().permissions();
    fs::set_permissions(&folder, fs::Permissions::from_mode(0o555)).unwrap();
    let failed = assets::approve(&projects, input.clone());
    fs::set_permissions(&folder, permissions).unwrap();
    assert_eq!(failed, Err(ApprovalError::WriteFailed));
    projects.close();
    let project = projects.open(&folder).unwrap();
    assert_eq!(project.generation_records.len(), 1);
    assert!(project.generation_records[0].approved_revision.is_none());
    assert_eq!(fs::read(saved).unwrap(), original);
    assert!(assets::approve(&projects, input).is_ok());
}

#[test]
fn saved_grid_candidate_approval_keeps_its_exact_local_result() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    let original = include_bytes!("fixtures/pixel-grid-soft.png");
    fs::write(&external, original).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Approval").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let source = assets::import_png(&projects, scope, &external).unwrap();
    let grid = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            project_id: project.id,
            result_id: source.result_id,
            target_size: TargetSize {
                width: 32,
                height: 32,
            },
            manual_grid: None,
            fit: GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
        },
    )
    .unwrap()
    .candidate;
    let reviewed = fs::read(folder.join(&grid.image_path)).unwrap();
    let approved = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: grid.result_id,
            expected_sha256: grid.sha256.clone(),
            correction_parent: None,
            prepared: None,
        },
    )
    .unwrap();
    assert_eq!(approved.revision.sha256, grid.sha256);
    assert_eq!(
        fs::read(folder.join(&approved.revision.image_path)).unwrap(),
        reviewed
    );
    let live = projects.current_snapshot().unwrap();
    assert_eq!(
        live.generation_records
            .iter()
            .filter(|entry| entry.approved_candidate_result_id == Some(grid.result_id))
            .count(),
        1
    );
    assert_eq!(
        projects
            .reference_preview(project.id, approved.revision_id)
            .unwrap(),
        reviewed
    );
    assert_eq!(fs::read(folder.join(&source.image_path)).unwrap(), original);
    projects.close();
    let reopened = projects.open(&folder).unwrap();
    assert_eq!(reopened.generation_records.len(), 3);
    assert_eq!(
        reopened
            .generation_records
            .iter()
            .filter(|entry| entry.approved_revision.is_some())
            .count(),
        1
    );
}

#[test]
fn a_grid_correction_from_an_approved_revision_activates_only_after_commit() {
    use gameartcraft_core::assets::ApprovalError;
    use std::os::unix::fs::PermissionsExt;
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("knight.png");
    let original = include_bytes!("fixtures/pixel-grid-soft.png");
    fs::write(&external, original).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Knight").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let request = ApplyPixelGridInput {
        project_id: project.id,
        result_id: source.result_id,
        target_size: TargetSize {
            width: 32,
            height: 32,
        },
        manual_grid: None,
        fit: GridFit::Pad,
        palette_id: None,
        alpha_threshold: None,
    };
    let initial = editing::preview_pixel_grid(&projects, request).unwrap();
    let first = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: source.result_id,
            expected_sha256: source.sha256.clone(),
            prepared: Some(PreparedApproval {
                request,
                metadata: initial.metadata,
            }),
            correction_parent: None,
        },
    )
    .unwrap();
    let first_bytes = fs::read(folder.join(&first.revision.image_path)).unwrap();
    let first_record = fs::read(folder.join(&first.revision.record_path)).unwrap();
    let active = |projects: &Projects| {
        projects
            .current_snapshot()
            .unwrap()
            .generation_records
            .into_iter()
            .filter(|entry| entry.active_revision == Some(true))
            .map(|entry| entry.approved_revision.unwrap())
            .collect::<Vec<_>>()
    };
    let parent = active(&projects).pop().unwrap();
    let correction = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            result_id: first.revision.result_id,
            target_size: TargetSize {
                width: 64,
                height: 64,
            },
            manual_grid: Some(editing::PixelGrid {
                pitch_x: 4.0,
                pitch_y: 4.0,
                phase_x: 0.0,
                phase_y: 0.0,
            }),
            ..request
        },
    )
    .unwrap()
    .candidate;
    assert_eq!(active(&projects), vec![parent.clone()]);
    let input = ApprovalInput {
        project_id: project.id,
        result_id: correction.result_id,
        expected_sha256: correction.sha256.clone(),
        prepared: None,
        correction_parent: Some(parent.clone()),
    };
    let mut without_parent = input.clone();
    without_parent.correction_parent = None;
    assert_eq!(
        assets::approve(&projects, without_parent),
        Err(ApprovalError::CorrectionParentInvalid)
    );
    let permissions = fs::metadata(&folder).unwrap().permissions();
    fs::set_permissions(&folder, fs::Permissions::from_mode(0o555)).unwrap();
    let failed = assets::approve(&projects, input.clone());
    fs::set_permissions(&folder, permissions).unwrap();
    assert_eq!(failed, Err(ApprovalError::WriteFailed));
    assert_eq!(active(&projects), vec![parent.clone()]);
    let other_correction = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            result_id: first.revision.result_id,
            target_size: TargetSize {
                width: 16,
                height: 16,
            },
            ..request
        },
    )
    .unwrap()
    .candidate;
    let second = assets::approve(&projects, input.clone()).unwrap();
    let stale = ApprovalInput {
        result_id: other_correction.result_id,
        expected_sha256: other_correction.sha256,
        ..input.clone()
    };
    assert_eq!(
        assets::approve(&projects, stale),
        Err(ApprovalError::CorrectionParentInvalid)
    );
    assert_eq!(second.asset_id, first.asset_id);
    assert_ne!(second.revision_id, first.revision_id);
    assert_eq!(assets::approve(&projects, input).unwrap(), second);
    let bytes = fs::read(folder.join(&second.revision.image_path)).unwrap();
    let rgba = image::load_from_memory(&bytes).unwrap().into_rgba8();
    assert_eq!(rgba.dimensions(), (64, 64));
    assert_eq!(
        rgba,
        image::open(folder.join(&correction.image_path))
            .unwrap()
            .into_rgba8()
    );
    assert_eq!(fs::read(folder.join(&source.image_path)).unwrap(), original);
    assert_eq!(
        fs::read(folder.join(&first.revision.image_path)).unwrap(),
        first_bytes
    );
    assert_eq!(
        fs::read(folder.join(&first.revision.record_path)).unwrap(),
        first_record
    );
    assert_eq!(
        projects
            .reference_preview(project.id, first.revision_id)
            .unwrap(),
        first_bytes
    );
    assert_eq!(active(&projects)[0].revision_id, second.revision_id);
    projects.close();
    projects.open(&folder).unwrap();
    assert_eq!(active(&projects).len(), 1);
    assert_eq!(active(&projects)[0].revision_id, second.revision_id);
}
