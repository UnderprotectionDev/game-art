#[cfg(unix)]
use std::os::unix::fs::{MetadataExt, PermissionsExt};

use gameartcraft_core::{
    assets::{self, ApprovalInput, ProjectAssetsInput},
    exports::{self, ListExportsInput, PngExportError, WritePngInput, WrittenPng},
    projects::Projects,
};
use std::{
    fs,
    path::{Path, PathBuf},
};
use uuid::Uuid;

const PNG: &[u8] = include_bytes!("fixtures/export-inspection/32.png");

struct Session {
    root: tempfile::TempDir,
    folder: PathBuf,
    projects: Projects,
    history: ListExportsInput,
    input: WritePngInput,
}

impl Session {
    fn new() -> Self {
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join("project");
        let source = root.path().join("source.png");
        fs::create_dir(&folder).unwrap();
        fs::write(&source, PNG).unwrap();
        let mut projects = Projects::default();
        let project_id = projects.create(&folder, "Receipts").unwrap().id;
        let candidate =
            assets::import_png(&projects, ProjectAssetsInput { project_id }, &source).unwrap();
        let approval = assets::approve(
            &projects,
            ApprovalInput {
                project_id,
                result_id: candidate.result_id,
                expected_sha256: candidate.sha256,
                correction_parent: None,
                name: Some("Test Asset".into()),
                tags: vec![],
                operation_id: None,
                prepared: None,
            },
        )
        .unwrap();
        Self {
            root,
            folder,
            projects,
            history: ListExportsInput {
                project_id,
                asset_id: approval.asset_id,
            },
            input: WritePngInput {
                project_id,
                revision_id: approval.revision_id,
            },
        }
    }

    fn try_export(&self, path: &Path) -> Result<WrittenPng, PngExportError> {
        exports::prepare_png_export(&self.projects, self.input)
            .unwrap()
            .run(path, None)
    }

    fn export(&self, name: &str) -> WrittenPng {
        self.try_export(&self.root.path().join(name)).unwrap()
    }

    fn listed(&self) -> Vec<Uuid> {
        exports::list_exports(&self.projects, self.history)
            .unwrap()
            .entries
            .iter()
            .map(|entry| entry.receipt.export_id)
            .collect()
    }

    fn record(&self, name: impl std::fmt::Display) -> PathBuf {
        self.folder.join("png-exports").join(name.to_string())
    }

    fn receipt(&self, export_id: Uuid) -> PathBuf {
        self.record(format!("{export_id}.json"))
    }

    fn reopen(&mut self) {
        self.projects.close();
        self.projects.open(&self.folder).unwrap();
    }

    /// Leave the files of an export interrupted after its external publication.
    fn interrupt(&mut self, export_id: Uuid) {
        self.projects.close();
        fs::rename(self.receipt(export_id), self.record("pending.json")).unwrap();
    }
}

#[cfg(unix)]
fn set_mode(path: &Path, mode: u32) {
    fs::set_permissions(path, fs::Permissions::from_mode(mode)).unwrap();
}

#[test]
#[cfg(unix)]
fn damaged_receipts_do_not_stop_other_exports_or_the_history() {
    let session = Session::new();
    let healthy = session.export("healthy.png");
    let damaged = [
        Vec::new(),
        b"{\"schemaVersion\":1".to_vec(),
        fs::read(session.receipt(healthy.export_id)).unwrap(),
    ]
    .map(|bytes| {
        let path = session.receipt(Uuid::new_v4());
        fs::write(&path, &bytes).unwrap();
        (path, bytes)
    });
    let unreadable = session.receipt(Uuid::new_v4());
    fs::write(&unreadable, b"{}").unwrap();
    set_mode(&unreadable, 0o000);

    assert_eq!(session.listed(), [healthy.export_id]);
    let later = session.export("later.png");
    assert_eq!(session.listed(), [later.export_id, healthy.export_id]);
    for (path, bytes) in damaged {
        assert_eq!(fs::read(path).unwrap(), bytes);
    }
    assert!(unreadable.is_file());
}

#[test]
fn receipts_with_the_same_sequence_keep_a_stable_order() {
    let session = Session::new();
    let first = session.export("first.png");
    let mut merged: serde_json::Value =
        serde_json::from_slice(&fs::read(session.receipt(first.export_id)).unwrap()).unwrap();
    let copies = [Uuid::from_u128(u128::MAX), Uuid::from_u128(1)];
    for copy in copies {
        merged["receipt"]["exportId"] = copy.to_string().into();
        fs::write(session.receipt(copy), merged.to_string()).unwrap();
    }

    let order = [copies[1], first.export_id, copies[0]];
    assert_eq!(session.listed(), order);
    let later = session.export("later.png");
    assert_eq!(
        session.listed(),
        [later.export_id, order[0], order[1], order[2]]
    );
}

