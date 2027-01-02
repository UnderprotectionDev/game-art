use gameartcraft_core::{
    animations::{
        ClipReviewAction, Motion, ReplacementChoice, ReplacementResult, ReplacementTarget,
    },
    generation::{GenerationSettings, Grid, TargetSize, providers::codex::Connection},
    jobs::{
        AttemptRequest, GenerationJob, GenerationProvider, JobError, Jobs, ProviderEvent,
        RetrySlot, SlotStatus, StartJob, TerminalOutcome,
    },
    projects::Projects,
};
use std::{
    collections::BTreeSet,
    fs,
    path::PathBuf,
    sync::atomic::{AtomicBool, Ordering},
    sync::{Arc, Mutex},
    thread,
    time::{Duration, Instant},
};
use uuid::Uuid;

mod support;

const KNIGHT: &[u8] = include_bytes!("fixtures/approved-knight/assets/knight/revision.png");
const SHEET: &[u8] = include_bytes!("fixtures/animation-strategy/sheet.png");
const REPLACEMENT: &[u8] = include_bytes!("fixtures/animation-strategy/sheet-replacement.png");

fn wait_for_candidate(jobs: &Jobs, projects: &Projects, job_id: Uuid) -> Uuid {
    wait_for_status(jobs, projects, job_id, SlotStatus::Succeeded).slots[0]
        .attempts
        .last()
        .unwrap()
        .candidate
        .as_ref()
        .unwrap()
        .result_id
}

fn wait_for_status(
    jobs: &Jobs,
    projects: &Projects,
    job_id: Uuid,
    expected: SlotStatus,
) -> GenerationJob {
    let deadline = Instant::now() + Duration::from_secs(10);
    loop {
        let current = jobs
            .list(projects)
            .unwrap()
            .into_iter()
            .find(|entry| entry.id == job_id)
            .unwrap();
        let slot = &current.slots[0];
        if slot.status() == expected {
            return current;
        }
        assert!(Instant::now() < deadline, "{current:?}");
        thread::sleep(Duration::from_millis(10));
    }
}

/// The picture arrives, then the Turn is closed before it finishes.
struct CutOff(Arc<Provider>);

impl GenerationProvider for CutOff {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        self.0.generate(request, observe);
        TerminalOutcome::Interrupted
    }
}

fn approved_knight_project(folder: &std::path::Path) {
    let knight = folder.join("assets/knight");
    fs::create_dir_all(&knight).unwrap();
    fs::write(
        folder.join("gameartcraft.json"),
        include_bytes!("fixtures/approved-knight/gameartcraft.json"),
    )
    .unwrap();
    fs::write(knight.join("revision.png"), KNIGHT).unwrap();
    fs::write(
        knight.join("revision.generation.json"),
        include_bytes!("fixtures/approved-knight/assets/knight/revision.generation.json"),
    )
    .unwrap();
}

fn approved_knight_at(folder: &std::path::Path, side: u32) -> Vec<u8> {
    approved_knight_project(folder);
    support::write_knight(folder, side)
}

