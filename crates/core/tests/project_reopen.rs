#![cfg(unix)]

use gameartcraft_core::projects::{ProjectError, Projects};
use std::fs;

#[test]
fn closes_and_reopens_a_project_with_the_same_identity_after_moving_it() {
    let root = tempfile::tempdir().unwrap();
    let old = root.path().join("art");
    let moved = root.path().join("moved-art");
    fs::create_dir(&old).unwrap();
    fs::write(old.join("existing.txt"), b"keep").unwrap();
    let mut projects = Projects::default();
    let created = projects.create(&old, "Ormancı Platformer").unwrap();
    let manifest = fs::read(old.join("gameartcraft.json")).unwrap();

    projects.close();
    assert!(projects.current().is_none());
    fs::rename(&old, &moved).unwrap();
    let mut fresh_session = Projects::default();
    let reopened = fresh_session.open(&moved).unwrap();
    assert_eq!(reopened.id, created.id);
    assert_eq!(reopened.name, created.name);
    assert_eq!(reopened.folder, moved.canonicalize().unwrap());
    assert_eq!(fresh_session.current(), Some(&reopened));
    assert_eq!(fs::read(moved.join("gameartcraft.json")).unwrap(), manifest);
    assert_eq!(fs::read(moved.join("existing.txt")).unwrap(), b"keep");
}

fn copy_populated_project(folder: &std::path::Path) -> std::path::PathBuf {
    let fixture =
        std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/populated-project");
    fs::create_dir_all(folder.join("assets/knight")).unwrap();
    fs::copy(
        fixture.join("gameartcraft.json"),
        folder.join("gameartcraft.json"),
    )
    .unwrap();
    for entry in fs::read_dir(fixture.join("assets/knight")).unwrap() {
        let entry = entry.unwrap();
        fs::copy(
            entry.path(),
            folder.join("assets/knight").join(entry.file_name()),
        )
        .unwrap();
    }
    fixture
}

#[test]
fn recovers_saved_results_from_a_populated_project_without_a_catalog() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    let fixture = copy_populated_project(&folder);
    // These are not portable Generation Records, nor a source of execution state.
    fs::write(
        folder.join("job-journal.sqlite"),
        b"obsolete device journal",
    )
    .unwrap();
    fs::write(folder.join("catalog.sqlite"), b"obsolete index").unwrap();
    let mut projects = Projects::default();
    let first = projects.open(&folder).unwrap();
    assert_eq!(first.id.to_string(), "11111111-1111-4111-8111-111111111111");
    assert_eq!(first.saved_results.len(), 2);
    assert_eq!(
        first.saved_results[0].image_path.to_str(),
        Some("assets/knight/candidate.png")
    );
    assert_eq!(
        first.saved_results[0].record_path.to_str(),
        Some("assets/knight/candidate.generation.json")
    );
    assert_eq!(
        first.saved_results[0].result_id.to_string(),
        "77777777-7777-4777-8777-777777777777"
    );
    assert_eq!(
        first.saved_results[1].image_path.to_str(),
        Some("assets/knight/source.png")
    );
    projects.close();
    fs::remove_file(folder.join("catalog.sqlite")).unwrap();
    let moved = root.path().join("moved");
    fs::rename(&folder, &moved).unwrap();
    let reopened = Projects::default().open(&moved).unwrap();
    assert_eq!(first.saved_results, reopened.saved_results);
    for item in reopened.saved_results {
        for path in [item.image_path, item.record_path] {
            assert_eq!(
                fs::read(moved.join(&path)).unwrap(),
                fs::read(fixture.join(&path)).unwrap()
            );
        }
    }
    assert_eq!(
        fs::read(moved.join("job-journal.sqlite")).unwrap(),
        b"obsolete device journal"
    );
}