#[test]
#[cfg(unix)]
fn an_unlistable_destination_affects_only_its_own_file() {
    let session = Session::new();
    let locked = session.root.path().join("locked");
    fs::create_dir(&locked).unwrap();
    set_mode(&locked, 0o300);
    let refused = session.try_export(&locked.join("knight.png"));
    let other = session.try_export(&session.root.path().join("other.png"));
    let retried = session.try_export(&session.root.path().join("retried.png"));
    set_mode(&locked, 0o700);

    assert_eq!(refused, Err(PngExportError::ReceiptUncertain));
    let (other, retried) = (other.unwrap(), retried.unwrap());
    let listed = session.listed();
    assert_eq!(listed.len(), 3);
    assert_eq!(listed[..2], [retried.export_id, other.export_id]);
}

#[test]
#[cfg(unix)]
fn a_closed_destination_keeps_the_interrupted_receipt_until_access_returns() {
    let mut session = Session::new();
    let delivery = session.root.path().join("delivery");
    fs::create_dir(&delivery).unwrap();
    let written = session.try_export(&delivery.join("knight.png")).unwrap();
    session.interrupt(written.export_id);
    set_mode(&delivery, 0o000);
    session.reopen();
    let while_closed = exports::list_exports(&session.projects, session.history).is_ok();
    let other = session.try_export(&session.root.path().join("other.png"));
    set_mode(&delivery, 0o700);

    assert!(while_closed);
    assert_eq!(
        session.listed(),
        [other.unwrap().export_id, written.export_id]
    );
}

#[test]
fn a_damaged_interrupted_record_stays_on_disk_without_stopping_exports() {
    let session = Session::new();
    let healthy = session.export("healthy.png");
    let pending = session.record("pending.json");
    let deferred = session.record(format!("{}.deferred", Uuid::new_v4()));
    fs::write(&pending, b"").unwrap();
    fs::write(&deferred, b"not json").unwrap();

    assert_eq!(session.listed(), [healthy.export_id]);
    let later = session.export("later.png");
    assert_eq!(session.listed(), [later.export_id, healthy.export_id]);
    assert_eq!(fs::read(pending).unwrap(), b"");
    assert_eq!(fs::read(deferred).unwrap(), b"not json");
}

#[test]
fn issues_name_unreadable_records_and_only_the_requested_assets_waiting_destination() {
    use exports::{ExportHistoryIssue, ExportHistoryIssueReason::*};

    let session = Session::new();
    let drive = session.root.path().join("drive");
    fs::create_dir(&drive).unwrap();
    let written = session.try_export(&drive.join("knight.png")).unwrap();
    let intent = session.record(format!("{}.deferred", written.export_id));
    fs::rename(session.receipt(written.export_id), &intent).unwrap();
    fs::rename(drive, session.root.path().join("unmounted")).unwrap();
    let receipt = format!("{}.json", Uuid::new_v4());
    fs::write(session.record(&receipt), b"").unwrap();
    fs::create_dir(session.record("pending.json")).unwrap();

    let view = exports::list_exports(&session.projects, session.history).unwrap();
    assert_eq!(
        view.issues,
        [
            ExportHistoryIssue {
                reason: ReceiptUnreadable,
                file: format!("png-exports/{receipt}")
            },
            ExportHistoryIssue {
                reason: PendingUnreadable,
                file: "png-exports/pending.json".into()
            },
            ExportHistoryIssue {
                reason: DestinationUnconfirmed,
                file: written.path.to_str().unwrap().into()
            },
        ]
    );
    assert!(view.entries.is_empty());
    let project_id = session.input.project_id;
    let source = session.root.path().join("other-source.png");
    fs::write(&source, include_bytes!("fixtures/export-inspection/64.png")).unwrap();
    let candidate = assets::import_png(
        &session.projects,
        ProjectAssetsInput { project_id },
        &source,
    )
    .unwrap();
    let approval = assets::approve(
        &session.projects,
        ApprovalInput {
            project_id,
            result_id: candidate.result_id,
            expected_sha256: candidate.sha256,
            correction_parent: None,
            name: Some("Other Asset".into()),
            tags: vec![],
            operation_id: None,
            prepared: None,
        },
    )
    .unwrap();
    let other_export = exports::prepare_png_export(
        &session.projects,
        WritePngInput {
            project_id,
            revision_id: approval.revision_id,
        },
    )
    .unwrap()
    .run(&session.root.path().join("other.png"), None)
    .unwrap();

    let other = exports::list_exports(
        &session.projects,
        ListExportsInput {
            asset_id: approval.asset_id,
            project_id,
        },
    )
    .unwrap();
    assert_eq!(other.issues, view.issues[..2]);
    assert_eq!(other.entries.len(), 1);
    assert_eq!(other.entries[0].receipt, other_export);
    assert_eq!(fs::read(session.record(receipt)).unwrap(), b"");
    assert!(intent.is_file());
}

