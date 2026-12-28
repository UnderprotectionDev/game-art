//! Slow file work must not hold the native Projects mutex.
use super::*;
use std::{
    fmt::Debug,
    fs,
    path::Path,
    sync::mpsc,
    thread,
    time::{Duration, Instant},
};

// These are timing fixtures, not capacity requirements. Each operation must
// still be running when the last query in a round returns.
// Creating and removing thousands of separate files dominates this test on NTFS.
const RECORD_COPIES: usize = if cfg!(windows) { 512 } else { 4000 };
const PALETTE_COPIES: usize = if cfg!(windows) { 768 } else { 6000 };

fn ok<T, E: Debug>(output: Result<std::result::Result<T, E>>) -> T {
    output.unwrap().unwrap()
}

macro_rules! input {
    ($value:expr) => {
        serde_json::from_value($value).unwrap()
    };
}

/// Large enough that decoding takes far longer than answering a query.
fn write_png(path: &Path, size: u32) {
    image::RgbaImage::from_fn(size, size, |x, y| {
        image::Rgba([x as u8, y as u8, (x ^ y) as u8, 255])
    })
    .save(path)
    .unwrap();
}

fn import(project_id: &str, path: &Path) -> Candidate {
    let selection = serde_json::json!({ "projectId": project_id });
    let hash = ok(InspectImportPng {
        input: input!(selection.clone()),
        path: path.to_owned(),
    }
    .compute())
    .metadata
    .sha256;
    ok(ImportPng {
        input: input!(selection),
        path: path.to_owned(),
        expected_hash: hash,
        action_id: ActionId::new(),
    }
    .compute())
}

fn copy_records(folder: &Path, candidate: &Candidate) {
    let record = fs::read_to_string(folder.join(&candidate.record_path)).unwrap();
    let id = candidate.result_id.to_string();
    for index in 0..RECORD_COPIES {
        let copy = format!("{index:08x}-0000-4000-8000-000000000000");
        let directory = folder.join("assets").join(&copy);
        fs::create_dir(&directory).unwrap();
        fs::write(
            directory.join("source.generation.json"),
            record.replace(&id, &copy),
        )
        .unwrap();
    }
}

fn copy_palettes(folder: &Path, palette: &Palette) {
    let id = palette.id.to_string();
    let palettes = folder.join("palettes");
    let record = fs::read_to_string(palettes.join(format!("{id}.json"))).unwrap();
    for index in 0..PALETTE_COPIES {
        let copy = format!("{index:08x}-0000-4000-8000-000000000000");
        fs::write(
            palettes.join(format!("{copy}.json")),
            record.replace(&id, &copy),
        )
        .unwrap();
    }
}

/// Runs `operation` on its own thread and asks for the Project, the job list, a
/// cancellation and the quit impact until it ends. Returns the rounds answered
/// before the end.
fn answers_during<T: Send + 'static>(
    project_id: &str,
    operation: impl FnOnce() -> T + Send + 'static,
) -> (usize, T) {
    let (started, running) = mpsc::channel();
    let worker = thread::spawn(move || {
        started.send(()).unwrap();
        operation()
    });
    running.recv().unwrap();
    thread::sleep(Duration::from_millis(10));
    let mut rounds = 0;
    while !worker.is_finished() {
        assert!(CurrentProjectIdentity.compute().unwrap().is_some());
        ok(ListGenerationJobs {
            project_id: project_id.to_owned(),
        }
        .compute());
        assert_eq!(
            CancelGenerationJob {
                project_id: project_id.to_owned(),
                job_id: project_id.to_owned(),
            }
            .compute()
            .unwrap(),
            Err(JobError::InvalidRequest)
        );
        InspectQuitImpact.compute().unwrap();
        if !worker.is_finished() {
            rounds += 1;
        }
    }
    (rounds, worker.join().unwrap())
}

