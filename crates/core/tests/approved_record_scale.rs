#![cfg(any(unix, windows))]
//! Measures how reads that validate every approved Revision grow with the
//! Project. Run it by hand in release:
//! `cargo test --release -p gameartcraft-core --test approved_record_scale -- --ignored --nocapture`

use gameartcraft_core::{
    assets::{self, Approval, ApprovalInput, ProjectAssetsInput},
    editing::{self, ApplyPixelGridInput, GridFit, PixelGrid},
    exports::{self, WritePngInput},
    generation::{RevisionReference, TargetSize},
    projects::Projects,
};
use std::{
    collections::HashMap,
    fs,
    path::Path,
    time::{Duration, Instant},
};
use uuid::Uuid;

const SOFT_PNG: &[u8] = include_bytes!("fixtures/pixel-grid-soft.png");
const REVISIONS: usize = 3;
const RUNS: usize = 9;

fn approve(
    projects: &Projects,
    project_id: Uuid,
    candidate: &assets::Candidate,
    parent: Option<&Approval>,
) -> Approval {
    assets::approve(
        projects,
        ApprovalInput {
            project_id,
            result_id: candidate.result_id,
            expected_sha256: candidate.sha256.clone(),
            prepared: None,
            correction_parent: parent.map(|parent| RevisionReference {
                asset_id: parent.asset_id,
                revision_id: parent.revision_id,
                source_id: parent.revision.source_id,
                sha256: parent.revision.sha256.clone(),
            }),
            name: parent.is_none().then(|| "Knight".into()),
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap()
}

fn grid(projects: &Projects, project_id: Uuid, result_id: Uuid) -> assets::Candidate {
    editing::apply_pixel_grid(
        projects,
        ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
            colors: None,
            trim: false,
            project_id,
            result_id,
            target_size: TargetSize {
                width: 64,
                height: 64,
            },
            manual_grid: Some(PixelGrid {
                pitch_x: 4.0,
                pitch_y: 4.0,
                phase_x: 0.0,
                phase_y: 0.0,
            }),
            fit: GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
        },
    )
    .unwrap()
    .candidate
}

/// One Asset whose Revisions correct each other, built through the public API.
fn template(root: &Path) {
    let folder = root.join("template");
    fs::create_dir(&folder).unwrap();
    let external = root.join("source.png");
    fs::write(&external, SOFT_PNG).unwrap();
    let mut projects = Projects::default();
    let id = projects.create(&folder, "Scale").unwrap().id;
    let source =
        assets::import_png(&projects, ProjectAssetsInput { project_id: id }, &external).unwrap();
    let mut input = source.result_id;
    let mut parent = None;
    for _ in 0..REVISIONS {
        let candidate = grid(&projects, id, input);
        let approval = approve(&projects, id, &candidate, parent.as_ref());
        input = approval.revision.result_id;
        parent = Some(approval);
    }
}

/// Give every identity in `text` a new one, the same one each time it repeats.
fn renamed(text: &str, ids: &mut HashMap<Uuid, Uuid>) -> String {
    let mut output = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(next) = rest.chars().next() {
        if let Some(id) = rest.get(..36).and_then(|id| Uuid::parse_str(id).ok()) {
            let id = ids.entry(id).or_insert_with(Uuid::new_v4);
            output.push_str(&id.to_string());
            rest = &rest[36..];
        } else {
            output.push(next);
            rest = &rest[next.len_utf8()..];
        }
    }
    output
}

fn copy_asset(from: &Path, to: &Path, ids: &mut HashMap<Uuid, Uuid>) {
    fs::create_dir_all(to).unwrap();
    for entry in fs::read_dir(from).unwrap() {
        let path = entry.unwrap().path();
        let target = to.join(renamed(path.file_name().unwrap().to_str().unwrap(), ids));
        if path.is_dir() {
            copy_asset(&path, &target, ids);
        } else if path
            .extension()
            .is_some_and(|extension| extension == "json")
        {
            let json = fs::read_to_string(&path).unwrap();
            fs::write(target, renamed(&json, ids)).unwrap();
        } else {
            fs::copy(&path, target).unwrap();
        }
    }
}

/// Other processes only ever add time, so the fastest run is the closest to
/// the work itself.
fn fastest(mut operation: impl FnMut()) -> Duration {
    let mut times: Vec<_> = (0..RUNS)
        .map(|_| {
            let started = Instant::now();
            operation();
            started.elapsed()
        })
        .collect();
    times.sort_unstable();
    println!("    {times:?}");
    times[0]
}

/// Fastest time of each read in a Project with this many Assets.
fn measure(root: &Path, count: usize) -> [(&'static str, Duration); 3] {
    let folder = root.join(format!("{count}-assets"));
    fs::create_dir(&folder).unwrap();
    let manifest = "gameartcraft.json";
    fs::copy(root.join("template").join(manifest), folder.join(manifest)).unwrap();
    for _ in 0..count {
        copy_asset(
            &root.join("template/assets"),
            &folder.join("assets"),
            &mut HashMap::new(),
        );
    }
    let mut projects = Projects::default();
    let project = projects.open(&folder).unwrap();
    assert!(project.damaged_records.is_empty());
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let candidates: Vec<_> = (0..RUNS)
        .map(|_| {
            let source = assets::import_png(&projects, scope, &root.join("source.png")).unwrap();
            grid(&projects, project.id, source.result_id)
        })
        .collect();

    println!("  {count} Assets with {REVISIONS} Revisions each");
    let current = fastest(|| {
        let project = projects.current_snapshot().unwrap().unwrap();
        let approved = project
            .generation_records
            .iter()
            .filter(|entry| entry.approved_revision.is_some());
        assert_eq!(approved.count(), count * REVISIONS);
    });
    let mut next = candidates.iter();
    let mut newest = None;
    let approval = fastest(|| {
        newest = Some(approve(&projects, project.id, next.next().unwrap(), None));
    });
    let input = WritePngInput {
        project_id: project.id,
        revision_id: newest.unwrap().revision_id,
    };
    let export = fastest(|| {
        exports::prepare_png_export(&projects, input)
            .unwrap()
            .preparation()
            .unwrap();
    });
    [
        ("current project", current),
        ("approval", approval),
        ("export preparation", export),
    ]
}

#[test]
#[ignore = "timing measurement; run alone in release"]
fn doubling_the_project_does_not_quadruple_approved_reads() {
    // Spotlight would index the new files while they are being measured.
    let root = tempfile::Builder::new()
        .suffix(".noindex")
        .tempdir()
        .unwrap();
    template(root.path());
    let base = std::env::var("GAC_SCALE_ASSETS").map_or(100, |count| count.parse().unwrap());
    let small = measure(root.path(), base);
    let large = measure(root.path(), base * 2);
    let mut growth = Vec::new();
    for ((name, small), (_, large)) in small.into_iter().zip(large) {
        let ratio = large.as_secs_f64() / small.as_secs_f64();
        println!("{name}: {small:?} -> {large:?} ({ratio:.2}x)");
        growth.push((name, ratio));
    }
    // Linear work doubles; quadratic work quadruples.
    assert!(growth.iter().all(|(_, ratio)| *ratio < 3.0), "{growth:?}");
}
