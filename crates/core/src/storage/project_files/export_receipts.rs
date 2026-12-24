use super::{MAX_JSON_BYTES, leftovers, read_bounded, relative_path};
use crate::exports::WrittenPng;
use serde::{Deserialize, Serialize};
use std::{
    fs::{self, File, Metadata},
    io::{self, Write},
    path::{Path, PathBuf},
};
use uuid::Uuid;

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct PublicationIdentity {
    device: u64,
    inode: u64,
    length: u64,
    modified_seconds: i64,
    modified_nanoseconds: i64,
}

impl PublicationIdentity {
    pub(crate) fn matches_file(self, current: Self) -> bool {
        (self.device, self.inode, self.length) == (current.device, current.inode, current.length)
    }

    /// A removable volume can get another device number when it is remounted.
    pub(crate) fn matches_after_remount(self, current: Self) -> bool {
        Self {
            device: current.device,
            ..self
        } == current
    }

    #[cfg(unix)]
    pub(crate) fn of(metadata: &Metadata) -> Option<Self> {
        use std::os::unix::fs::MetadataExt;
        Some(Self {
            device: metadata.dev(),
            inode: metadata.ino(),
            length: metadata.len(),
            modified_seconds: metadata.mtime(),
            modified_nanoseconds: metadata.mtime_nsec(),
        })
    }

    #[cfg(not(unix))]
    pub(crate) fn of(_: &Metadata) -> Option<Self> {
        None
    }
}

#[derive(Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ExportRecord {
    schema_version: u32,
    project_id: Uuid,
    pub(crate) sequence: u64,
    pub(crate) receipt: WrittenPng,
    pub(crate) identity: Option<PublicationIdentity>,
}

pub(crate) struct PendingExportRecord {
    pub(crate) record: ExportRecord,
    pub(crate) file: PathBuf,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ExportStaging {
    schema_version: u32,
    project_id: Uuid,
    export_id: Uuid,
    pub(crate) destination_folder: PathBuf,
    #[serde(with = "relative_path")]
    pub(crate) revision_image_path: PathBuf,
}

#[derive(Default)]
pub(crate) struct ExportReceiptScan {
    pub(crate) receipts: Vec<ExportRecord>,
    pub(crate) intents: Vec<PendingExportRecord>,
    pub(crate) unreadable: Vec<PathBuf>,
}

impl ExportReceiptScan {
    pub(crate) fn sort_receipts(&mut self) {
        self.receipts.sort_unstable_by_key(|record| {
            (std::cmp::Reverse(record.sequence), record.receipt.export_id)
        });
    }

    pub(crate) fn next_sequence(&self) -> u64 {
        self.receipts
            .iter()
            .chain(self.intents.iter().map(|intent| &intent.record))
            .map(|record| record.sequence)
            .max()
            .unwrap_or(0)
            .saturating_add(1)
    }
}

pub(crate) struct ExportReceipts {
    directory: PathBuf,
    project_id: Uuid,
}

impl ExportReceipts {
    pub(crate) fn new(folder: &Path, project_id: Uuid) -> Self {
        Self {
            directory: folder.join("png-exports"),
            project_id,
        }
    }

    fn directory_exists(&self) -> io::Result<bool> {
        match fs::symlink_metadata(&self.directory) {
            Ok(metadata) if metadata.is_dir() => Ok(true),
            Ok(_) => Err(io::ErrorKind::InvalidData.into()),
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(false),
            Err(error) => Err(error),
        }
    }

    fn read(&self, path: &Path) -> io::Result<ExportRecord> {
        if !fs::symlink_metadata(path)?.is_file() {
            return Err(io::ErrorKind::InvalidData.into());
        }
        let record: ExportRecord = serde_json::from_slice(&read_bounded(path, MAX_JSON_BYTES)?)?;
        let file_id = Self::file_id(path);
        if record.schema_version != 1
            || record.project_id != self.project_id
            || record.sequence == 0
            || record.receipt.export_id.is_nil()
            || file_id.is_some_and(|id| id != record.receipt.export_id)
            || !record.receipt.path.is_absolute()
        {
            return Err(io::ErrorKind::InvalidData.into());
        }
        Ok(record)
    }

