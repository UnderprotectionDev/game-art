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
        sampling: None,
        guide_revision_id: None,
        colors: None,
        trim: false,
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
        name: Some("Test Asset".into()),
        tags: vec![],
        operation_id: None,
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
    let inspection = editing::inspect_pixel_grid(
        &projects,
        assets::ImportedSourceInput {
            project_id: project.id,
            result_id: approval.revision.result_id,
        },
    )
    .unwrap();
    let recipe = inspection.starting_settings.unwrap();
    assert_eq!(recipe.manual_grid, request.manual_grid);
    assert_eq!(recipe.fit, request.fit);
    let untouched = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            result_id: approval.revision.result_id,
            ..request
        },
    )
    .unwrap();
    assert_eq!(
        fs::read(folder.join(untouched.candidate.image_path)).unwrap(),
        preview.target_png
    );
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
        sampling: None,
        guide_revision_id: None,
        colors: None,
        trim: false,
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
        name: Some("Test Asset".into()),
        tags: vec![],
        operation_id: None,
        prepared: Some(PreparedApproval {
            request,
            metadata: preview.metadata,
        }),
    };
    let mut stale = input.clone();
    stale.prepared.as_mut().unwrap().metadata.target_sha256 = "0".repeat(64);
    assert_eq!(
        assets::approve(&projects, stale.clone()),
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
    let palette = gameartcraft_core::styles::save_palette(
        &projects,
        gameartcraft_core::styles::SavePaletteInput {
            editing_id: None,
            project_id: project.id,
            name: "Knight palette".into(),
            colors: vec!["#102030".into(), "#ffa040".into()],
        },
    )
    .unwrap();
    let grid = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
            colors: None,
            trim: false,
            project_id: project.id,
            result_id: source.result_id,
            target_size: TargetSize {
                width: 32,
                height: 32,
            },
            manual_grid: Some(editing::PixelGrid {
                pitch_x: 4.0,
                pitch_y: 5.0,
                phase_x: 0.5,
                phase_y: 1.0,
            }),
            fit: GridFit::Crop,
            palette_id: Some(palette.id),
            alpha_threshold: Some(100),
        },
    )
    .unwrap();
    let recipe = grid.settings;
    let grid = grid.candidate;
    let reviewed = fs::read(folder.join(&grid.image_path)).unwrap();
    let approved = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: grid.result_id,
            expected_sha256: grid.sha256.clone(),
            correction_parent: None,
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
            prepared: None,
        },
    )
    .unwrap();
    assert_eq!(approved.revision.sha256, grid.sha256);
    assert_eq!(
        fs::read(folder.join(&approved.revision.image_path)).unwrap(),
        reviewed
    );
    let inspection = editing::inspect_pixel_grid(
        &projects,
        assets::ImportedSourceInput {
            project_id: project.id,
            result_id: approved.revision.result_id,
        },
    )
    .unwrap();
    assert_eq!(
        serde_json::to_value(&inspection).unwrap()["startingSettings"],
        serde_json::to_value(&recipe).unwrap()
    );
    assert_eq!(inspection.inherited_palette, Some(palette));
    let replay = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
            colors: None,
            trim: false,
            project_id: project.id,
            result_id: approved.revision.result_id,
            manual_grid: recipe.manual_grid,
            target_size: recipe.target_size,
            fit: recipe.fit,
            palette_id: None, // Retain the immutable inherited palette snapshot.
            alpha_threshold: recipe.alpha_threshold,
        },
    )
    .unwrap();
    assert_eq!(
        image::open(folder.join(&replay.candidate.image_path))
            .unwrap()
            .into_rgba8(),
        image::load_from_memory(&reviewed).unwrap().into_rgba8()
    );
    let live = projects.current_snapshot().unwrap().unwrap();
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
    assert_eq!(reopened.generation_records.len(), 4);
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
        sampling: None,
        guide_revision_id: None,
        colors: None,
        trim: false,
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
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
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
        name: Some("Test Asset".into()),
        tags: vec![],
        operation_id: None,
    };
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
        name: Some("Test Asset".into()),
        tags: vec![],
        operation_id: None,
        result_id: other_correction.result_id,
        expected_sha256: other_correction.sha256,
        ..input.clone()
    };
    assert_eq!(
        assets::approve(&projects, stale.clone()),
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
    let unrelated = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let unrelated_png = folder.join(&unrelated.image_path);
    fs::remove_file(&unrelated_png).unwrap();
    assert_eq!(active(&projects)[0].revision_id, second.revision_id);
    fs::write(&unrelated_png, original).unwrap();
    let latest_png = folder.join(&second.revision.image_path);
    fs::remove_file(&latest_png).unwrap();
    assert_eq!(
        projects.current_snapshot(),
        Err(gameartcraft_core::projects::ProjectError::RecordInvalid)
    );
    assert!(assets::approve(&projects, stale.clone()).is_err());
    fs::write(&latest_png, &bytes).unwrap();
    let mut changed = rgba.clone();
    changed.get_pixel_mut(0, 0).0[0] ^= 1;
    changed.save(&latest_png).unwrap();
    assert_eq!(
        projects.current_snapshot(),
        Err(gameartcraft_core::projects::ProjectError::RecordInvalid)
    );
    fs::write(&latest_png, &bytes).unwrap();
    let parent_record = folder.join(&correction.record_path);
    let parent_bytes = fs::read(&parent_record).unwrap();
    fs::write(&parent_record, b"broken candidate record").unwrap();
    assert_eq!(
        projects.current_snapshot(),
        Err(gameartcraft_core::projects::ProjectError::RecordInvalid)
    );
    fs::write(&parent_record, parent_bytes).unwrap();
    let latest_directory = latest_png.parent().unwrap();
    let moved = root.path().join("removed-revision");
    fs::rename(latest_directory, &moved).unwrap();
    assert_eq!(
        projects.current_snapshot(),
        Err(gameartcraft_core::projects::ProjectError::RecordInvalid)
    );
    assert!(assets::approve(&projects, stale.clone()).is_err());
    fs::rename(&moved, latest_directory).unwrap();
    let latest_record = folder.join(&second.revision.record_path);
    let latest_bytes = fs::read(&latest_record).unwrap();
    for remove in [false, true] {
        if remove {
            fs::remove_file(&latest_record).unwrap();
        } else {
            fs::write(&latest_record, b"broken record").unwrap();
        }
        assert!(
            projects.current_snapshot().is_err(),
            "damaged approval must not expose an older active Revision"
        );
        assert!(assets::approve(&projects, stale.clone()).is_err());
        fs::write(&latest_record, &latest_bytes).unwrap();
    }
    projects.close();
    projects.open(&folder).unwrap();
    assert_eq!(active(&projects).len(), 1);
    assert_eq!(active(&projects)[0].revision_id, second.revision_id);

    // A damaged record that is not approval evidence hides nothing.
    let unrelated_record = folder.join(&unrelated.record_path);
    let unrelated_bytes = fs::read(&unrelated_record).unwrap();
    fs::write(&unrelated_record, b"broken record").unwrap();
    assert_eq!(active(&projects)[0].revision_id, second.revision_id);
    fs::write(&unrelated_record, unrelated_bytes).unwrap();

    let correct = |projects: &Projects, size| {
        editing::apply_pixel_grid(
            projects,
            ApplyPixelGridInput {
                result_id: second.revision.result_id,
                target_size: TargetSize {
                    width: size,
                    height: size,
                },
                ..request
            },
        )
        .unwrap()
        .candidate
    };
    let approve = |projects: &Projects, candidate: &assets::Candidate, correction_parent| {
        assets::approve(
            projects,
            ApprovalInput {
                name: Some("Test Asset".into()),
                tags: vec![],
                operation_id: None,
                project_id: project.id,
                result_id: candidate.result_id,
                expected_sha256: candidate.sha256.clone(),
                prepared: None,
                correction_parent,
            },
        )
        .unwrap()
    };
    let parent = active(&projects).pop().unwrap();
    let variant = approve(&projects, &correct(&projects, 16), None);
    assert_ne!(variant.asset_id, first.asset_id);
    assert_eq!(active(&projects).len(), 2);
    assert!(active(&projects).contains(&parent));

    let enlarged = editing::apply_integer_scale(
        &projects,
        editing::ApplyIntegerScaleInput {
            project_id: project.id,
            result_id: correct(&projects, 32).result_id,
            factor: 2,
        },
    )
    .unwrap()
    .candidate;
    let third = approve(&projects, &enlarged, Some(parent));
    assert_eq!(third.asset_id, first.asset_id);
    projects.close();
    projects.open(&folder).unwrap();
    let revisions = active(&projects);
    assert_eq!(revisions.len(), 2);
    assert!(
        revisions
            .iter()
            .any(|revision| revision.revision_id == third.revision_id)
    );
}

