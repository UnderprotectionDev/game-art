use super::project_files::read_bounded;
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
};

// Keep the same slots across algorithm upgrades so old entries count toward the bound.
const SLOT_COUNT: u16 = 1024;
const MAX_ENTRY_BYTES: u64 = 512 * 1024;
const ALGORITHM_VERSION: u32 = 1;

pub(crate) struct ThumbnailCache {
    directory: PathBuf,
}

impl ThumbnailCache {
    pub(crate) fn new(app_data: &Path) -> Self {
        Self {
            directory: app_data.join("catalog").join("thumbnails"),
        }
    }

    pub(crate) fn read(&self, sha256: &str, size: u32) -> Option<Vec<u8>> {
        let (path, key) = self.entry(sha256, size)?;
        let bytes = read_bounded(&path, MAX_ENTRY_BYTES).ok()?;
        let entry = bytes.strip_prefix(key.as_bytes())?;
        let (checksum, png) = entry.split_at_checked(32)?;
        (Sha256::digest(png).as_slice() == checksum).then(|| png.to_vec())
    }

    pub(crate) fn write(&self, sha256: &str, size: u32, png: &[u8]) {
        let Some((path, key)) = self.entry(sha256, size) else {
            return;
        };
        let checksum = Sha256::digest(png);
        if (key.len() + checksum.len() + png.len()) as u64 > MAX_ENTRY_BYTES {
            return;
        }
        let _ = self.publish(&path, |file| {
            file.write_all(key.as_bytes())?;
            file.write_all(&checksum)?;
            file.write_all(png)
        });
    }

    fn entry(&self, sha256: &str, size: u32) -> Option<(PathBuf, String)> {
        let prefix = u16::from_str_radix(sha256.get(..4)?, 16).ok()?;
        let slot = prefix % SLOT_COUNT;
        let key = format!("{ALGORITHM_VERSION}:{size}:{sha256}\n");
        Some((self.directory.join(format!("{slot:04}.bin")), key))
    }

    fn publish(
        &self,
        path: &Path,
        write: impl FnOnce(&mut fs::File) -> io::Result<()>,
    ) -> io::Result<()> {
        fs::create_dir_all(&self.directory)?;
        let lock = fs::OpenOptions::new()
            .write(true)
            .create(true)
            .truncate(false)
            .open(self.directory.join("write.lock"))?;
        lock.lock()?;
        // Serialize the short publication across app instances. A crash can
        // leave one staging file, reused by the next writer.
        let staging = self.directory.join("pending");
        match fs::remove_file(&staging) {
            Ok(()) => (),
            Err(error) if error.kind() == io::ErrorKind::NotFound => (),
            Err(error) => return Err(error),
        }
        let mut file = fs::File::create_new(&staging)?;
        write(&mut file)?;
        drop(file);
        fs::rename(staging, path)
    }
}