    pub(crate) fn scan(&self) -> io::Result<ExportReceiptScan> {
        let mut scan = ExportReceiptScan::default();
        if !self.directory_exists()? {
            return Ok(scan);
        }
        let entries = match fs::read_dir(&self.directory) {
            Ok(entries) => entries,
            Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(scan),
            Err(error) => return Err(error),
        };
        for entry in entries {
            let path = entry?.path();
            let pending = Self::is_intent(&path);
            let receipt =
                path.extension().is_some_and(|ext| ext == "json") && Self::file_id(&path).is_some();
            if !pending && !receipt {
                continue;
            }
            match self.read(&path) {
                Ok(record) if pending => scan
                    .intents
                    .push(PendingExportRecord { record, file: path }),
                Ok(record) => scan.receipts.push(record),
                Err(error) if error.kind() == io::ErrorKind::NotFound => {}
                Err(_) => scan.unreadable.push(path),
            }
        }
        scan.intents.sort_unstable_by(|a, b| a.file.cmp(&b.file));
        Ok(scan)
    }

    pub(crate) fn is_intent(path: &Path) -> bool {
        path.file_name().is_some_and(|name| name == "pending.json")
            || (path.extension().is_some_and(|ext| ext == "deferred")
                && Self::file_id(path).is_some())
    }

    pub(crate) fn file_id(path: &Path) -> Option<Uuid> {
        Uuid::parse_str(path.file_stem()?.to_str()?).ok()
    }

    pub(crate) fn intent_path(&self, export_id: Uuid) -> PathBuf {
        self.directory.join(format!("{export_id}.deferred"))
    }

    pub(crate) fn stage_trace(
        &self,
        export_id: Uuid,
        destination: &Path,
        image: &Path,
    ) -> io::Result<PathBuf> {
        self.ensure_durable_directory()?;
        let bytes = serde_json::to_vec(&ExportStaging {
            schema_version: 1,
            project_id: self.project_id,
            export_id,
            destination_folder: destination.to_path_buf(),
            revision_image_path: image.to_path_buf(),
        })?;
        if bytes.len() as u64 > MAX_JSON_BYTES {
            return Err(io::ErrorKind::InvalidData.into());
        }
        let path = self.directory.join(format!("{export_id}.staging"));
        let mut file = File::create_new(&path)?;
        let result = file
            .write_all(&bytes)
            .and_then(|()| file.sync_all())
            .and_then(|()| sync_directory(&self.directory));
        drop(file);
        if result.is_err() {
            let _ = Self::discard_trace(&path);
        }
        result.map(|()| path)
    }

    pub(crate) fn recover_staging(
        &self,
        active: Option<Uuid>,
        mut clean: impl FnMut(Uuid, &ExportStaging) -> io::Result<bool>,
    ) -> io::Result<()> {
        if !self.directory_exists()? {
            return Ok(());
        }
        for entry in fs::read_dir(&self.directory)? {
            let result = entry.and_then(|entry| {
                let Some(id) = entry
                    .file_name()
                    .to_str()
                    .and_then(|name| leftovers::named_id(name, "", ".staging"))
                else {
                    return Ok(());
                };
                if active == Some(id) || !entry.file_type()?.is_file() {
                    return Ok(());
                }
                let path = entry.path();
                let bytes = read_bounded(&path, MAX_JSON_BYTES)?;
                let remove = match serde_json::from_slice::<ExportStaging>(&bytes) {
                    Ok(trace)
                        if trace.schema_version == 1
                            && trace.project_id == self.project_id
                            && trace.export_id == id
                            && trace.destination_folder.is_absolute() =>
                    {
                        clean(id, &trace)?
                    }
                    Err(error) if error.is_eof() => torn_trace(&bytes, self.project_id, id),
                    _ => false,
                };
                if remove {
                    Self::discard_trace(&path)?;
                }
                Ok(())
            });
            if let Err(error) = result
                && error.kind() != io::ErrorKind::NotFound
            {
                tracing::warn!(kind = ?error.kind(), "PNG export staging recovery failed");
            }
        }
        Ok(())
    }

