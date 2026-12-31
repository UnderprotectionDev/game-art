use gameartcraft_core::{
    assets::{ApprovalInput, Candidate, ProjectAssetsInput, approve, import_png},
    generation::{ArtType, GenerationSettings, Grid, providers::codex::Connection},
    jobs::{Jobs, SlotStatus, StartJob, UsageLimitStatus},
    projects::Projects,
    references::{JobReferences, PickedReference, ReferencePurpose},
};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    fs,
    path::{Path, PathBuf},
    thread,
    time::{Duration, Instant},
};
use uuid::Uuid;

/// Sends a character with a pose, then a style alone, through the product's
/// own import, approval, Job and provider path.
///
/// `GAC_REFERENCE_KNIGHT`, `GAC_REFERENCE_POSE` and `GAC_REFERENCE_STYLE` name
/// three different PNGs. `GAC_REFERENCE_OUTPUT` receives `summary.json` and one
/// PNG per job.
#[test]
#[ignore = "manual quota-consuming Reference capture"]
fn capture_reference_roles() {
    assert_eq!(
        std::env::var("GAC_TEST_REAL_GENERATION").as_deref(),
        Ok("1")
    );
    let path = |name: &str| PathBuf::from(std::env::var_os(name).expect(name));
    let executable = path("GAC_TEST_CODEX");
    let output = path("GAC_REFERENCE_OUTPUT");
    fs::create_dir_all(&output).unwrap();
    let summary_path = output.join("summary.json");
    assert!(!summary_path.exists(), "These jobs were already sent");
    let connection = Connection::default();
    let diagnosis = connection.diagnose(Some(&executable)).unwrap();
    connection
        .provider()
        .expect("No eligible App-server session");
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project_id = projects.create(&folder, "Reference roles").unwrap().id;
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let import =
        |name: &str| import_png(&projects, ProjectAssetsInput { project_id }, &path(name)).unwrap();
    let imported = import("GAC_REFERENCE_KNIGHT");
    let knight = approve(
        &projects,
        ApprovalInput {
            project_id,
            result_id: imported.result_id,
            expected_sha256: imported.sha256,
            prepared: None,
            correction_parent: None,
            name: Some("Knight".into()),
            tags: Vec::new(),
            operation_id: None,
        },
    )
    .unwrap();
    // The version a record must name: a Revision once approved, else a result.
    let character = (knight.revision, knight.revision_id);
    let unapproved = |picture: Candidate| {
        let version = picture.result_id;
        (picture, version)
    };
    let pose = unapproved(import("GAC_REFERENCE_POSE"));
    let style = unapproved(import("GAC_REFERENCE_STYLE"));
    let cases = [
        (
            "knight-thrust",
            "The knight thrusts his sword forward. Show the whole body.",
            vec![
                (ReferencePurpose::Character, &character),
                (ReferencePurpose::Pose, &pose),
            ],
        ),
        (
            "goblin",
            "A small goblin scout with a wooden club, standing. Show the whole body.",
            vec![(ReferencePurpose::Style, &style)],
        ),
    ];
    let mut summary = Vec::new();
    for (name, prompt, pictures) in cases {
        assert_eq!(jobs.usage_limit().unwrap(), UsageLimitStatus::Available);
        let hashes = || {
            let files = pictures.iter().map(|(_, (picture, _))| &picture.image_path);
            files
                .map(|file| sha(&fs::read(folder.join(file)).unwrap()))
                .collect::<Vec<_>>()
        };
        let before = hashes();
        let job = jobs
            .start(
                &projects,
                StartJob {
                    project_id,
                    request_id: Uuid::new_v4(),
                    prompt: prompt.into(),
                    candidate_count: 1,
                    settings: Some(GenerationSettings {
                        art_type: ArtType::Hd,
                        target_size: None,
                        grid: Grid::None,
                        transparent_background: false,
                    }),
                    reference_revision_id: None,
                    view: None,
                    references: Some(JobReferences {
                        sent: pictures
                            .iter()
                            .map(|(purpose, (picture, _))| PickedReference {
                                result_id: picture.result_id,
                                purpose: *purpose,
                                expected_sha256: None,
                            })
                            .collect(),
                        kept: Vec::new(),
                    }),
                    motion: None,
                    ui_kit: None,
                    vfx: None,
                    tileset: None,
                    edit_revision_id: None,
                    style_profile_id: None,
                    palette_id: None,
                    palette_lock: false,
                },
                connection.provider().unwrap(),
            )
            .unwrap();
        eprintln!("{name}: product job queued");
        let started = Instant::now();
        let slot = loop {
            let saved = jobs.list(&projects).unwrap();
            let slot = &saved.iter().find(|saved| saved.id == job.id).unwrap().slots[0];
            if !matches!(
                slot.status(),
                SlotStatus::Waiting | SlotStatus::Running | SlotStatus::CandidateAwaitingTurn
            ) {
                break slot.clone();
            }
            assert!(
                started.elapsed() < Duration::from_secs(660),
                "{name}: timed out; do not resend"
            );
            thread::sleep(Duration::from_millis(500));
        };
        let after = hashes();
        let attempt = &slot.attempts[0];
        let mut evidence = json!({
            "name": name,
            "prompt": prompt,
            "codexVersion": diagnosis.version,
            "pictures": pictures
                .iter()
                .zip(before.iter().zip(&after))
                .map(|((role, (_, version)), (before, after))| json!({
                    "role": role, "version": version,
                    "sha256Before": before, "sha256After": after,
                }))
                .collect::<Vec<_>>(),
            "terminal": attempt.terminal,
            "slotStatus": slot.status(),
            "attemptCount": slot.attempts.len(),
            "seconds": started.elapsed().as_secs(),
            "referenceLimit": connection.current().and_then(|current| current.reference_limit),
        });
        let mut recorded = None;
        if let Some(candidate) = &attempt.candidate {
            let record: Value =
                serde_json::from_slice(&fs::read(folder.join(&candidate.record_path)).unwrap())
                    .unwrap();
            let generation = &record["generation"];
            evidence["sentPrompt"] = generation["sentSettings"]["prompt"].clone();
            evidence["sentReferences"] = generation["sentReferences"].clone();
            evidence["confirmedReferences"] = generation["usedReferences"].clone();
            evidence["observedInputImages"] = generation["observedInputImages"].clone();
            recorded = Some(generation["sentReferences"].clone());
            // Re-encoding drops provider metadata and keeps every pixel.
            let file = output.join(format!("{name}.png"));
            image::open(folder.join(&candidate.image_path))
                .unwrap()
                .save(&file)
                .unwrap();
            evidence["output"] = json!({
                "file": format!("{name}.png"),
                "sha256": sha(&fs::read(file).unwrap()),
                "sourceSha256": candidate.sha256,
                "size": [candidate.width, candidate.height],
            });
        }
        eprintln!("{name}: {evidence}");
        summary.push(evidence);
        // Written after each job, so a later failure keeps this evidence.
        write_json(&summary_path, &json!(summary));
        assert_eq!(before, after);
        assert_eq!(
            slot.status(),
            SlotStatus::Succeeded,
            "Stop on provider failure"
        );
        let recorded = recorded.expect("A finished job has a record");
        assert_eq!(recorded.as_array().unwrap().len(), pictures.len());
        for (index, (role, (_, version))) in pictures.iter().enumerate() {
            assert_eq!(recorded[index]["role"], json!(role));
            assert_eq!(recorded[index]["sourceVersion"], json!(version));
            assert_eq!(recorded[index]["sha256"], json!(before[index]));
        }
    }
}

fn write_json(path: &Path, value: &Value) {
    fs::write(path, serde_json::to_vec_pretty(value).unwrap()).unwrap();
}

fn sha(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}