#[test]
fn archived_v1_walk_reopens_with_its_approved_pixels_and_no_journal() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    approved_knight_project(&folder);
    let walk = include_bytes!("fixtures/clip-review-v1/walk.generation.json");
    let replacement = include_bytes!("fixtures/clip-review-v1/replacement.generation.json");
    let saved_review = include_bytes!("fixtures/clip-review-v1/walk-review.json");
    let sources = [
        (walk.as_slice(), SHEET),
        (replacement.as_slice(), REPLACEMENT),
    ];
    let mut persisted = Vec::new();
    for (record, source) in sources {
        let json: serde_json::Value = serde_json::from_slice(record).unwrap();
        let path = folder.join(json["sourcePath"].as_str().unwrap());
        let record_path = path.with_extension("generation.json");
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, source).unwrap();
        fs::write(&record_path, record).unwrap();
        persisted.extend([(path, source), (record_path, record)]);
    }
    let record: serde_json::Value = serde_json::from_slice(walk).unwrap();
    let job_id = record["generation"]["jobId"].as_str().unwrap();
    let result_id = record["resultId"].as_str().unwrap();
    let review_dir = folder.join("clip-reviews");
    fs::create_dir(&review_dir).unwrap();
    let review_path = review_dir.join(format!("{result_id}.json"));
    fs::write(&review_path, saved_review).unwrap();

    let mut projects = Projects::default();
    let jobs = Jobs::new(&root.path().join("fresh-jobs.sqlite3")).unwrap();
    let project = jobs.open_project(&mut projects, &folder).unwrap();
    assert!(jobs.list(&projects).unwrap().is_empty());
    let preview = || {
        jobs.prepare_preview(&projects, &project.id.to_string(), job_id, result_id)
            .unwrap()
    };
    let expected = [
        include_bytes!("fixtures/clip-review-v1/walk-after-pose-1.png").as_slice(),
        include_bytes!("fixtures/clip-review-v1/walk-after-pose-2.png").as_slice(),
        include_bytes!("fixtures/clip-review-v1/walk-after-pose-3.png").as_slice(),
        include_bytes!("fixtures/clip-review-v1/walk-after-pose-4.png").as_slice(),
    ];
    let assert_pixels = |clip: &gameartcraft_core::animations::ClipPreview| {
        for pose in [1, 0, 2, 3] {
            let actual = image::load_from_memory(&clip.poses[pose].as_ref().unwrap().png)
                .unwrap()
                .into_rgba8();
            let expected = image::load_from_memory(expected[pose])
                .unwrap()
                .into_rgba8();
            assert_eq!(actual.dimensions(), expected.dimensions());
            let changed = actual
                .pixels()
                .zip(expected.pixels())
                .filter(|(actual, expected)| actual != expected)
                .count();
            assert_eq!(changed, 0, "changed RGBA pixels in Walk pose {}", pose + 1);
        }
    };
    let clip = preview().clip().unwrap();
    assert_pixels(&clip);
    assert_eq!(clip.keyframes, [true, false, true, true]);
    assert_eq!(clip.playback_cells, [0, 0, 1, 1, 2, 2, 3, 3]);
    assert!(clip.applied_results[1].is_some());
    assert_eq!(fs::read(&review_path).unwrap(), saved_review);
    let edited = preview()
        .edit_clip(ClipReviewAction::SetKeyframe {
            pose: 0,
            selected: false,
        })
        .unwrap();
    assert_pixels(&edited);
    assert_eq!(edited.keyframes, [false, false, true, true]);
    let mut expected_review: serde_json::Value = serde_json::from_slice(saved_review).unwrap();
    expected_review["state"]["keyframes"][0] = serde_json::Value::Bool(false);
    assert_eq!(
        serde_json::from_slice::<serde_json::Value>(&fs::read(&review_path).unwrap()).unwrap(),
        expected_review
    );
    let reread = preview().clip().unwrap();
    assert_pixels(&reread);
    assert_eq!(reread.keyframes, edited.keyframes);
    assert_eq!(reread.applied_results, clip.applied_results);
    for (path, bytes) in persisted {
        assert_eq!(fs::read(path).unwrap(), bytes);
    }
    assert_eq!(
        fs::read(folder.join("assets/knight/revision.png")).unwrap(),
        KNIGHT
    );
}

struct Provider {
    root: PathBuf,
    reference: Vec<u8>,
    requests: Mutex<Vec<String>>,
    unknown_next: AtomicBool,
}

impl GenerationProvider for Provider {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        assert!(observe(ProviderEvent::BeforeSubmission));
        assert_eq!(request.reference.as_ref().unwrap().bytes, self.reference);
        self.requests
            .lock()
            .unwrap()
            .push(request.provider_prompt());
        observe(ProviderEvent::Bound {
            thread_id: "thread".into(),
            turn_id: "turn".into(),
            artifact_root: self.root.clone(),
            binary_version: "fixture".into(),
        });
        if self.unknown_next.swap(false, Ordering::SeqCst) {
            return TerminalOutcome::Unknown;
        }
        observe(ProviderEvent::ImageStarted {
            thread_id: "thread".into(),
            turn_id: "turn".into(),
            tool_id: "image".into(),
        });
        assert!(observe(ProviderEvent::ImageCompleted {
            thread_id: "thread".into(),
            turn_id: "turn".into(),
            tool_id: "image".into(),
            path: self.root.join("image.png"),
            observed_input_images: None,
        }));
        TerminalOutcome::Completed
    }
}