#[test]
fn same_path_ties_do_not_establish_replacement_order() {
    let session = Session::new();
    let first = session.export("knight.png");
    let mut record: serde_json::Value =
        serde_json::from_slice(&fs::read(session.receipt(first.export_id)).unwrap()).unwrap();
    record["sequence"] = u64::MAX.into();
    let tied = [Uuid::from_u128(1), Uuid::from_u128(2)];
    for id in tied {
        record["receipt"]["exportId"] = id.to_string().into();
        fs::write(session.receipt(id), record.to_string()).unwrap();
    }
    let later = session.export("saturated.png");
    let view = exports::list_exports(&session.projects, session.history).unwrap();
    assert_eq!(
        session.listed(),
        [tied[0], tied[1], later.export_id, first.export_id]
    );
    for entry in &view.entries[..3] {
        assert!(entry.order_unknown);
        assert_eq!(entry.replaced_by_export_id, None);
    }
    assert!(!view.entries[3].order_unknown);
    assert_eq!(view.entries[3].replaced_by_export_id, Some(tied[0]));
}

#[test]
#[cfg(unix)]
fn a_waiting_intent_blocks_replacement_of_its_own_destination() {
    let session = Session::new();
    let drive = session.root.path().join("drive");
    fs::create_dir(&drive).unwrap();
    let written = session.try_export(&drive.join("knight.png")).unwrap();
    let intent = session.record(format!("{}.deferred", written.export_id));
    fs::rename(session.receipt(written.export_id), &intent).unwrap();
    let metadata = fs::metadata(&written.path).unwrap();
    let nanos = |seconds, nanos| i128::from(seconds) * 1_000_000_000 + i128::from(nanos);
    let version = format!(
        "{}:{}:{}:{}:{}",
        metadata.dev(),
        metadata.ino(),
        metadata.len(),
        nanos(metadata.mtime(), metadata.mtime_nsec()),
        nanos(metadata.ctime(), metadata.ctime_nsec()),
    );
    set_mode(&drive, 0o300);
    let result = exports::prepare_png_export(&session.projects, session.input)
        .unwrap()
        .run(&written.path, Some(&version));
    set_mode(&drive, 0o700);

    assert_eq!(result, Err(PngExportError::ReceiptUncertain));
    assert!(intent.is_file());
    assert_eq!(fs::read(written.path).unwrap(), PNG);
    assert_eq!(session.listed(), [written.export_id]);
}

#[test]
#[cfg(unix)]
fn project_receipt_permissions_are_reported_before_publication() {
    let session = Session::new();
    let original = session.export("original.png");
    let directory = session.folder.join("png-exports");
    let delivery = session.root.path().join("refused.png");
    set_mode(&directory, 0o000);
    let read_denied = session.try_export(&delivery);
    set_mode(&directory, 0o500);
    let write_denied = session.try_export(&delivery);
    set_mode(&directory, 0o700);

    assert_eq!(read_denied, Err(PngExportError::ReceiptPermissionDenied));
    assert_eq!(write_denied, Err(PngExportError::ReceiptPermissionDenied));
    assert!(!delivery.exists());
    assert_eq!(session.listed(), [original.export_id]);
}

#[cfg(unix)]
#[test]
fn legacy_pending_completes_after_remount_and_is_removed_after_a_prior_commit() {
    let mut session = Session::new();
    let written = session.export("knight.png");
    session.interrupt(written.export_id);
    let pending = session.record("pending.json");
    let mut record: serde_json::Value =
        serde_json::from_slice(&fs::read(&pending).unwrap()).unwrap();
    record["identity"]["device"] = (record["identity"]["device"].as_u64().unwrap() ^ 1).into();
    fs::write(&pending, record.to_string()).unwrap();
    session.reopen();

    assert_eq!(session.listed(), [written.export_id]);
    assert!(!pending.exists());
    let receipt = session.receipt(written.export_id);
    fs::hard_link(&receipt, &pending).unwrap();
    assert_eq!(session.listed(), [written.export_id]);
    assert!(!pending.exists());
    assert!(receipt.is_file());
}

