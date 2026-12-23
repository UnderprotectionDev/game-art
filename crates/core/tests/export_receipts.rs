#![cfg(unix)]

use gameartcraft_core::{
    assets::{self, ApprovalInput, ProjectAssetsInput},
    exports::{self, ListExportsInput, PngExportError, WritePngInput, WrittenPng},
    projects::Projects,
};
use std::{
    fs,
    os::unix::fs::PermissionsExt,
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

fn set_mode(path: &Path, mode: u32) {
    fs::set_permissions(path, fs::Permissions::from_mode(mode)).unwrap();
}

#[test]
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
