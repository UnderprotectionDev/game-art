#![cfg(unix)]

use gameartcraft_core::{
    assets::{self, ApprovalInput, ProjectAssetsInput},
    editing,
    exports::{self, ListExportsInput, WritePngInput},
    projects::Projects,
};
use serde_json::{Value, json};
use std::{
    fs,
    os::unix::fs::{PermissionsExt, symlink},
    os::unix::process::ExitStatusExt,
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    thread,
    time::{Duration, Instant},
};
use uuid::Uuid;

const PNG: &[u8] = include_bytes!("fixtures/export-inspection/32.png");
const SOURCE: &[u8] = include_bytes!("fixtures/populated-project/assets/knight/source.png");
const SOURCE_RECORD: &[u8] =
    include_bytes!("fixtures/populated-project/assets/knight/source.generation.json");

fn project(root: &Path) -> (PathBuf, Projects, Uuid) {
    let folder = root.join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let id = projects.create(&folder, "Recovery").unwrap().id;
    (folder, projects, id)
}

fn import(root: &Path, projects: &Projects, project_id: Uuid) -> assets::Candidate {
    assets::import_png(
        projects,
        ProjectAssetsInput { project_id },
        &root.join("source.png"),
    )
    .unwrap()
}

fn approve_with_tags(
    projects: &Projects,
    project_id: Uuid,
    candidate: assets::Candidate,
) -> assets::Approval {
    assets::approve(
        projects,
        ApprovalInput {
            project_id,
            result_id: candidate.result_id,
            expected_sha256: candidate.sha256,
            correction_parent: None,
            name: Some("Test Asset".into()),
            tags: vec!["knight".into()],
            operation_id: None,
            prepared: None,
        },
    )
    .unwrap()
}

#[test]
fn open_cleans_only_recognizable_local_staging() {
    let root = tempfile::tempdir().unwrap();
    let (folder, mut projects, _) = project(root.path());
    projects.close();

    let stage = folder.join(format!(".gameartcraft-{}.tmp", Uuid::new_v4()));
    fs::create_dir(&stage).unwrap();
    fs::write(stage.join("source.png"), &PNG[..5]).unwrap();
    fs::write(stage.join("source.generation.json"), b"{\n  \"schemaV").unwrap();
    let probe = folder.join(format!(".gameartcraft-{}.tmp", Uuid::new_v4()));
    fs::write(&probe, []).unwrap();
    let style = folder.join(format!(".style-profile-{}.tmp", Uuid::new_v4()));
    fs::write(&style, b"{\n  \"schemaVersion\": 1,").unwrap();

    let mut staged = vec![stage, probe, style];
    for (directory, bytes) in [
        ("palettes", b"{\n  \"schemaVersion\": 1,".as_slice()),
        (
            "reference-sets",
            b"{\n  \"schemaVersion\": 1,\n  \"set\": {".as_slice(),
        ),
        ("reference-checks", b"{\n  \"schemaVersion\": 1,".as_slice()),
        (
            "nine-slice",
            b"{\n  \"schemaVersion\": 1,\n  \"revisionId\": \"".as_slice(),
        ),
        ("asset-tags", b"{\n  \"schemaVersion\": 1,"),
        ("png-exports", b"{\"schemaVersion\":1,"),
    ] {
        let dir = folder.join(directory);
        fs::create_dir(&dir).unwrap();
        let path = dir.join(format!(".{}.tmp", Uuid::new_v4()));
        fs::write(&path, bytes).unwrap();
        staged.push(path);
    }

    let user_file = folder.join(format!(".gameartcraft-{}.tmp", Uuid::new_v4()));
    fs::write(&user_file, b"{\"user\":1}").unwrap();
    let wrong_name = folder.join(".gameartcraft-not-a-uuid.tmp");
    fs::write(&wrong_name, []).unwrap();
    let wrong_uuid = folder.join(format!(
        ".gameartcraft-{}.tmp",
        Uuid::new_v4().to_string().to_uppercase()
    ));
    fs::write(&wrong_uuid, []).unwrap();
    let mixed = folder.join(format!(".gameartcraft-{}.tmp", Uuid::new_v4()));
    fs::create_dir(&mixed).unwrap();
    fs::write(mixed.join("source.png"), PNG).unwrap();
    fs::write(mixed.join("notes.txt"), b"notes").unwrap();
    let link = folder.join(format!(".gameartcraft-{}.tmp", Uuid::new_v4()));
    symlink(&wrong_name, &link).unwrap();
    let external = root.path().join("external");
    fs::create_dir(&external).unwrap();
    let linked_temp = external.join(format!(".{}.tmp", Uuid::new_v4()));
    fs::write(&linked_temp, []).unwrap();
    symlink(&external, folder.join("assets")).unwrap();

    projects.open(&folder).unwrap();
    for path in staged {
        assert!(!path.exists(), "leftover {}", path.display());
    }
    assert_eq!(fs::read(&user_file).unwrap(), b"{\"user\":1}");
    assert_eq!(fs::read(wrong_name).unwrap(), b"");
    assert_eq!(fs::read(wrong_uuid).unwrap(), b"");
    assert_eq!(fs::read(mixed.join("source.png")).unwrap(), PNG);
    assert_eq!(fs::read(mixed.join("notes.txt")).unwrap(), b"notes");
    assert!(fs::symlink_metadata(link).unwrap().is_symlink());
    assert_eq!(fs::read(linked_temp).unwrap(), b"");
}