#[test]
fn project_queries_jobs_and_close_answer_during_slow_file_work() {
    use_test_journal();
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let project = ok(CreateProject {
        folder: folder.clone(),
        input: CreateProjectInput {
            name: "Slow files".into(),
        },
    }
    .compute());
    let project_id = project.id.to_string();
    let scope = serde_json::json!({ "projectId": project_id });

    let large = root.path().join("large.png");
    write_png(&large, 1536);
    let source = import(&project_id, &large);
    let approval = ok(ApproveCandidate(input!(serde_json::json!({
        "projectId": project_id,
        "resultId": source.result_id,
        "expectedSha256": source.sha256, "prepared": null, "name": "Tree",
    })))
    .compute());
    let small = root.path().join("small.png");
    write_png(&small, 8);
    copy_records(&folder, &import(&project_id, &small));
    let palette = ok(SavePalette(
        input!(serde_json::json!({
            "projectId": project_id, "name": "Warm", "colors": ["#ff0000"],
        })),
        ActionId::new(),
    )
    .compute());
    copy_palettes(&folder, &palette);

    let mut blocked = Vec::new();
    let mut check = |name: &'static str, rounds: usize| {
        if rounds == 0 {
            blocked.push(name);
        }
    };

    let value = scope.clone();
    let (rounds, imports) =
        answers_during(
            &project_id,
            move || ok(ListImports(input!(value)).compute()),
        );
    assert_eq!(imports.len(), RECORD_COPIES + 2);
    check("list imports", rounds);

    let value = scope.clone();
    let (rounds, palettes) = answers_during(&project_id, move || {
        ok(ListPalettes(input!(value)).compute())
    });
    assert_eq!(palettes.palettes.len(), PALETTE_COPIES + 1);
    check("list palettes", rounds);

    let value = scope.clone();
    let (rounds, _) = answers_during(&project_id, move || {
        ok(ListPaletteLockResults(input!(value)).compute())
    });
    check("list palette lock results", rounds);

    let value = serde_json::json!({
        "projectId": project_id, "name": "Style", "rules": "", "artType": "pixelArt",
        "paletteId": null, "paletteLock": false,
        "referenceRevisionId": approval.revision_id,
    });
    let (rounds, profile) = answers_during(&project_id, move || {
        ok(SaveStyleProfile(input!(value)).compute())
    });
    assert_eq!(
        ok(GetStyleProfile(input!(scope.clone())).compute()),
        Some(profile)
    );
    check("save style profile", rounds);

    let value = serde_json::json!({
        "projectId": project_id,
        "requestId": project_id,
        "prompt": "A tree",
        "candidateCount": 1,
        "referenceRevisionId": approval.revision_id,
        "settings": gameartcraft_core::generation::GenerationSettings::default(),
    });
    let (rounds, started) = answers_during(&project_id, move || {
        StartGenerationJob {
            input: input!(value),
        }
        .compute()
        .unwrap()
    });
    assert!(started.is_err(), "no provider is connected");
    check("start job", rounds);

    let assets = fs::read_dir(folder.join("assets")).unwrap().count();
    let (rounds, inspected) = answers_during(&project_id, {
        let (project_id, large) = (project_id.clone(), large.clone());
        move || {
            let selection = serde_json::json!({ "projectId": project_id });
            ok(InspectImportPng {
                input: input!(selection),
                path: large,
            }
            .compute())
            .metadata
        }
    });
    check("inspect import", rounds);

    let import = thread::spawn(move || {
        ImportPng {
            input: input!(scope),
            path: large,
            expected_hash: inspected.sha256,
            action_id: ActionId::new(),
        }
        .compute()
        .unwrap()
    });
    thread::sleep(Duration::from_millis(10));
    let closing = Instant::now();
    ok(CloseProject.compute());
    let closed_after = closing.elapsed();
    if import.is_finished() {
        check("close during import", 0);
    }
    assert_eq!(import.join().unwrap(), Err(ImportError::ProjectRequired));
    assert_eq!(
        fs::read_dir(folder.join("assets")).unwrap().count(),
        assets,
        "an import published after Close"
    );
    assert_eq!(blocked, Vec::<&str>::new(), "Close took {closed_after:?}");
}