    pub(crate) fn discard_trace(path: &Path) -> io::Result<()> {
        fs::remove_file(path)?;
        sync_directory(path.parent().ok_or(io::ErrorKind::InvalidData)?)
    }

    fn ensure_durable_directory(&self) -> io::Result<()> {
        if !self.directory_exists()? {
            fs::create_dir(&self.directory)?;
        }
        // Persist the directory entry before taking an external side effect.
        sync_directory(self.directory.parent().ok_or(io::ErrorKind::InvalidData)?)
    }

    pub(crate) fn stage(
        &self,
        receipt: &WrittenPng,
        sequence: u64,
        identity: Option<PublicationIdentity>,
    ) -> io::Result<()> {
        self.ensure_durable_directory()?;
        let bytes = serde_json::to_vec(&ExportRecord {
            schema_version: 1,
            project_id: self.project_id,
            sequence,
            receipt: receipt.clone(),
            identity,
        })?;
        let stage = self.directory.join(format!(".{}.tmp", receipt.export_id));
        let mut file = File::create_new(&stage)?;
        let result = file
            .write_all(&bytes)
            .and_then(|_| file.sync_all())
            .and_then(|_| fs::rename(&stage, self.intent_path(receipt.export_id)));
        drop(file);
        let _ = fs::remove_file(stage);
        result?;
        sync_directory(&self.directory)
    }

    pub(crate) fn commit(&self, intent: &Path, export_id: Uuid) -> io::Result<()> {
        let receipt = self.directory.join(format!("{export_id}.json"));
        match fs::symlink_metadata(&receipt) {
            Err(error) if error.kind() == io::ErrorKind::NotFound => {}
            Err(error) => return Err(error),
            Ok(_) => return Err(io::ErrorKind::AlreadyExists.into()),
        }
        fs::rename(intent, receipt)?;
        sync_directory(&self.directory)
    }

    pub(crate) fn discard(&self, intent: &Path) -> io::Result<()> {
        fs::remove_file(intent)?;
        sync_directory(&self.directory)
    }
}

fn torn_trace(bytes: &[u8], project_id: Uuid, export_id: Uuid) -> bool {
    let head = format!(
        "{{\"schemaVersion\":1,\"projectId\":\"{project_id}\",\"exportId\":\"{export_id}\",\"destinationFolder\":"
    );
    if head.as_bytes().starts_with(bytes) {
        return true;
    }
    let Some(tail) = bytes.strip_prefix(head.as_bytes()) else {
        return false;
    };
    let Some((folder, tail)) = trace_string(tail) else {
        return false;
    };
    let Some(folder) = folder else {
        return true;
    };
    if !Path::new(&folder).is_absolute() {
        return false;
    }
    let image_field = b",\"revisionImagePath\":";
    if image_field.starts_with(tail) {
        return true;
    }
    let Some(tail) = tail.strip_prefix(image_field) else {
        return false;
    };
    trace_string(tail).is_some_and(|(image, tail)| match image {
        None => true,
        Some(image) => tail.is_empty() && relative_path::is_valid(Path::new(&image)),
    })
}

fn trace_string(bytes: &[u8]) -> Option<(Option<String>, &[u8])> {
    if !bytes.starts_with(b"\"") {
        return None;
    }
    let mut parser = serde_json::Deserializer::from_slice(bytes).into_iter::<String>();
    match parser.next()? {
        Ok(value) => {
            let (encoded, tail) = bytes.split_at(parser.byte_offset());
            (serde_json::to_vec(&value).ok()?.as_slice() == encoded).then_some((Some(value), tail))
        }
        Err(error) if error.is_eof() => Some((None, &[])),
        Err(_) => None,
    }
}

#[cfg(unix)]
pub(crate) fn sync_directory(path: &Path) -> io::Result<()> {
    File::open(path)?.sync_all()
}

#[cfg(not(unix))]
pub(crate) fn sync_directory(_: &Path) -> io::Result<()> {
    Ok(())
}