#[test]
fn rejects_missing_invalid_and_future_manifests_without_replacing_them() {
    let folder = tempfile::tempdir().unwrap();
    let manifest = folder.path().join("gameartcraft.json");
    let mut projects = Projects::default();
    assert_eq!(
        projects.open(folder.path()),
        Err(ProjectError::ManifestMissing)
    );
    let versions = [
        ("not-json", ProjectError::ManifestInvalid),
        (r#"{"schemaVersion":2}"#, ProjectError::UnsupportedVersion),
        (r#"{"schemaVersion":0}"#, ProjectError::UnsupportedVersion),
        (
            r#"{"schemaVersion":1,"id":"11111111-1111-4111-8111-111111111111","name":""}"#,
            ProjectError::ManifestInvalid,
        ),
    ];
    for (bytes, error) in versions {
        fs::write(&manifest, bytes).unwrap();
        assert_eq!(projects.open(folder.path()), Err(error));
        assert!(projects.current().is_none());
        assert_eq!(fs::read_to_string(&manifest).unwrap(), bytes);
    }
    fs::remove_file(manifest).unwrap();
    // A failed open releases ownership.
    assert!(
        Projects::default()
            .create(folder.path(), "Recovered")
            .is_ok()
    );
}

#[test]
fn rejects_unreadable_results_and_unknown_record_versions_without_repairing_files() {
    let folder = tempfile::tempdir().unwrap();
    let fixture = copy_populated_project(folder.path());
    let record = folder
        .path()
        .join("assets/knight/candidate.generation.json");
    let png = folder.path().join("assets/knight/candidate.png");
    let original = fs::read(&record).unwrap();
    let mut changed: serde_json::Value = serde_json::from_slice(&original).unwrap();
    changed["schemaVersion"] = 2.into();
    let new = serde_json::to_vec(&changed).unwrap();
    fs::write(&record, &new).unwrap();
    let mut projects = Projects::default();
    assert_eq!(
        projects.open(folder.path()),
        Err(ProjectError::UnsupportedVersion)
    );
    assert_eq!(fs::read(&record).unwrap(), new);
    fs::write(&record, original).unwrap();
    fs::write(&png, b"corrupted PNG").unwrap();
    assert_eq!(
        projects.open(folder.path()),
        Err(ProjectError::RecordInvalid)
    );
    assert!(projects.current().is_none());
    assert_eq!(fs::read(&png).unwrap(), b"corrupted PNG");
    fs::copy(fixture.join("assets/knight/candidate.png"), &png).unwrap();
    assert_eq!(projects.open(folder.path()).unwrap().saved_results.len(), 2);
}

#[test]
fn rejects_project_external_source_paths_and_unknown_record_fields() {
    let folder = tempfile::tempdir().unwrap();
    let fixture = copy_populated_project(folder.path());
    let path = folder.path().join("assets/knight/source.generation.json");
    let original = fs::read(fixture.join("assets/knight/source.generation.json")).unwrap();
    let mut record: serde_json::Value = serde_json::from_slice(&original).unwrap();
    record["sourcePath"] = fixture
        .join("assets/knight/source.png")
        .to_str()
        .unwrap()
        .into();
    fs::write(&path, serde_json::to_vec(&record).unwrap()).unwrap();
    let mut projects = Projects::default();
    assert_eq!(
        projects.open(folder.path()),
        Err(ProjectError::RecordInvalid)
    );
    let mut record: serde_json::Value = serde_json::from_slice(&original).unwrap();
    record["unrecognized"] = true.into();
    fs::write(&path, serde_json::to_vec(&record).unwrap()).unwrap();
    assert_eq!(
        projects.open(folder.path()),
        Err(ProjectError::RecordInvalid)
    );
    assert!(projects.current().is_none());
}

#[test]
fn an_open_project_keeps_ownership_until_closed() {
    let folder = tempfile::tempdir().unwrap();
    copy_populated_project(folder.path());
    let mut first = Projects::default();
    let mut second = Projects::default();
    let opened = first.open(folder.path()).unwrap();
    assert_eq!(first.open(folder.path()), Err(ProjectError::ProjectActive));
    assert_eq!(
        second.open(folder.path()),
        Err(ProjectError::OwnershipBlocked)
    );
    assert_eq!(first.current(), Some(&opened));
    first.close();
    assert_eq!(second.open(folder.path()).unwrap(), opened);
}

#[test]
fn rejects_conflicting_bytes_for_the_same_immutable_source_identity() {
    let folder = tempfile::tempdir().unwrap();
    copy_populated_project(folder.path());
    let path = folder
        .path()
        .join("assets/knight/candidate.generation.json");
    let mut record: serde_json::Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
    // Both paths and hashes independently describe valid PNG files, but they
    // cannot both describe the same immutable Source.
    record["sourcePath"] = record["imagePath"].clone();
    record["sourceSha256"] = record["sha256"].clone();
    fs::write(&path, serde_json::to_vec(&record).unwrap()).unwrap();
    let mut projects = Projects::default();
    assert_eq!(
        projects.open(folder.path()),
        Err(ProjectError::RecordInvalid)
    );
    assert!(projects.current().is_none());
}
