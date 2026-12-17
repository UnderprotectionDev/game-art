use serde::Serialize;
use std::{fs::Metadata, time::SystemTime};

#[derive(PartialEq, Eq, Serialize)]
pub(super) struct FileVersion {
    length: u64,
    modified: SystemTime,
    regular_file: bool,
    #[cfg(unix)]
    identity: (u64, u64, i64, i64),
    #[cfg(not(unix))]
    created: Option<SystemTime>,
}

impl FileVersion {
    pub(super) fn of(metadata: &Metadata) -> Option<Self> {
        #[cfg(unix)]
        use std::os::unix::fs::MetadataExt;

        Some(Self {
            length: metadata.len(),
            modified: metadata.modified().ok()?,
            regular_file: metadata.is_file(),
            #[cfg(unix)]
            identity: (
                metadata.dev(),
                metadata.ino(),
                metadata.ctime(),
                metadata.ctime_nsec(),
            ),
            #[cfg(not(unix))]
            created: metadata.created().ok(),
        })
    }
}
