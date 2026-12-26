use gameartcraft_core::{
    animations::Motion,
    generation::{GenerationSettings, Grid, TargetSize},
    jobs::{
        AttemptRequest, GenerationProvider, JobError, Jobs, ProviderEvent, SlotStatus, StartJob,
        TerminalOutcome,
    },
    projects::Projects,
};
use std::{
    collections::BTreeSet,
    fs,
    path::PathBuf,
    sync::{Arc, Mutex},
    thread,
    time::{Duration, Instant},
};
use uuid::Uuid;

const KNIGHT: &[u8] = include_bytes!("fixtures/approved-knight/assets/knight/revision.png");
const SHEET: &[u8] = include_bytes!("fixtures/animation-strategy/sheet.png");

fn wait_for_candidate(jobs: &Jobs, projects: &Projects, job_id: Uuid) -> Uuid {
    let deadline = Instant::now() + Duration::from_secs(10);
    loop {
        let current = jobs
            .list(projects)
            .unwrap()
            .into_iter()
            .find(|entry| entry.id == job_id)
            .unwrap();
        let slot = &current.slots[0];
        if slot.status() == SlotStatus::Succeeded {
            return slot.attempts[0].candidate.as_ref().unwrap().result_id;
        }
        assert!(Instant::now() < deadline, "{current:?}");
        thread::sleep(Duration::from_millis(10));
    }
}

struct Provider {
    root: PathBuf,
    requests: Mutex<Vec<String>>,
}

impl GenerationProvider for Provider {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        assert!(observe(ProviderEvent::BeforeSubmission));
        assert_eq!(request.reference.as_ref().unwrap().bytes, KNIGHT);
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
    let mut projects = Projects::default();
    let project = projects.open(&folder).unwrap();
    let revision = project.generation_records[0]
        .approved_revision
        .as_ref()
        .unwrap();
    let provider = Arc::new(Provider {
        root: root.path().join("provider"),
        requests: Mutex::new(vec![]),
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
        assert_eq!(
            jobs.start(
                &projects,
                StartJob {
                    candidate_count: 2,
                    ..input.clone()
                },
                provider.clone()
            )
            .unwrap_err(),
            JobError::InvalidRequest
        );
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
        for pose in &clip.poses {
            let rgba = image::load_from_memory(&pose.png).unwrap().into_rgba8();
            assert_eq!(rgba.dimensions(), (64, 64));
            assert_eq!(pose.ground_row, 54);
            assert!(
                rgba.pixels()
                    .filter(|pixel| pixel[3] > 0)
                    .all(|pixel| palette.contains(&[pixel[0], pixel[1], pixel[2]]))
            );
        }
        assert_ne!(clip.poses[0].png, clip.poses[1].png);
        candidates.push((job.id, candidate, clip.poses[0].png.clone()));
    }
    assert_ne!(candidates[0].1, candidates[1].1);
    let requests = provider.requests.lock().unwrap();
    assert_eq!(requests.len(), 2);
    assert!(requests.iter().all(|prompt| prompt.contains("2 by 2")));
    assert!(requests[0].contains("left foot forward contact"));
    assert!(requests[1].contains("Raise the shield"));
    drop(requests);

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
    jobs.close_project_session(&mut projects, Duration::from_secs(5))
        .unwrap();
    jobs.open_project(&mut projects, &folder).unwrap();
    let (job, candidate, first_pose) = &candidates[0];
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
    assert_eq!(&reopened_clip.poses[0].png, first_pose);
    assert_eq!(fs::read(knight.join("revision.png")).unwrap(), KNIGHT);
}
