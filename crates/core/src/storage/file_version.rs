use sha2::{Digest, Sha256};
use std::{
    fs::Metadata,
    time::{SystemTime, UNIX_EPOCH},
};

#[derive(PartialEq, Eq)]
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
    pub(super) fn update_digest(&self, digest: &mut Sha256) {
        digest.update(self.length.to_le_bytes());
        digest.update([u8::from(self.regular_file)]);
        hash_time(digest, self.modified);
        #[cfg(unix)]
        {
            let (device, inode, changed, nanos) = self.identity;
            digest.update(device.to_le_bytes());
            digest.update(inode.to_le_bytes());
            digest.update(changed.to_le_bytes());
            digest.update(nanos.to_le_bytes());
        }
        #[cfg(not(unix))]
        {
            digest.update([u8::from(self.created.is_some())]);
            if let Some(created) = self.created {
                hash_time(digest, created);
            }
        }
    }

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

fn hash_time(digest: &mut Sha256, time: SystemTime) {
    let (before_epoch, duration) = match time.duration_since(UNIX_EPOCH) {
        Ok(duration) => (false, duration),
        Err(error) => (true, error.duration()),
    };
    digest.update([u8::from(before_epoch)]);
    digest.update(duration.as_secs().to_le_bytes());
    digest.update(duration.subsec_nanos().to_le_bytes());
}