#[test]
fn approved_knight_gives_two_distinct_clip_candidates_using_one_sheet_each() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    let knight = folder.join("assets/knight");
    let reference_bytes = approved_knight_at(&folder, 64);
    let mut projects = Projects::default();
    let project = projects.open(&folder).unwrap();
    let revision = project.generation_records[0]
        .approved_revision
        .as_ref()
        .unwrap();
    let provider = Arc::new(Provider {
        root: root.path().join("provider"),
        reference: reference_bytes.clone(),
        requests: Mutex::new(vec![]),
        unknown_next: AtomicBool::new(false),
    });
    fs::create_dir(&provider.root).unwrap();
    fs::write(provider.root.join("image.png"), SHEET).unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let palette: BTreeSet<_> = image::load_from_memory(KNIGHT)
        .unwrap()
        .into_rgba8()
        .pixels()
        .filter(|pixel| pixel[3] >= 128)
        .map(|pixel| [pixel[0], pixel[1], pixel[2]])
        .collect();
    let mut candidates = vec![];
    for (motion, prompt) in [(Motion::Walk, "Walk"), (Motion::Custom, "Raise the shield")] {
        let input = StartJob {
            references: None,
            ui_kit: None,
            vfx: None,
            tileset: None,
            view: None,
            project_id: project.id,
            request_id: Uuid::new_v4(),
            prompt: prompt.into(),
            candidate_count: 1,
            settings: Some(GenerationSettings {
                target_size: Some(TargetSize {
                    width: 64,
                    height: 64,
                }),
                grid: Grid::None,
                ..GenerationSettings::default()
            }),
            reference_revision_id: Some(revision.revision_id),
            motion: Some(motion),
            edit_revision_id: None,
            style_profile_id: None,
            palette_id: None,
            palette_lock: false,
        };
        let wrong_count = StartJob {
            candidate_count: 2,
            ..input.clone()
        };
        let wrong_size = StartJob {
            settings: Some(GenerationSettings {
                target_size: Some(TargetSize {
                    width: 32,
                    height: 32,
                }),
                ..input.settings.unwrap()
            }),
            ..input.clone()
        };
        for invalid in [wrong_count, wrong_size] {
            assert_eq!(
                jobs.start(&projects, invalid, provider.clone())
                    .unwrap_err(),
                JobError::InvalidRequest
            );
        }
        let job = jobs
            .start(&projects, input.clone(), provider.clone())
            .unwrap();
        assert_eq!(
            jobs.start(&projects, input, provider.clone()).unwrap().id,
            job.id
        );
        let candidate = wait_for_candidate(&jobs, &projects, job.id);
        let clip = jobs
            .prepare_preview(
                &projects,
                &project.id.to_string(),
                &job.id.to_string(),
                &candidate.to_string(),
            )
            .unwrap()
            .clip()
            .unwrap();
        assert_eq!(clip.poses.len(), 4);
        assert_eq!(clip.playback_cells, [0, 0, 1, 1, 2, 2, 3, 3]);
        for pose in clip.poses.iter().flatten() {
            let rgba = image::load_from_memory(&pose.png).unwrap().into_rgba8();
            assert_eq!(rgba.dimensions(), (64, 64));
            assert_eq!(pose.ground_row, 54);
            assert!(
                rgba.pixels()
                    .filter(|pixel| pixel[3] > 0)
                    .all(|pixel| palette.contains(&[pixel[0], pixel[1], pixel[2]]))
            );
        }
        assert_ne!(
            clip.poses[0].as_ref().unwrap().png,
            clip.poses[1].as_ref().unwrap().png
        );
        candidates.push((
            job.id,
            candidate,
            clip.poses[0].as_ref().unwrap().png.clone(),
        ));
    }
    assert_ne!(candidates[0].1, candidates[1].1);
    let requests = provider.requests.lock().unwrap();
    assert_eq!(requests.len(), 2);
    assert!(requests.iter().all(|prompt| prompt.contains("2 by 2")));
    assert!(requests[0].contains("left foot forward contact"));
    assert!(requests[1].contains("Raise the shield"));
    drop(requests);

    let (parent_job, parent_result, _) = candidates[0];
    let preview = || {
        jobs.prepare_preview(
            &projects,
            &project.id.to_string(),
            &parent_job.to_string(),
            &parent_result.to_string(),
        )
        .unwrap()
    };
    let original = preview().clip().unwrap();
    fs::write(provider.root.join("image.png"), REPLACEMENT).unwrap();
    let mut input = jobs
        .list(&projects)
        .unwrap()
        .into_iter()
        .find(|job| job.id == parent_job)
        .unwrap()
        .request;
    input.request_id = Uuid::new_v4();
    input.motion = Some(Motion::Replacement(ReplacementTarget {
        clip_job_id: parent_job,
        clip_result_id: parent_result,
        pose: 1,
    }));
    input.prompt = "Keep the left leg planted and lower the shield slightly".into();
    let replacement_job = jobs
        .start(&projects, input.clone(), provider.clone())
        .unwrap();
    assert_eq!(
        jobs.start(&projects, input, provider.clone()).unwrap().id,
        replacement_job.id
    );
    let result = ReplacementResult {
        job_id: replacement_job.id,
        result_id: wait_for_candidate(&jobs, &projects, replacement_job.id),
    };
    let requests = provider.requests.lock().unwrap();
    assert_eq!(requests.len(), 3);
    assert!(requests[2].contains("pose 2"));
    assert!(!requests[2].contains("2 by 2"));
    drop(requests);
    let pending = preview().clip_with_replacement(Some(result)).unwrap();
    let rgba = |png: &[u8]| image::load_from_memory(png).unwrap().into_rgba8();
    assert_eq!(
        rgba(&pending.poses[1].as_ref().unwrap().png),
        rgba(&original.poses[1].as_ref().unwrap().png)
    );
    let proposed = pending.replacement.unwrap().generated;
    assert_ne!(
        rgba(&proposed.png),
        rgba(&original.poses[1].as_ref().unwrap().png)
    );
    let approval = |identity_approved, pose_approved| ClipReviewAction::ApplyReplacement {
        result,
        previous_result_id: parent_result,
        choice: ReplacementChoice::Generated,
        identity_approved,
        pose_approved,
    };
    assert_eq!(
        preview().edit_clip(approval(true, false)).unwrap_err(),
        JobError::InvalidRequest
    );
    assert_eq!(
        preview().edit_clip(approval(false, true)).unwrap_err(),
        JobError::InvalidRequest
    );
    let examples: serde_json::Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/motion-generation.json"
    ))
    .unwrap();
    let mark = serde_json::from_value(examples["markProblem"].clone()).unwrap();
    assert_eq!(
        preview().edit_clip(mark).unwrap().problems,
        [false, true, false, false]
    );
    assert_eq!(
        preview()
            .edit_clip(ClipReviewAction::SetProblem {
                pose: 0,
                marked: true
            })
            .unwrap()
            .problems,
        [true, true, false, false]
    );
    // The mark outlives the session; only the repaired pose loses it.
    assert_eq!(
        preview().clip().unwrap().problems,
        [true, true, false, false]
    );
    let applied = preview().edit_clip(approval(true, true)).unwrap();
    assert_eq!(applied.problems, [true, false, false, false]);
    assert_eq!(applied.playback_cells, original.playback_cells);
    for pose in [0, 2, 3] {
        assert_eq!(
            rgba(&applied.poses[pose].as_ref().unwrap().png),
            rgba(&original.poses[pose].as_ref().unwrap().png)
        );
    }
    assert_eq!(
        rgba(&applied.poses[1].as_ref().unwrap().png),
        rgba(&proposed.png)
    );
    assert_eq!(
        preview()
            .edit_clip(approval(true, true))
            .unwrap()
            .applied_results[1],
        Some(result)
    );

    let mut ambiguous_request = replacement_job.request.clone();
    ambiguous_request.request_id = Uuid::new_v4();
    ambiguous_request.prompt = "Place the foot farther forward".into();
    ambiguous_request.motion = Some(Motion::Replacement(ReplacementTarget {
        clip_job_id: parent_job,
        clip_result_id: parent_result,
        pose: 3,
    }));
    provider.unknown_next.store(true, Ordering::SeqCst);
    let retry_job = jobs
        .start(&projects, ambiguous_request.clone(), provider.clone())
        .unwrap();
    let unknown = wait_for_status(&jobs, &projects, retry_job.id, SlotStatus::Unknown);
    assert_eq!(
        jobs.start(&projects, ambiguous_request.clone(), provider.clone())
            .unwrap()
            .id,
        unknown.id
    );
    assert_eq!(
        jobs.start(
            &projects,
            StartJob {
                request_id: Uuid::new_v4(),
                ..ambiguous_request
            },
            provider.clone()
        )
        .unwrap_err(),
        JobError::InvalidRequest
    );
    assert_eq!(provider.requests.lock().unwrap().len(), 4);
    let retry = RetrySlot {
        project_id: project.id,
        job_id: unknown.id,
        slot_id: unknown.slots[0].id,
        attempt_id: unknown.slots[0].attempts[0].id,
    };
    let parent = jobs
        .list(&projects)
        .unwrap()
        .into_iter()
        .find(|job| job.id == parent_job)
        .unwrap();
    let sheet_path = folder.join(
        &parent.slots[0].attempts[0]
            .candidate
            .as_ref()
            .unwrap()
            .image_path,
    );
    let original_sheet = fs::read(&sheet_path).unwrap();
    fs::write(&sheet_path, b"invalid PNG").unwrap();
    assert_eq!(
        jobs.retry_with_provider(&projects, retry, || panic!(
            "invalid target reached provider admission"
        ))
        .unwrap_err(),
        JobError::ArtifactUnavailable
    );
    assert_eq!(provider.requests.lock().unwrap().len(), 4);
    fs::write(sheet_path, original_sheet).unwrap();

    let reference = rgba(KNIGHT);
    let head = image::imageops::crop_imm(&reference, 11, 1, 11, 14).to_image();
    let head = image::imageops::resize(&head, 22, 28, image::imageops::FilterType::Nearest);
    let mut pose_with_canonical_head = rgba(&original.poses[3].as_ref().unwrap().png);
    for (x, y, pixel) in pose_with_canonical_head.enumerate_pixels_mut() {
        if y < 35 {
            *pixel = if (20..42).contains(&x) && (7..35).contains(&y) {
                *head.get_pixel(x - 20, y - 7)
            } else {
                image::Rgba([0; 4])
            };
        }
    }
    pose_with_canonical_head
        .save(provider.root.join("image.png"))
        .unwrap();
    jobs.retry(&projects, retry, provider.clone()).unwrap();
    let retried = wait_for_status(&jobs, &projects, retry_job.id, SlotStatus::Succeeded);
    assert_eq!(
        jobs.retry(&projects, retry, provider.clone()).unwrap_err(),
        JobError::RetryNotEligible
    );
    assert_eq!(provider.requests.lock().unwrap().len(), 5);
    let rejected = ReplacementResult {
        job_id: retry_job.id,
        result_id: retried.slots[0].attempts[1]
            .candidate
            .as_ref()
            .unwrap()
            .result_id,
    };
    let unlocked = preview().clip_with_replacement(Some(rejected)).unwrap();
    // The enlarged reference has a different hash from the archived knight.
    assert!(unlocked.replacement.unwrap().head_core.is_none());
    assert_eq!(
        rgba(&unlocked.poses[3].as_ref().unwrap().png),
        rgba(&original.poses[3].as_ref().unwrap().png)
    );
    preview()
        .edit_clip(ClipReviewAction::SetProblem {
            pose: 3,
            marked: true,
        })
        .unwrap();
    let kept = preview()
        .edit_clip(ClipReviewAction::RejectReplacement { result: rejected })
        .unwrap();
    assert!(!kept.problems[3]);
    assert_eq!(kept.rejected_results[3], Some(rejected));
    assert_eq!(
        rgba(&kept.poses[3].as_ref().unwrap().png),
        rgba(&original.poses[3].as_ref().unwrap().png)
    );
    assert_eq!(
        preview()
            .edit_clip(ClipReviewAction::ApplyReplacement {
                result: rejected,
                previous_result_id: parent_result,
                choice: ReplacementChoice::FullHeadCore,
                identity_approved: true,
                pose_approved: true,
            })
            .unwrap_err(),
        JobError::InvalidRequest,
    );

    let mut clipped = image::load_from_memory(SHEET).unwrap().into_rgba8();
    let boundary = clipped.width() / 2;
    clipped.put_pixel(boundary, boundary / 2, image::Rgba([0, 0, 0, 255]));
    clipped.save(provider.root.join("image.png")).unwrap();
    let example: serde_json::Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/motion-generation.json"
    ))
    .unwrap();
    let mut input: StartJob = serde_json::from_value(example["request"].clone()).unwrap();
    input.project_id = project.id;
    let job = jobs.start(&projects, input, provider).unwrap();
    let candidate = wait_for_candidate(&jobs, &projects, job.id);
    let preview = jobs
        .prepare_preview(
            &projects,
            &project.id.to_string(),
            &job.id.to_string(),
            &candidate.to_string(),
        )
        .unwrap();
    assert_eq!(preview.clip().unwrap_err(), JobError::ClipSheetInvalid);
    let (job, candidate, first_pose) = &candidates[0];
    let preview = jobs
        .prepare_preview(
            &projects,
            &project.id.to_string(),
            &job.to_string(),
            &candidate.to_string(),
        )
        .unwrap();
    assert_eq!(
        preview
            .edit_clip(ClipReviewAction::SetKeyframe {
                pose: 4,
                selected: true
            })
            .unwrap_err(),
        JobError::InvalidRequest
    );
    let preview = jobs
        .prepare_preview(
            &projects,
            &project.id.to_string(),
            &job.to_string(),
            &candidate.to_string(),
        )
        .unwrap();
    preview
        .edit_clip(ClipReviewAction::SetKeyframe {
            pose: 2,
            selected: true,
        })
        .unwrap();
    jobs.close_project_session(&mut projects, Duration::from_secs(5))
        .unwrap();
    let jobs = Jobs::new(&root.path().join("fresh-jobs.sqlite3")).unwrap();
    jobs.open_project(&mut projects, &folder).unwrap();
    assert!(jobs.list(&projects).unwrap().is_empty());
    let reopened_clip = jobs
        .prepare_preview(
            &projects,
            &project.id.to_string(),
            &job.to_string(),
            &candidate.to_string(),
        )
        .unwrap()
        .clip()
        .unwrap();
    assert_eq!(&reopened_clip.poses[0].as_ref().unwrap().png, first_pose);
    // A new Walk marks its two contact poses; the edit keeps the other one.
    assert_eq!(reopened_clip.keyframes, [true, false, true, false]);
    assert_eq!(
        rgba(&reopened_clip.poses[1].as_ref().unwrap().png),
        rgba(&proposed.png)
    );
    assert_eq!(
        fs::read(knight.join("revision.png")).unwrap(),
        reference_bytes
    );
}