#[test]
fn incomplete_preparation_requires_matching_record_evidence() {
    let root = tempfile::tempdir().unwrap();
    let (folder, mut projects, project_id) = project(root.path());
    projects.close();
    fs::create_dir(folder.join("assets")).unwrap();
    let mut staged = Vec::new();
    for (state, matching) in [("pending", true), ("interrupted", true), ("pending", false)] {
        let id = Uuid::new_v4();
        let relative = format!("assets/{id}");
        let dir = folder.join(&relative);
        fs::create_dir(&dir).unwrap();
        let source = format!("{relative}/source.png");
        let mut record: Value = serde_json::from_slice(SOURCE_RECORD).unwrap();
        record["imagePath"] = json!(source);
        record["sourcePath"] = json!(source);
        record["sourceId"] = json!(Uuid::new_v4());
        record["resultId"] = json!(Uuid::new_v4());
        let generation = &mut record["generation"];
        generation["attemptId"] = json!(Uuid::new_v4());
        generation["requestedSettings"]["paletteLock"] = json!(true);
        generation["requestedSettings"]["palette"] =
            json!({"id": Uuid::new_v4(), "name": "Black", "colors": ["#000000", "#FFFFFF"]});
        generation["preparation"] = json!(state);
        fs::write(dir.join("source.png"), SOURCE).unwrap();
        fs::write(dir.join("source.generation.json"), record.to_string()).unwrap();

        record["imagePath"] = json!(format!("{relative}/result.png"));
        record["resultId"] = json!(Uuid::new_v4());
        record["generation"]["preparation"] = json!("locked");
        record["generation"]["paletteLockAlgorithmVersion"] = json!("1");
        if !matching {
            record["generation"]["attemptId"] = json!(Uuid::new_v4());
        }
        let image = dir.join("result.png");
        let large_png_stage = dir.join(".00000000-0000-4000-8000-000000000000.tmp");
        fs::write(&large_png_stage, PNG).unwrap();
        fs::OpenOptions::new()
            .write(true)
            .open(&large_png_stage)
            .unwrap()
            .set_len(9 * 1024 * 1024)
            .unwrap();
        let temp = dir.join(format!(".{}.tmp", Uuid::new_v4()));
        let replace = dir.join(format!("source.generation.{}.tmp", Uuid::new_v4()));
        fs::write(&image, SOURCE).unwrap();
        let fields = record.as_object_mut().unwrap();
        let schema = fields.remove("schemaVersion").unwrap();
        let result_id = fields.remove("resultId").unwrap();
        let rest = serde_json::to_string_pretty(&record).unwrap();
        fs::write(
            &temp,
            format!(
                "{{\n  \"schemaVersion\": {schema},\n  \"resultId\": {result_id},{}",
                &rest[1..]
            ),
        )
        .unwrap();
        fs::write(&replace, b"{\n  \"schemaV").unwrap();
        staged.push((image, temp, replace, large_png_stage, matching));
    }
    let unknown_dir = folder.join("assets").join(Uuid::new_v4().to_string());
    fs::create_dir(&unknown_dir).unwrap();
    let unknown = unknown_dir.join(format!(".{}.tmp", Uuid::new_v4()));
    fs::write(&unknown, PNG).unwrap();

    let open = projects.open(&folder).unwrap();
    assert_eq!(
        open.generation_records.len(),
        3,
        "{:?}",
        open.damaged_records
    );
    // A healthy image without its target size is not a damaged one.
    for record in &open.generation_records {
        let input = editing::CleanupInput {
            project_id,
            result_id: record.result_id,
            strokes: vec![],
        };
        assert_eq!(
            editing::preview_cleanup(&projects, input).err(),
            Some(editing::CleanupError::PreparationRequired)
        );
    }
    for (image, temp, replace, large_png_stage, matching) in staged {
        if matching {
            assert!(!image.exists(), "unrecorded prepared PNG remains");
        } else {
            assert_eq!(fs::read(image).unwrap(), SOURCE);
        }
        assert!(!temp.exists());
        assert!(!replace.exists());
        assert!(!large_png_stage.exists());
    }
    assert_eq!(fs::read(unknown).unwrap(), PNG);
}

