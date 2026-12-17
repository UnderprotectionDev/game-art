#![cfg(unix)]

use gameartcraft_core::projects::{DamageReason, ProjectError, Projects};
use std::{fs, path::Path};

/// Damaged records left out at open, as (record path, reason).
fn damaged(projects: &mut Projects, folder: &Path) -> Vec<(String, DamageReason)> {
    let project = projects.open(folder).unwrap();
    projects.close();
    project
        .damaged_records
        .into_iter()
        .map(|record| (record.record_path.display().to_string(), record.reason))
        .collect()
}

const SOURCE: &str = "assets/knight/source.generation.json";
const CANDIDATE: &str = "assets/knight/candidate.generation.json";

fn candidate_only(reason: DamageReason) -> Vec<(String, DamageReason)> {
    vec![(CANDIDATE.into(), reason)]
}

/// An unreadable Source record hides the Candidate built on its PNG too.
fn source_and_candidate() -> Vec<(String, DamageReason)> {
    vec![
        (CANDIDATE.into(), DamageReason::BrokenLineage),
        (SOURCE.into(), DamageReason::InvalidRecord),
    ]
}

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
fn recovers_generation_records_from_a_populated_project_without_a_catalog() {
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
    assert_eq!(first.generation_records.len(), 2);
    assert_eq!(
        first.generation_records[0].image_path.to_str(),
        Some("assets/knight/candidate.png")
    );
    assert_eq!(
        first.generation_records[0].record_path.to_str(),
        Some("assets/knight/candidate.generation.json")
    );
    assert_eq!(
        first.generation_records[0].result_id.to_string(),
        "77777777-7777-4777-8777-777777777777"
    );
    assert_eq!(
        first.generation_records[1].image_path.to_str(),
        Some("assets/knight/source.png")
    );
    projects.close();
    fs::remove_file(folder.join("catalog.sqlite")).unwrap();
    let moved = root.path().join("moved");
    fs::rename(&folder, &moved).unwrap();
    let reopened = Projects::default().open(&moved).unwrap();
    assert_eq!(first.generation_records, reopened.generation_records);
    for item in reopened.generation_records {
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

// A newer record version stops the open; an unreadable result is left out.
#[test]
fn rejects_unknown_record_versions_and_leaves_out_unreadable_results_without_repairing_files() {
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
    let project = projects.open(folder.path()).unwrap();
    assert_eq!(project.generation_records.len(), 1);
    projects.close();
    assert_eq!(
        damaged(&mut projects, folder.path()),
        candidate_only(DamageReason::ImageMismatch)
    );
    assert_eq!(fs::read(&png).unwrap(), b"corrupted PNG");
    fs::copy(fixture.join("assets/knight/candidate.png"), &png).unwrap();
    assert_eq!(
        projects
            .open(folder.path())
            .unwrap()
            .generation_records
            .len(),
        2
    );
}

// A path outside the project makes the folder untrustworthy; an unknown
// field only damages that record.
#[test]
fn rejects_project_external_source_paths_and_leaves_out_unknown_record_fields() {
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
    let unknown = serde_json::to_vec(&record).unwrap();
    fs::write(&path, &unknown).unwrap();
    assert_eq!(
        damaged(&mut projects, folder.path()),
        source_and_candidate()
    );
    assert_eq!(fs::read(&path).unwrap(), unknown);
}

#[test]
fn leaves_out_unverified_actual_settings_in_a_portable_codex_record() {
    let folder = tempfile::tempdir().unwrap();
    copy_populated_project(folder.path());
    let path = folder.path().join("assets/knight/source.generation.json");
    let original = fs::read(&path).unwrap();
    let mut projects = Projects::default();
    projects.open(folder.path()).unwrap();
    projects.close();

    let mut record: serde_json::Value = serde_json::from_slice(&original).unwrap();
    record["generation"]["actualSettings"]["seed"] = 42.into();
    let modified = serde_json::to_vec(&record).unwrap();
    fs::write(&path, &modified).unwrap();
    assert_eq!(
        damaged(&mut projects, folder.path()),
        source_and_candidate()
    );
    assert_eq!(fs::read(&path).unwrap(), modified);
}

#[test]
fn a_verified_png_can_reopen_with_an_incomplete_turn_but_leaves_out_inconsistent_status() {
    use serde_json::{Value, json};

    let folder = tempfile::tempdir().unwrap();
    copy_populated_project(folder.path());
    let path = folder.path().join("assets/knight/source.generation.json");
    let mut record: Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
    let mut projects = Projects::default();

    for (status, reason) in [("pending", Value::Null), ("failed", json!("usageLimit"))] {
        record["generation"]["turnStatus"] = json!(status);
        record["generation"]["errorReason"] = reason;
        fs::write(&path, serde_json::to_vec(&record).unwrap()).unwrap();
        projects.open(folder.path()).unwrap();
        projects.close();
    }

    for (status, reason) in [
        ("futureStatus", Value::Null),
        ("completed", json!("failed")),
        ("pending", json!("interrupted")),
        ("failed", json!("unrecognizedReason")),
    ] {
        record["generation"]["turnStatus"] = json!(status);
        record["generation"]["errorReason"] = reason;
        let invalid = serde_json::to_vec(&record).unwrap();
        fs::write(&path, &invalid).unwrap();
        assert_eq!(
            damaged(&mut projects, folder.path()),
            source_and_candidate(),
            "turn status: {status}"
        );
        assert_eq!(fs::read(&path).unwrap(), invalid);
    }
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

#[test]
fn creates_with_existing_valid_records_and_recovers_the_same_results_on_open() {
    let folder = tempfile::tempdir().unwrap();
    let fixture = copy_populated_project(folder.path());
    fs::remove_file(folder.path().join("gameartcraft.json")).unwrap();
    let mut projects = Projects::default();
    let created = projects.create(folder.path(), "Existing assets").unwrap();
    assert_eq!(created.generation_records.len(), 2);
    projects.close();
    assert_eq!(projects.open(folder.path()).unwrap(), created);
    for result in created.generation_records {
        for path in [result.image_path, result.record_path] {
            assert_eq!(
                fs::read(folder.path().join(&path)).unwrap(),
                fs::read(fixture.join(&path)).unwrap()
            );
        }
    }
}

// Create and Open agree: an invalid existing record is left out, not fatal.
#[test]
fn creation_leaves_out_an_invalid_existing_record_without_changing_it() {
    let folder = tempfile::tempdir().unwrap();
    copy_populated_project(folder.path());
    fs::remove_file(folder.path().join("gameartcraft.json")).unwrap();
    let path = folder
        .path()
        .join("assets/knight/candidate.generation.json");
    fs::write(&path, b"invalid record").unwrap();
    let mut projects = Projects::default();
    let created = projects.create(folder.path(), "Existing assets").unwrap();
    assert_eq!(created.generation_records.len(), 1);
    projects.close();
    assert_eq!(
        damaged(&mut projects, folder.path()),
        candidate_only(DamageReason::InvalidRecord)
    );
    assert_eq!(fs::read(path).unwrap(), b"invalid record");
}

#[test]
fn readable_but_nonwritable_folder_cannot_be_opened_as_writer() {
    use std::os::unix::fs::PermissionsExt;
    let folder = tempfile::tempdir().unwrap();
    let fixture = copy_populated_project(folder.path());
    let original_permissions = fs::metadata(folder.path()).unwrap().permissions();
    fs::set_permissions(folder.path(), fs::Permissions::from_mode(0o555)).unwrap();
    let mut projects = Projects::default();
    let result = projects.open(folder.path());
    fs::set_permissions(folder.path(), original_permissions).unwrap();
    assert_eq!(result, Err(ProjectError::FolderNotWritable));
    assert!(projects.current().is_none());
    assert_eq!(fs::read_dir(folder.path()).unwrap().count(), 2);
    assert_eq!(
        fs::read(folder.path().join("gameartcraft.json")).unwrap(),
        fs::read(fixture.join("gameartcraft.json")).unwrap()
    );
    assert!(projects.open(folder.path()).is_ok());
}

#[test]
fn leaves_out_oversized_generation_record_even_when_json_is_valid() {
    let folder = tempfile::tempdir().unwrap();
    copy_populated_project(folder.path());
    let path = folder
        .path()
        .join("assets/knight/candidate.generation.json");
    let mut bytes = fs::read(&path).unwrap();
    bytes.resize(8 * 1024 * 1024 + 1, b' ');
    fs::write(&path, &bytes).unwrap();
    let mut projects = Projects::default();
    assert_eq!(
        damaged(&mut projects, folder.path()),
        candidate_only(DamageReason::InvalidRecord)
    );
    assert_eq!(fs::read(&path).unwrap(), bytes);
}

#[test]
fn leaves_out_a_valid_png_whose_dimensions_exceed_the_recovery_limit() {
    use sha2::{Digest, Sha256};
    let folder = tempfile::tempdir().unwrap();
    copy_populated_project(folder.path());
    let png = folder.path().join("assets/knight/candidate.png");
    image::RgbaImage::new(16_385, 1).save(&png).unwrap();
    let record_path = folder
        .path()
        .join("assets/knight/candidate.generation.json");
    let mut record: serde_json::Value =
        serde_json::from_slice(&fs::read(&record_path).unwrap()).unwrap();
    let bytes = fs::read(&png).unwrap();
    record["width"] = 16_385.into();
    record["height"] = 1.into();
    record["sha256"] = Sha256::digest(&bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<String>()
        .into();
    fs::write(&record_path, serde_json::to_vec(&record).unwrap()).unwrap();
    let mut projects = Projects::default();
    assert_eq!(
        damaged(&mut projects, folder.path()),
        candidate_only(DamageReason::InvalidRecord)
    );
    assert_eq!(fs::read(&png).unwrap(), bytes);
}