#[test]
fn a_clip_and_its_redrawn_pose_have_the_requested_size() {
    for side in [32_u32, 128] {
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join("project");
        let reference = approved_knight_at(&folder, side);
        let mut projects = Projects::default();
        let project = projects.open(&folder).unwrap();
        let examples: serde_json::Value = serde_json::from_str(include_str!(
            "../../../packages/contracts/tests/fixtures/motion-generation.json"
        ))
        .unwrap();
        let mut request: StartJob = serde_json::from_value(examples["request"].clone()).unwrap();
        request.project_id = project.id;
        request.settings.as_mut().unwrap().target_size = Some(TargetSize {
            width: side,
            height: side,
        });
        let provider = Arc::new(Provider {
            root: root.path().join("provider"),
            reference,
            requests: Mutex::new(vec![]),
            unknown_next: AtomicBool::new(false),
        });
        fs::create_dir(&provider.root).unwrap();
        let unit = side / 16;
        image::RgbaImage::from_fn(side * 2, side * 2, |x, y| {
            let (column, row) = (x % side / unit, y % side / unit);
            let body = (5..10).contains(&column) && (3..12).contains(&row);
            // Generated art is not quite opaque and trails a faint edge.
            let halo = column == 4 && (3..12).contains(&row);
            image::Rgba([
                0,
                0,
                0,
                if body {
                    253
                } else if halo {
                    60
                } else {
                    0
                },
            ])
        })
        .save(provider.root.join("image.png"))
        .unwrap();
        let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
        let job = jobs
            .start(&projects, request.clone(), provider.clone())
            .unwrap();
        let result = wait_for_candidate(&jobs, &projects, job.id);
        let clip = jobs
            .prepare_preview(
                &projects,
                &project.id.to_string(),
                &job.id.to_string(),
                &result.to_string(),
            )
            .unwrap()
            .clip()
            .unwrap();
        assert_eq!(clip.size, side);
        for pose in &clip.poses {
            let pose = pose.as_ref().unwrap();
            let png = image::load_from_memory(&pose.png).unwrap();
            assert_eq!((png.width(), png.height()), (side, side));
            assert_eq!(pose.ground_row, unit * 12 - 1);
            assert!(
                png.into_rgba8()
                    .pixels()
                    .all(|pixel| matches!(pixel[3], 0 | 255))
            );
        }

        request.motion = Some(Motion::Replacement(ReplacementTarget {
            clip_job_id: job.id,
            clip_result_id: result,
            pose: 1,
        }));
        request.request_id = Uuid::new_v4();
        let mut other = request.clone();
        other.settings.as_mut().unwrap().target_size = Some(TargetSize {
            width: 64,
            height: 64,
        });
        assert_eq!(
            jobs.start(&projects, other, provider.clone()).unwrap_err(),
            JobError::InvalidRequest
        );
        // A single pose fills more of its canvas than a pose on a sheet.
        image::RgbaImage::from_fn(side * 2, side * 2, |x, y| {
            let (column, row) = (x / (unit * 2), y / (unit * 2));
            let body = (5..10).contains(&column) && (1..15).contains(&row);
            image::Rgba([0, 0, 0, if body { 255 } else { 0 }])
        })
        .save(provider.root.join("image.png"))
        .unwrap();
        let mut again = request.clone();
        let redraw = jobs
            .start(&projects, request, Arc::new(CutOff(provider.clone())))
            .unwrap();
        let drawn = wait_for_status(
            &jobs,
            &projects,
            redraw.id,
            SlotStatus::CandidateTurnIncomplete,
        )
        .slots[0]
            .attempts[0]
            .candidate
            .as_ref()
            .unwrap()
            .result_id;
        let proposed = jobs
            .prepare_preview(
                &projects,
                &project.id.to_string(),
                &job.id.to_string(),
                &result.to_string(),
            )
            .unwrap()
            .clip_with_replacement(Some(ReplacementResult {
                job_id: redraw.id,
                result_id: drawn,
            }))
            .unwrap()
            .replacement
            .unwrap()
            .generated;
        let rows: Vec<u32> = image::load_from_memory(&proposed.png)
            .unwrap()
            .into_rgba8()
            .enumerate_pixels()
            .filter_map(|(_, y, pixel)| (pixel[3] > 0).then_some(y))
            .collect();
        let height = rows.iter().max().unwrap() - rows.iter().min().unwrap() + 1;
        assert!(height <= unit * 9, "{height} of {side}");
        assert_eq!(proposed.ground_row, unit * 12 - 1);
        // The cut-off redraw has its answer, so the pose can be asked for again.
        again.request_id = Uuid::new_v4();
        let next = jobs.start(&projects, again, provider).unwrap();
        wait_for_candidate(&jobs, &projects, next.id);
    }
}