#[test]
fn first_approval_cleanup_requires_a_marker_and_checks_the_revision() {
    let root = tempfile::tempdir().unwrap();
    let (folder, mut projects, id) = project(root.path());
    fs::write(root.path().join("source.png"), PNG).unwrap();
    let published = approve_with_tags(&projects, id, import(root.path(), &projects, id));
    projects.close();

    let tags = folder.join("asset-tags");
    let published_tags = tags.join(format!("{}.json", published.asset_id));
    let published_marker = tags.join(format!("{}.first-approval", published.asset_id));
    let published_bytes = fs::read(&published_tags).unwrap();
    fs::write(&published_marker, &published_bytes).unwrap();

    let mut paths = Vec::new();
    for (matching, marker) in [(true, true), (false, true), (true, false)] {
        let asset = Uuid::new_v4();
        let path = tags.join(format!("{asset}.json"));
        let evidence = tags.join(format!("{asset}.first-approval"));
        let bytes = format!(
            "{{\n  \"schemaVersion\": 1,\n  \"assetId\": \"{asset}\",\n  \"tags\": [\n    \"knight\"\n  ]\n}}"
        );
        let content = if matching {
            bytes.as_bytes()
        } else {
            b"user content"
        };
        fs::write(&path, content).unwrap();
        if marker {
            fs::write(&evidence, &bytes).unwrap();
        }
        paths.push((path, evidence, content.to_vec(), matching && marker));
    }
    let torn = tags.join(format!("{}.first-approval", Uuid::new_v4()));
    fs::write(&torn, b"{\n  \"schemaVersion\": 1,").unwrap();
    let user = tags.join(format!("{}.first-approval", Uuid::new_v4()));
    fs::write(&user, b"user marker").unwrap();

    projects.open(&folder).unwrap();
    assert!(!published_marker.exists());
    assert_eq!(fs::read(published_tags).unwrap(), published_bytes);
    assert!(!torn.exists());
    assert_eq!(fs::read(user).unwrap(), b"user marker");
    for (path, evidence, content, removed) in paths {
        assert!(!evidence.exists());
        if removed {
            assert!(!path.exists());
        } else {
            assert_eq!(fs::read(path).unwrap(), content);
        }
    }
}

#[test]
fn damaged_revision_preserves_first_approval_evidence() {
    let root = tempfile::tempdir().unwrap();
    let (folder, mut projects, id) = project(root.path());
    fs::write(root.path().join("source.png"), PNG).unwrap();
    let published = approve_with_tags(&projects, id, import(root.path(), &projects, id));
    projects.close();
    let tags = folder.join("asset-tags");
    let tag = tags.join(format!("{}.json", published.asset_id));
    let evidence = tags.join(format!("{}.first-approval", published.asset_id));
    let bytes = fs::read(&tag).unwrap();
    fs::write(&evidence, &bytes).unwrap();
    fs::write(folder.join(published.revision.record_path), b"damaged").unwrap();

    assert_eq!(projects.open(&folder).unwrap().damaged_records.len(), 1);
    assert_eq!(fs::read(tag).unwrap(), bytes);
    assert_eq!(fs::read(evidence).unwrap(), bytes);
}

#[test]
fn failed_cleanup_is_retried_without_blocking_open() {
    let root = tempfile::tempdir().unwrap();
    let (folder, mut projects, id) = project(root.path());
    projects.close();
    let stage = folder.join(format!(".gameartcraft-{}.tmp", Uuid::new_v4()));
    fs::create_dir(&stage).unwrap();
    let image = stage.join("source.png");
    fs::write(&image, PNG).unwrap();
    fs::set_permissions(&stage, fs::Permissions::from_mode(0o500)).unwrap();

    let opened = projects.open(&folder);
    fs::set_permissions(&stage, fs::Permissions::from_mode(0o700)).unwrap();
    assert_eq!(opened.unwrap().id, id);
    assert_eq!(fs::read(&image).unwrap(), PNG);
    projects.close();
    projects.open(&folder).unwrap();
    assert!(!stage.exists());
}