#[test]
fn a_conflicting_intent_and_receipt_are_left_unchanged() {
    use exports::{ExportHistoryIssue, ExportHistoryIssueReason::*};

    let session = Session::new();
    let written = session.export("knight.png");
    let receipt = session.receipt(written.export_id);
    let data = fs::read(&receipt).unwrap();
    let intent_name = format!("{}.deferred", written.export_id);
    let intent = session.record(&intent_name);
    let mut adjusted: serde_json::Value = serde_json::from_slice(&data).unwrap();
    adjusted["sequence"] = 12.into();
    fs::write(&intent, adjusted.to_string()).unwrap();

    let view = exports::list_exports(&session.projects, session.history).unwrap();
    assert_eq!(
        view.issues,
        [ExportHistoryIssue {
            reason: PendingUnreadable,
            file: format!("png-exports/{intent_name}"),
        }]
    );
    assert_eq!(view.entries[0].receipt, written);
    assert_eq!(fs::read(&receipt).unwrap(), data);
    assert_eq!(fs::read_to_string(&intent).unwrap(), adjusted.to_string());

    fs::write(&receipt, b"").unwrap();
    let view = exports::list_exports(&session.projects, session.history).unwrap();
    assert!(view.entries.is_empty());
    assert_eq!(view.issues.len(), 2);
    assert!(
        view.issues
            .iter()
            .any(|issue| issue.reason == PendingUnreadable)
    );
    assert_eq!(fs::read(receipt).unwrap(), b"");
    assert_eq!(fs::read_to_string(intent).unwrap(), adjusted.to_string());
}

#[test]
fn files_that_are_not_receipts_are_not_reported() {
    let session = Session::new();
    let written = session.export("knight.png");
    let id = written.export_id;
    for name in [
        format!("._{id}.json"),
        format!("{id} 2.json"),
        format!("._{id}.deferred"),
    ] {
        fs::write(session.record(name), b"").unwrap();
    }

    let view = exports::list_exports(&session.projects, session.history).unwrap();
    assert!(view.issues.is_empty());
    assert_eq!(session.listed(), [id]);
}

#[test]
#[cfg(unix)]
fn a_receipt_refused_after_publication_does_not_claim_that_nothing_was_written() {
    let session = Session::new();
    let locked = session.root.path().join("locked");
    fs::create_dir(&locked).unwrap();
    set_mode(&locked, 0o300);
    let destination = locked.join("knight.png");
    let result = session.try_export(&destination);
    let written = destination.is_file();
    set_mode(&locked, 0o700);

    assert_eq!(result, Err(PngExportError::ReceiptUncertain));
    assert!(written);
}

fn export_trace(session: &Session, export_id: Uuid, destination: &Path) -> PathBuf {
    let revision = session
        .projects
        .current_snapshot()
        .unwrap()
        .unwrap()
        .generation_records
        .into_iter()
        .find(|entry| entry.approved_revision.is_some())
        .unwrap();
    let path = session.record(format!("{export_id}.staging"));
    let bytes = format!(
        "{{\"schemaVersion\":1,\"projectId\":{},\"exportId\":{},\"destinationFolder\":{},\"revisionImagePath\":{}}}",
        serde_json::json!(session.history.project_id),
        serde_json::json!(export_id),
        serde_json::json!(destination),
        serde_json::json!(revision.image_path.to_str().unwrap().replace('\\', "/")),
    );
    fs::write(&path, bytes).unwrap();
    path
}

fn staged_png(destination: &Path, id: Uuid) -> PathBuf {
    destination.join(format!(".gac-export-{id}.tmp"))
}