#[test]
fn isolated_empty_cell_can_be_repaired_and_fixed_walk_aligns_both_axes() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    let reference = approved_knight_at(&folder, 64);
    let mut projects = Projects::default();
    let project = projects.open(&folder).unwrap();
    let examples: serde_json::Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/motion-generation.json"
    ))
    .unwrap();
    let mut request: StartJob = serde_json::from_value(examples["request"].clone()).unwrap();
    request.project_id = project.id;
    let provider = Arc::new(Provider {
        root: root.path().join("provider"),
        requests: Mutex::new(vec![]),
        unknown_next: AtomicBool::new(false),
        reference,
    });
    fs::create_dir(&provider.root).unwrap();
    let image_path = provider.root.join("image.png");
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let submit = |request| {
        let job = jobs.start(&projects, request, provider.clone()).unwrap();
        let result_id = wait_for_candidate(&jobs, &projects, job.id);
        (job.id, result_id)
    };
    let preview = |(job, result): (Uuid, Uuid)| {
        jobs.prepare_preview(
            &projects,
            &project.id.to_string(),
            &job.to_string(),
            &result.to_string(),
        )
        .unwrap()
    };
    let paint = |image: &mut image::RgbaImage, left, top, width, height| {
        for y in top..top + height {
            for x in left..left + width {
                image.put_pixel(x, y, image::Rgba([0, 0, 0, 255]));
            }
        }
    };
    let mut sheet = image::RgbaImage::new(128, 128);
    paint(&mut sheet, 18, 16, 16, 28);
    paint(&mut sheet, 30, 64 + 20, 16, 28);
    paint(&mut sheet, 64 + 22, 64 + 12, 16, 28);
    sheet.save(&image_path).unwrap();
    let parent = submit(request.clone());
    let walk = preview(parent).clip().unwrap();
    let first = &walk.poses[0].as_ref().unwrap().png;
    assert!(walk.poses[1].is_none());
    assert_eq!(walk.keyframes, [true, false, true, false]);
    assert_eq!(walk.poses[0].as_ref().unwrap().ground_row, 47);
    assert_eq!(walk.poses[2].as_ref().unwrap().png, *first);
    assert_eq!(walk.poses[3].as_ref().unwrap().png, *first);
    let custom = submit(StartJob {
        motion: Some(Motion::Custom),
        request_id: Uuid::new_v4(),
        ..request.clone()
    });
    let custom = preview(custom).clip().unwrap();
    assert_eq!(custom.keyframes, [false; 4]);
    let custom_first = image::load_from_memory(&custom.poses[0].as_ref().unwrap().png)
        .unwrap()
        .into_rgba8();
    let custom_third = image::load_from_memory(&custom.poses[2].as_ref().unwrap().png)
        .unwrap()
        .into_rgba8();
    assert_eq!(custom_first.get_pixel(18, 16)[3], 255);
    assert_eq!(custom_third.get_pixel(18, 16)[3], 0);
    assert_eq!(custom_third.get_pixel(30, 20)[3], 255);
    assert_eq!(custom.poses[2].as_ref().unwrap().ground_row, 47);

    let mut mixed = sheet.clone();
    paint(&mut mixed, 40, 16, 14, 24);
    mixed.save(&image_path).unwrap();
    let mixed = submit(StartJob {
        request_id: Uuid::new_v4(),
        ..request.clone()
    });
    assert_eq!(
        preview(mixed).clip().unwrap_err(),
        JobError::ClipSheetInvalid
    );

    let mut single = image::RgbaImage::new(64, 64);
    paint(&mut single, 22, 18, 12, 26);
    single.save(&image_path).unwrap();
    request.motion = Some(Motion::Replacement(ReplacementTarget {
        clip_job_id: parent.0,
        clip_result_id: parent.1,
        pose: 1,
    }));
    request.request_id = Uuid::new_v4();
    let (job_id, result_id) = submit(request.clone());
    let older = ReplacementResult { job_id, result_id };
    request.request_id = Uuid::new_v4();
    let (job_id, result_id) = submit(request);
    let current = ReplacementResult { job_id, result_id };
    let approve = |result| ClipReviewAction::ApplyReplacement {
        result,
        previous_result_id: parent.1,
        choice: ReplacementChoice::Generated,
        identity_approved: true,
        pose_approved: true,
    };
    let older_preview = preview(parent).clip_with_replacement(Some(older)).unwrap();
    assert!(older_preview.poses[1].is_none());
    assert!(older_preview.replacement.is_some());
    assert_eq!(
        preview(parent).edit_clip(approve(older)).unwrap_err(),
        JobError::InvalidRequest
    );
    let applied = preview(parent).edit_clip(approve(current)).unwrap();
    assert!(applied.poses[1].is_some());
    for index in [0, 2, 3] {
        assert_eq!(applied.poses[index].as_ref().unwrap().png, *first);
    }
    assert_eq!(provider.requests.lock().unwrap().len(), 5);
}

