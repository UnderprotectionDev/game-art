use gameartcraft_core::projects::Projects;
use std::fs;

#[cfg(any(unix, windows))]
#[test]
fn creates_manifest_in_selected_existing_folder_without_touching_files() {
    let root = tempfile::tempdir().unwrap();
    let art = root.path().join("art");
    fs::create_dir(&art).unwrap();
    fs::write(art.join("existing.png"), b"existing bytes").unwrap();
    fs::create_dir(art.join("nested")).unwrap();
    fs::write(art.join("nested/untouched.txt"), b"untouched").unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&art, "Ormancı Platformer").unwrap();
    assert_eq!(project.name, "Ormancı Platformer");
    assert_eq!(project.folder, art.canonicalize().unwrap());
    let manifest: serde_json::Value =
        serde_json::from_slice(&fs::read(art.join("gameartcraft.json")).unwrap()).unwrap();
    assert_eq!(
        manifest,
        serde_json::json!({
            "schemaVersion": 1, "id": project.id, "name": "Ormancı Platformer"
        })
    );
    assert_eq!(
        fs::read(art.join("existing.png")).unwrap(),
        b"existing bytes"
    );
    assert_eq!(
        fs::read(art.join("nested/untouched.txt")).unwrap(),
        b"untouched"
    );
    assert_eq!(
        fs::read_dir(art).unwrap().count(),
        3 + usize::from(cfg!(windows))
    );
}

#[cfg(unix)]
#[test]
fn ownership_is_required_before_writing_any_project_files() {
    use gameartcraft_core::projects::ProjectError;
    let root = tempfile::tempdir().unwrap();
    let owner = fs::File::open(root.path()).unwrap();
    owner.try_lock().unwrap();
    let mut projects = Projects::default();
    assert_eq!(
        projects.create(root.path(), "Blocked"),
        Err(ProjectError::OwnershipBlocked)
    );
    assert_eq!(fs::read_dir(root.path()).unwrap().count(), 0);
    assert!(projects.current().is_none());
}

#[cfg(any(unix, windows))]
#[test]
fn creation_does_not_replace_an_existing_manifest() {
    use gameartcraft_core::projects::ProjectError;
    let root = tempfile::tempdir().unwrap();
    let original = b"existing project data";
    fs::write(root.path().join("gameartcraft.json"), original).unwrap();
    let mut projects = Projects::default();
    assert_eq!(
        projects.create(root.path(), "Not a replacement"),
        Err(ProjectError::ProjectExists)
    );
    assert_eq!(
        fs::read(root.path().join("gameartcraft.json")).unwrap(),
        original
    );
    assert_eq!(
        fs::read_dir(root.path()).unwrap().count(),
        1 + usize::from(cfg!(windows))
    );
}

#[cfg(any(unix, windows))]
#[test]
fn new_empty_selected_folder_becomes_active_project_and_retains_ownership() {
    use gameartcraft_core::projects::ProjectError;
    let root = tempfile::tempdir().unwrap();
    let mut projects = Projects::default();
    let project = projects.create(root.path(), " New Project ").unwrap();
    assert_eq!(project.name, "New Project");
    assert_eq!(projects.current(), Some(&project));
    let mut another = Projects::default();
    assert_eq!(
        another.create(root.path(), "Other"),
        Err(ProjectError::OwnershipBlocked)
    );
}

#[test]
fn invalid_inputs_leave_no_project_files() {
    use gameartcraft_core::projects::ProjectError;
    let root = tempfile::tempdir().unwrap();
    let mut projects = Projects::default();
    assert_eq!(
        projects.create(root.path(), "  "),
        Err(ProjectError::InvalidName)
    );
    assert_eq!(
        projects.create(&root.path().join("not-selected"), "Valid"),
        Err(ProjectError::InvalidFolder)
    );
    assert_eq!(fs::read_dir(root.path()).unwrap().count(), 0);
}

#[cfg(any(unix, windows))]
#[test]
fn active_project_prevents_creation_in_another_folder() {
    use gameartcraft_core::projects::ProjectError;
    let first = tempfile::tempdir().unwrap();
    let second = tempfile::tempdir().unwrap();
    let mut projects = Projects::default();
    let project = projects.create(first.path(), "First").unwrap();
    assert_eq!(
        projects.create(second.path(), "Second"),
        Err(ProjectError::ProjectActive)
    );
    assert_eq!(projects.current(), Some(&project));
    assert_eq!(fs::read_dir(second.path()).unwrap().count(), 0);
}

#[cfg(windows)]
#[test]
fn nonempty_lock_file_is_never_truncated_or_used_for_ownership() {
    use gameartcraft_core::projects::ProjectError;
    let root = tempfile::tempdir().unwrap();
    let existing = root.path().join(".gameartcraft.lock");
    fs::write(&existing, b"existing bytes").unwrap();
    let mut projects = Projects::default();
    assert_eq!(
        projects.create(root.path(), "Project"),
        Err(ProjectError::WriteFailed)
    );
    assert_eq!(projects.open(root.path()), Err(ProjectError::WriteFailed));
    assert!(projects.current().is_none());
    assert_eq!(fs::read(existing).unwrap(), b"existing bytes");
    assert_eq!(fs::read_dir(root.path()).unwrap().count(), 1);
}

#[cfg(any(unix, windows))]
#[test]
fn folder_inspection_counts_real_entries_and_reads_manifest_without_write_ownership() {
    use gameartcraft_core::projects::inspect_folder;
    let root = tempfile::tempdir().unwrap();
    fs::write(root.path().join("existing.txt"), b"preserved").unwrap();
    fs::create_dir(root.path().join("nested")).unwrap();
    let before = inspect_folder(root.path()).unwrap();
    assert_eq!(before.existing_entries, 2);
    assert_eq!(before.project_name, None);
    assert!(!root.path().join("gameartcraft.json").exists());

    let mut projects = Projects::default();
    projects.create(root.path(), "Selected project").unwrap();
    let manifest = fs::read(root.path().join("gameartcraft.json")).unwrap();
    let after = inspect_folder(root.path()).unwrap();
    assert_eq!(after.project_name.as_deref(), Some("Selected project"));
    assert_eq!(after.existing_entries, 3);
    assert_eq!(
        fs::read(root.path().join("gameartcraft.json")).unwrap(),
        manifest
    );
    assert_eq!(
        fs::read(root.path().join("existing.txt")).unwrap(),
        b"preserved"
    );
}