#[test]
fn recovers_pre_intent_exports_when_the_destination_returns() {
    let mut session = Session::new();
    let kept = session.export("kept.png");
    let destination = session.root.path().canonicalize().unwrap().join("external");
    fs::create_dir(&destination).unwrap();
    let hidden = destination.with_file_name("unmounted");
    let mut traces = Vec::new();
    for bytes in [&[][..], &PNG[..22], PNG, b"my file"] {
        let id = Uuid::new_v4();
        let trace = export_trace(&session, id, &destination);
        let temp = staged_png(&destination, id);
        fs::write(&temp, bytes).unwrap();
        traces.push((trace, temp, bytes));
    }
    let untraced = staged_png(&destination, Uuid::new_v4());
    fs::write(&untraced, PNG).unwrap();
    let torn = session.record(format!("{}.staging", Uuid::new_v4()));
    fs::write(&torn, b"{\"schemaVersion\":1,\"project").unwrap();
    let unrelated = session.record(format!("{}.staging", Uuid::new_v4()));
    fs::write(&unrelated, b"{\"user\":1}").unwrap();
    let missing_temp = export_trace(&session, Uuid::new_v4(), &destination);
    fs::rename(&destination, &hidden).unwrap();

    session.reopen();
    assert_eq!(session.listed(), [kept.export_id]);
    assert!(traces.iter().all(|(trace, _, _)| trace.is_file()));
    assert!(!torn.exists());
    fs::rename(hidden, &destination).unwrap();
    assert_eq!(session.listed(), [kept.export_id]);
    for (trace, temp, bytes) in traces {
        assert!(!trace.exists());
        if bytes == b"my file" {
            assert_eq!(fs::read(temp).unwrap(), bytes);
        } else {
            assert!(!temp.exists());
        }
    }
    assert_eq!(fs::read(untraced).unwrap(), PNG);
    assert_eq!(fs::read(unrelated).unwrap(), b"{\"user\":1}");
    assert!(!missing_temp.exists());
}

#[cfg(not(unix))]
#[test]
fn missing_file_identity_keeps_the_intent_and_does_not_delete_an_unrelated_temp() {
    let mut session = Session::new();
    let delivery = session.export("pending.png");
    let id = delivery.export_id;
    let temp = staged_png(delivery.path.parent().unwrap(), id);
    fs::write(&temp, PNG).unwrap();
    session.interrupt(id);
    session.reopen();
    assert!(!session.listed().contains(&id));
    assert!(session.record("pending.json").is_file());
    assert_eq!(fs::read(&temp).unwrap(), PNG);
    fs::remove_file(&delivery.path).unwrap();
    assert!(!session.listed().contains(&id));
    assert!(!session.record("pending.json").exists());
    assert_eq!(fs::read(temp).unwrap(), PNG);
}

#[cfg(unix)]
#[test]
fn resolves_intents_and_removes_only_the_recorded_temp_identity() {
    let session = Session::new();
    for (name, modern, published, matching) in [
        ("legacy", false, true, true),
        ("modern", true, false, true),
        ("unrelated", false, true, false),
    ] {
        let delivery = session.export(&format!("{name}.png"));
        let id = delivery.export_id;
        let destination = delivery.path.parent().unwrap();
        let temp = staged_png(destination, id);
        if matching {
            fs::hard_link(&delivery.path, &temp).unwrap();
        } else {
            fs::write(&temp, PNG).unwrap();
        }
        let intent = session.record(if modern {
            format!("{id}.deferred")
        } else {
            "pending.json".into()
        });
        fs::rename(session.receipt(id), &intent).unwrap();
        let trace = modern.then(|| export_trace(&session, id, destination));
        if !published {
            fs::remove_file(&delivery.path).unwrap();
        }

        assert_eq!(session.listed().contains(&id), published);
        assert!(!intent.exists());
        if let Some(trace) = trace {
            assert!(!trace.exists());
        }
        if matching {
            assert!(!temp.exists());
        } else {
            assert_eq!(fs::read(temp).unwrap(), PNG);
        }
    }
}

#[test]
fn a_project_copy_leaves_a_locked_export_temp_alone() {
    let session = Session::new();
    session.export("kept.png");
    let id = Uuid::new_v4();
    let destination = session.root.path().canonicalize().unwrap();
    let trace = export_trace(&session, id, &destination);
    let temp = staged_png(&destination, id);
    let file = fs::File::create_new(&temp).unwrap();
    file.try_lock().unwrap();

    let copy = destination.join("copy");
    fn copy_directory(source: &Path, target: &Path) {
        fs::create_dir(target).unwrap();
        for entry in fs::read_dir(source).unwrap() {
            let entry = entry.unwrap();
            let path = target.join(entry.file_name());
            if entry.file_type().unwrap().is_dir() {
                copy_directory(&entry.path(), &path);
            } else if entry.file_name() != ".gameartcraft.lock" {
                fs::copy(entry.path(), path).unwrap();
            }
        }
    }
    copy_directory(&session.folder, &copy);
    let mut projects = Projects::default();
    projects.open(&copy).unwrap();
    let copy_trace = copy.join("png-exports").join(trace.file_name().unwrap());

    exports::list_exports(&projects, session.history).unwrap();
    assert!(copy_trace.is_file());
    assert_eq!(fs::metadata(&temp).unwrap().len(), 0);
    drop(file);
    exports::list_exports(&projects, session.history).unwrap();
    assert!(!copy_trace.exists());
    assert!(!temp.exists());
}