#[test]
#[ignore = "explicit local App-server verification, one live replacement request"]
fn capture_real_targeted_replacement() {
    assert_eq!(
        std::env::var("GAC_TEST_REAL_GENERATION").as_deref(),
        Ok("1")
    );
    let executable = PathBuf::from(std::env::var_os("GAC_TEST_CODEX").expect("Select Codex CLI"));
    let output = PathBuf::from(std::env::var_os("GAC_ANIMATION_OUTPUT").expect("Select output"));
    fs::create_dir(&output).expect("Use a fresh output directory");
    let connection = Connection::default();
    let diagnosis = connection.diagnose(Some(&executable)).unwrap();
    eprintln!(
        "Codex {:?}, status {:?}",
        diagnosis.version, diagnosis.status
    );
    let real = connection
        .provider()
        .expect("No eligible App-server session");
    let folder = output.join("project");
    let reference = approved_knight_at(&folder, 64);
    let provider = Arc::new(Provider {
        root: output.join("replay"),
        reference: reference.clone(),
        requests: Mutex::new(vec![]),
        unknown_next: AtomicBool::new(false),
    });
    fs::create_dir(&provider.root).unwrap();
    fs::write(provider.root.join("image.png"), SHEET).unwrap();
    let jobs = Jobs::new(&output.join("jobs.sqlite3")).unwrap();
    let mut projects = Projects::default();
    let project = projects.open(&folder).unwrap();
    let example: serde_json::Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/motion-generation.json"
    ))
    .unwrap();
    let mut input: StartJob = serde_json::from_value(example["request"].clone()).unwrap();
    input.project_id = project.id;
    let sheet_job = jobs.start(&projects, input.clone(), provider).unwrap();
    let sheet_result = wait_for_candidate(&jobs, &projects, sheet_job.id);
    let preview = || {
        jobs.prepare_preview(
            &projects,
            &project.id.to_string(),
            &sheet_job.id.to_string(),
            &sheet_result.to_string(),
        )
        .unwrap()
    };
    let before = preview().clip().unwrap();
    for (index, pose) in before.poses.iter().enumerate() {
        let pose = pose.as_ref().unwrap();
        fs::write(output.join(format!("before-{}.png", index + 1)), &pose.png).unwrap();
    }
    input.request_id = Uuid::new_v4();
    input.motion = Some(Motion::Replacement(ReplacementTarget {
        clip_job_id: sheet_job.id,
        clip_result_id: sheet_result,
        pose: 1,
    }));
    input.prompt = "Left leg planted in a walk passing pose. The right knee passes forward; lower the shield slightly so both feet are readable. Match the exact knight. Place the knight near the center with transparent margins on every side and keep the full plume, weapon and feet inside the square.".into();
    let replacement = jobs.start(&projects, input, real).unwrap();
    eprintln!("Replacement job {} queued. Do not resend.", replacement.id);
    let deadline = Instant::now() + Duration::from_secs(660);
    let finished = loop {
        let current = jobs
            .list(&projects)
            .unwrap()
            .into_iter()
            .find(|job| job.id == replacement.id)
            .unwrap();
        if !matches!(
            current.slots[0].status(),
            SlotStatus::Waiting | SlotStatus::Running | SlotStatus::CandidateAwaitingTurn
        ) {
            break current;
        }
        assert!(
            Instant::now() < deadline,
            "Replacement timed out. Do not resend."
        );
        thread::sleep(Duration::from_millis(500));
    };
    let slot = &finished.slots[0];
    assert_eq!(slot.attempts.len(), 1);
    assert_eq!(slot.status(), SlotStatus::Succeeded);
    let candidate = slot.attempts[0].candidate.as_ref().unwrap();
    let source_record = fs::read(folder.join(&candidate.record_path)).unwrap();
    fs::write(
        output.join("replacement-source.generation.json"),
        &source_record,
    )
    .unwrap();
    let record: serde_json::Value = serde_json::from_slice(&source_record).unwrap();
    assert_eq!(
        record["generation"]["references"][0]["revisionId"],
        example["request"]["referenceRevisionId"]
    );
    let pending = preview()
        .clip_with_replacement(Some(ReplacementResult {
            job_id: finished.id,
            result_id: candidate.result_id,
        }))
        .unwrap();
    assert!(pending.applied_results.iter().all(Option::is_none));
    assert_eq!(
        pending.poses[1].as_ref().unwrap().png,
        before.poses[1].as_ref().unwrap().png
    );
    let proposed = pending.replacement.unwrap();
    assert_eq!(proposed.pose, 1);
    fs::write(
        output.join("replacement-preview.png"),
        proposed.generated.png,
    )
    .unwrap();
    assert_eq!(
        fs::read(folder.join("assets/knight/revision.png")).unwrap(),
        reference
    );
}
