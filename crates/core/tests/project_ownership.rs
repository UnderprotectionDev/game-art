// The integration test binary doubles as an independently launched execution
// owner. Control files live outside the project and never participate in its lock.
#![cfg(any(unix, windows))]

use gameartcraft_core::projects::{Project, ProjectError, Projects};
use std::{
    fs,
    io::{self, BufRead, Write},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    thread,
    time::{Duration, Instant},
};

const FOLDER: &str = "GAC_OWNERSHIP_TEST_FOLDER";
const RESULTS: &str = "GAC_OWNERSHIP_TEST_RESULTS";

#[test]
fn execution_owner_process() {
    let Some(folder) = std::env::var_os(FOLDER) else {
        return;
    };
    let results = PathBuf::from(std::env::var_os(RESULTS).unwrap());
    let mut projects = Projects::default();
    for (index, command) in io::stdin().lock().lines().enumerate() {
        match command.unwrap().as_str() {
            command @ ("create" | "open") => {
                let result = if command == "create" {
                    projects.create(Path::new(&folder), "Ormancı Platformer")
                } else {
                    projects.open(Path::new(&folder))
                };
                assert_eq!(projects.current().is_some(), result.is_ok());
                let outcome = result;
                // Publish a complete message atomically to the parent.
                let temporary = results.join("pending");
                fs::write(&temporary, serde_json::to_vec(&outcome).unwrap()).unwrap();
                fs::rename(temporary, results.join(index.to_string())).unwrap();
            }
            "release" => {
                projects.close();
                break;
            }
            _ => panic!("Unexpected test command"),
        }
    }
}

struct Owner {
    process: Child,
    results: PathBuf,
    index: usize,
}

impl Owner {
    fn start(folder: &Path, results: PathBuf) -> Self {
        fs::create_dir(&results).unwrap();
        let process = Command::new(std::env::current_exe().unwrap())
            .args(["--exact", "execution_owner_process"])
            .env(FOLDER, folder)
            .env(RESULTS, &results)
            .stdin(Stdio::piped())
            .spawn()
            .unwrap();
        Self {
            process,
            results,
            index: 0,
        }
    }

    fn command(&mut self, command: &str) {
        writeln!(self.process.stdin.as_mut().unwrap(), "{command}").unwrap();
    }

    fn result(&mut self) -> Result<Project, ProjectError> {
        let deadline = Instant::now() + Duration::from_secs(10);
        let result = self.results.join(self.index.to_string());
        loop {
            match fs::read(&result) {
                Ok(bytes) => {
                    self.index += 1;
                    return serde_json::from_slice(&bytes).unwrap();
                }
                Err(error) if error.kind() == io::ErrorKind::NotFound => {
                    assert!(Instant::now() < deadline, "Owner response timed out");
                    assert!(self.process.try_wait().unwrap().is_none(), "Owner exited");
                    thread::sleep(Duration::from_millis(10));
                }
                Err(error) => panic!("Owner response unavailable: {error}"),
            }
        }
    }

    fn release(&mut self) {
        self.command("release");
        let deadline = Instant::now() + Duration::from_secs(10);
        loop {
            if let Some(status) = self.process.try_wait().unwrap() {
                assert!(status.success());
                return;
            }
            assert!(Instant::now() < deadline, "Owner release timed out");
            thread::sleep(Duration::from_millis(10));
        }
    }

    fn crash(&mut self) {
        self.process.kill().unwrap();
        assert!(!self.process.wait().unwrap().success());
    }
}

impl Drop for Owner {
    fn drop(&mut self) {
        // Kill only our own still-running fixture, even when an assertion fails.
        if self.process.try_wait().is_ok_and(|status| status.is_none()) {
            let _ = self.process.kill();
            let _ = self.process.wait();
        }
    }
}

fn creation_race(crash: bool) {
    let root = tempfile::tempdir().unwrap();
    let art = root.path().join("art");
    fs::create_dir(&art).unwrap();
    fs::write(art.join("existing.png"), b"existing image bytes").unwrap();
    fs::write(art.join("record.json"), b"{\"existing\":true}").unwrap();
    let fixture = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("tests/fixtures/populated-project/assets/knight");
    fs::create_dir_all(art.join("assets/knight")).unwrap();
    for entry in fs::read_dir(&fixture).unwrap() {
        let entry = entry.unwrap();
        fs::copy(
            entry.path(),
            art.join("assets/knight").join(entry.file_name()),
        )
        .unwrap();
    }
    let mut first = Owner::start(&art, root.path().join("first"));
    // A different spelling of the same folder must not create another owner.
    #[cfg(unix)]
    let alias = {
        let alias = root.path().join("alias");
        std::os::unix::fs::symlink(&art, &alias).unwrap();
        alias
    };
    #[cfg(windows)]
    let alias = root.path().join("art/../art");
    let mut second = Owner::start(&alias, root.path().join("second"));
    first.command("create");
    second.command("create");
    let (winner, loser, created) = match (first.result(), second.result()) {
        (Ok(project), Err(ProjectError::OwnershipBlocked)) => (&mut first, &mut second, project),
        (Err(ProjectError::OwnershipBlocked), Ok(project)) => (&mut second, &mut first, project),
        outcomes => panic!("Expected precisely one writer: {outcomes:?}"),
    };
    let manifest_path = art.join("gameartcraft.json");
    let manifest = fs::read(&manifest_path).unwrap();
    let value: serde_json::Value = serde_json::from_slice(&manifest).unwrap();
    assert_eq!(value["name"], "Ormancı Platformer");
    loser.command("create");
    assert_eq!(loser.result(), Err(ProjectError::OwnershipBlocked));
    if crash {
        winner.crash();
    } else {
        winner.release();
    }
    // Create checks ownership before checking for an existing manifest. An
    // existing project rejection therefore confirms the contender got through
    // the lock after release without replacing the original project.
    loser.command("create");
    assert_eq!(loser.result(), Err(ProjectError::ProjectExists));
    // Successfully recover the populated project and retain ownership,
    // rather than merely observing a transient acquisition on Create.
    loser.command("open");
    let reopened = loser.result().unwrap();
    assert_eq!(reopened, created);
    assert_eq!(reopened.generation_records.len(), 2);
    let mut third = Owner::start(&art, root.path().join("third"));
    third.command("open");
    assert_eq!(third.result(), Err(ProjectError::OwnershipBlocked));
    loser.release();
    third.command("open");
    assert_eq!(third.result().unwrap(), reopened);
    third.release();
    for entry in fs::read_dir(&fixture).unwrap() {
        let entry = entry.unwrap();
        assert_eq!(
            fs::read(art.join("assets/knight").join(entry.file_name())).unwrap(),
            fs::read(entry.path()).unwrap()
        );
    }
    assert_eq!(fs::read_dir(art.join("assets/knight")).unwrap().count(), 4);
    assert_eq!(fs::read(manifest_path).unwrap(), manifest);
    assert_eq!(
        fs::read(art.join("existing.png")).unwrap(),
        b"existing image bytes"
    );
    assert_eq!(
        fs::read(art.join("record.json")).unwrap(),
        b"{\"existing\":true}"
    );
    assert_eq!(
        fs::read_dir(&art).unwrap().count(),
        4 + usize::from(cfg!(windows))
    );
}

#[test]
fn simultaneous_creation_has_one_writer_and_graceful_release() {
    creation_race(false);
}

#[test]
fn simultaneous_creation_has_one_writer_and_forced_crash_releases_ownership() {
    creation_race(true);
}