#[test]
fn asset_names_are_required_kept_through_corrections_and_may_repeat() {
    use gameartcraft_core::assets::ApprovalError;
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("knight.png");
    fs::write(&external, include_bytes!("fixtures/pixel-grid-soft.png")).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Names").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let source = assets::import_png(&projects, scope, &external).unwrap();
    let second_source = assets::import_png(&projects, scope, &external).unwrap();
    let request = |result_id| ApplyPixelGridInput {
        sampling: None,
        guide_revision_id: None,
        colors: None,
        trim: false,
        project_id: project.id,
        result_id,
        target_size: TargetSize {
            width: 32,
            height: 32,
        },
        manual_grid: None,
        fit: GridFit::Pad,
        palette_id: None,
        alpha_threshold: None,
    };
    let approval = |result_id, sha256: &str, name: Option<&str>| {
        let request = request(result_id);
        let preview = editing::preview_pixel_grid(&projects, request).unwrap();
        ApprovalInput {
            project_id: project.id,
            result_id,
            expected_sha256: sha256.into(),
            prepared: Some(PreparedApproval {
                request,
                metadata: preview.metadata,
            }),
            correction_parent: None,
            name: name.map(str::to_owned),
            tags: vec![],
            operation_id: Some(uuid::Uuid::new_v4()),
        }
    };
    for invalid in [None, Some(""), Some("  \t "), Some("a\nb")] {
        assert_eq!(
            assets::approve(
                &projects,
                approval(source.result_id, &source.sha256, invalid)
            ),
            Err(ApprovalError::NameRequired)
        );
    }
    let long = "x".repeat(81);
    assert_eq!(
        assets::approve(
            &projects,
            approval(source.result_id, &source.sha256, Some(&long))
        ),
        Err(ApprovalError::NameRequired)
    );
    assert!(
        projects
            .current_snapshot()
            .unwrap()
            .unwrap()
            .generation_records
            .iter()
            .all(|entry| entry.approved_revision.is_none())
    );
    let input = approval(source.result_id, &source.sha256, Some("  Lantern keeper  "));
    let first = assets::approve(&projects, input.clone()).unwrap();
    // A repeated confirmation returns the same Revision even without a name.
    let retry = ApprovalInput {
        name: None,
        ..input
    };
    assert_eq!(assets::approve(&projects, retry).unwrap(), first);
    let repeated = assets::approve(
        &projects,
        approval(
            second_source.result_id,
            &second_source.sha256,
            Some("Lantern keeper"),
        ),
    )
    .unwrap();
    assert_ne!(repeated.asset_id, first.asset_id);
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
            ..request(first.revision.result_id)
        },
    )
    .unwrap()
    .candidate;
    let parent = gameartcraft_core::generation::RevisionReference {
        asset_id: first.asset_id,
        revision_id: first.revision_id,
        source_id: first.revision.source_id,
        sha256: first.revision.sha256.clone(),
    };
    let revised = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: correction.result_id,
            expected_sha256: correction.sha256,
            prepared: None,
            correction_parent: Some(parent),
            name: Some("Ignored".into()),
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap();
    projects.close();
    let reopened = projects.open(&folder).unwrap();
    let name_of = |revision_id| {
        reopened
            .generation_records
            .iter()
            .find(|entry| {
                entry
                    .approved_revision
                    .as_ref()
                    .is_some_and(|revision| revision.revision_id == revision_id)
            })
            .and_then(|entry| entry.asset_name.clone())
    };
    assert_eq!(
        name_of(first.revision_id).as_deref(),
        Some("Lantern keeper")
    );
    assert_eq!(
        name_of(revised.revision_id).as_deref(),
        Some("Lantern keeper")
    );
    assert_eq!(
        name_of(repeated.revision_id).as_deref(),
        Some("Lantern keeper")
    );
}