#[test]
fn interrupted_writer() {
    let Some(root) = std::env::var_os("GAC_LEFTOVERS_ROOT").map(PathBuf::from) else {
        return;
    };
    let (_, projects, id) = project(&root);
    for step in 0..100 {
        if step == 1 {
            fs::write(root.join("importing"), []).unwrap();
        }
        let candidate = import(&root, &projects, id);
        if step == 1 {
            fs::write(root.join("approving"), []).unwrap();
        }
        let approval = approve_with_tags(&projects, id, candidate);
        if step == 1 {
            fs::write(root.join("exporting"), []).unwrap();
        }
        exports::prepare_png_export(
            &projects,
            WritePngInput {
                project_id: id,
                revision_id: approval.revision_id,
            },
        )
        .unwrap()
        .run(&root.join(format!("export-{step}.png")), None)
        .unwrap();
    }
}

struct Writer(Child);

impl Drop for Writer {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}

#[test]
fn sigkill_sweep_leaves_only_published_files() {
    let mut leftovers = Vec::new();
    for step in 0..24 {
        let root = tempfile::tempdir().unwrap();
        let root = root.path().canonicalize().unwrap();
        fs::write(root.join("source.png"), PNG).unwrap();
        let mut writer = Writer(
            Command::new(std::env::current_exe().unwrap())
                .args(["--exact", "interrupted_writer"])
                .env("GAC_LEFTOVERS_ROOT", &root)
                .stdout(Stdio::null())
                .spawn()
                .unwrap(),
        );
        let barrier = root.join(["importing", "approving", "exporting"][step % 3]);
        let deadline = Instant::now() + Duration::from_secs(3);
        while !barrier.exists() {
            assert!(writer.0.try_wait().unwrap().is_none(), "writer exited");
            assert!(
                Instant::now() < deadline,
                "writer did not reach {barrier:?}"
            );
            thread::sleep(Duration::from_micros(100));
        }
        thread::sleep(Duration::from_micros((step / 3) as u64 * 311));
        writer.0.kill().unwrap();
        assert_eq!(writer.0.wait().unwrap().signal(), Some(9));

        let mut projects = Projects::default();
        let folder = root.join("project");
        let published: Vec<_> = files_under(&folder.join("assets"))
            .into_iter()
            .filter(|path| path.is_file())
            .collect();
        let deliveries: Vec<_> = files_under(&root)
            .into_iter()
            .filter(|path| {
                path.file_name()
                    .unwrap()
                    .to_string_lossy()
                    .starts_with("export-")
            })
            .collect();
        let open = projects.open(&folder).unwrap();
        assert!(open.damaged_records.is_empty());
        let assets: Vec<_> = open
            .generation_records
            .iter()
            .filter_map(|entry| entry.approved_revision.as_ref().map(|r| r.asset_id))
            .collect();
        assert!(!assets.is_empty());
        for asset_id in &assets {
            exports::list_exports(
                &projects,
                ListExportsInput {
                    project_id: open.id,
                    asset_id: *asset_id,
                },
            )
            .unwrap();
        }
        for path in published.iter().filter(|path| {
            !path
                .file_name()
                .unwrap()
                .to_string_lossy()
                .ends_with(".tmp")
        }) {
            assert!(path.is_file(), "published entry disappeared: {path:?}");
        }
        for path in deliveries {
            assert_eq!(fs::read(path).unwrap(), PNG);
        }
        for path in files_under(&root) {
            let name = path.file_name().unwrap().to_string_lossy();
            if name.ends_with(".tmp")
                || name.ends_with(".staging")
                || name.ends_with(".deferred")
                || name.ends_with(".first-approval")
            {
                leftovers.push(name.into_owned());
            } else if path.parent() == Some(folder.join("asset-tags").as_path()) {
                let id = Uuid::parse_str(path.file_stem().unwrap().to_str().unwrap()).unwrap();
                if !assets.contains(&id) {
                    leftovers.push(name.into_owned());
                }
            }
        }
    }
    assert!(leftovers.is_empty(), "{leftovers:?}");
}

fn files_under(path: &Path) -> Vec<PathBuf> {
    fs::read_dir(path)
        .unwrap()
        .flat_map(|entry| {
            let entry = entry.unwrap();
            if entry.file_type().unwrap().is_dir() {
                let mut children = files_under(&entry.path());
                children.push(entry.path());
                children
            } else {
                vec![entry.path()]
            }
        })
        .collect()
}