#[test]
fn tags_are_saved_with_a_new_asset_and_left_alone_by_a_correction() {
    use gameartcraft_core::{assets::ApprovalError, library::Library};
    use std::os::unix::fs::PermissionsExt;
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("knight.png");
    fs::write(&external, include_bytes!("fixtures/pixel-grid-soft.png")).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Tags").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let library = Library::new(&root.path().join("device"));
    let source = assets::import_png(&projects, scope, &external).unwrap();
    let input = |tags: &[&str]| ApprovalInput {
        project_id: project.id,
        result_id: source.result_id,
        expected_sha256: source.sha256.clone(),
        prepared: None,
        correction_parent: None,
        name: Some("Knight".into()),
        tags: tags.iter().map(ToString::to_string).collect(),
        operation_id: None,
    };
    let tag_directory = folder.join("asset-tags");
    let long = "x".repeat(49);
    for invalid in [vec!["  "], vec!["a\nb"], vec![&long], vec!["tag"; 33]] {
        assert_eq!(
            assets::approve(&projects, input(&invalid)),
            Err(ApprovalError::TagsInvalid)
        );
    }
    assert!(!tag_directory.exists());

    // The tag record is written before a rename into `assets` that must fail.
    let assets_directory = folder.join("assets");
    let permissions = fs::metadata(&assets_directory).unwrap().permissions();
    fs::set_permissions(&assets_directory, fs::Permissions::from_mode(0o555)).unwrap();
    let failed = assets::approve(&projects, input(&["Player"]));
    fs::set_permissions(&assets_directory, permissions).unwrap();
    assert_eq!(failed, Err(ApprovalError::WriteFailed));
    assert_eq!(fs::read_dir(&tag_directory).unwrap().count(), 0);
    assert!(library.list(&projects, scope).unwrap().approved.is_empty());

    // A crash after the tag record leaves a file no Revision references.
    let orphan = uuid::Uuid::new_v4();
    fs::write(
        tag_directory.join(format!("{orphan}.json")),
        format!(r#"{{"schemaVersion":1,"assetId":"{orphan}","tags":["Lost"]}}"#),
    )
    .unwrap();

    let first = assets::approve(&projects, input(&[" Player ", "player", "Sprite"])).unwrap();
    let expected = Some(vec!["Player".to_owned(), "Sprite".to_owned()]);
    let gallery = library.list(&projects, scope).unwrap();
    assert_eq!(gallery.asset_tags[&first.asset_id], expected);
    assert_eq!(gallery.tag_options, ["Player", "Sprite"]);
    let record = tag_directory.join(format!("{}.json", first.asset_id));
    let saved = fs::read(&record).unwrap();
    // A repeated confirmation returns the saved approval as it is.
    assert_eq!(
        assets::approve(&projects, input(&["Other"])).unwrap(),
        first
    );

    let correction = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
            colors: None,
            trim: false,
            project_id: project.id,
            result_id: first.revision.result_id,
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
    let revised = assets::approve(
        &projects,
        ApprovalInput {
            result_id: correction.result_id,
            expected_sha256: correction.sha256,
            correction_parent: Some(gameartcraft_core::generation::RevisionReference {
                asset_id: first.asset_id,
                revision_id: first.revision_id,
                source_id: first.revision.source_id,
                sha256: first.revision.sha256.clone(),
            }),
            ..input(&["Ignored"])
        },
    )
    .unwrap();
    assert_eq!(revised.asset_id, first.asset_id);
    assert_eq!(fs::read(&record).unwrap(), saved);
    assert_eq!(
        library.list(&projects, scope).unwrap().asset_tags[&first.asset_id],
        expected
    );
}

#[test]
fn approval_without_tags_writes_no_tag_record() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("knight.png");
    fs::write(&external, include_bytes!("fixtures/pixel-grid-soft.png")).unwrap();
    let mut projects = Projects::default();
    let project_id = projects.create(&folder, "No tags").unwrap().id;
    let source =
        assets::import_png(&projects, ProjectAssetsInput { project_id }, &external).unwrap();
    assets::approve(
        &projects,
        ApprovalInput {
            project_id,
            result_id: source.result_id,
            expected_sha256: source.sha256,
            prepared: None,
            correction_parent: None,
            name: Some("Knight".into()),
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap();
    assert!(!folder.join("asset-tags").exists());
}
