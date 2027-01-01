#![cfg(any(unix, windows))]

use gameartcraft_core::{
    jobs::{
        AttemptRequest, GenerationProvider, JobError, Jobs, JournalStatus, ProviderEvent,
        SlotStatus, StartJob, TerminalOutcome,
    },
    projects::{ProjectError, Projects},
};
use serde_json::{Value, json};
use std::{
    fs,
    path::PathBuf,
    sync::Arc,
    thread,
    time::{Duration, Instant},
};
use uuid::Uuid;

const KNIGHT: &[u8] = include_bytes!("fixtures/approved-knight/assets/knight/revision.png");
const RECORD: &[u8] =
    include_bytes!("fixtures/approved-knight/assets/knight/revision.generation.json");
const HASH: &str = "df3c2d652594b5c0cc3756a99cd20c101a859483fd5881abf5ea04ebcc515d46";
const REVISION: &str = "ad5076db-896d-45ba-aa7d-8cf6c54c1f83";
const ASSET: &str = "81ca6336-3809-4716-a15d-1eaa75f5fe6b";
const SOURCE: &str = "b85a670f-ae81-4c1d-99e9-51fe8ea47abc";

struct Provider(PathBuf, bool);
impl GenerationProvider for Provider {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        if !observe(ProviderEvent::BeforeSubmission) {
            return TerminalOutcome::UsageLimit;
        }
        if self.1 {
            let reference = request.reference.as_ref().expect("resolved Revision");
            let bytes = fs::read(self.0.join("reference.png")).unwrap();
            assert_eq!(reference.bytes, bytes);
        } else {
            assert!(request.reference.is_none());
        }
        observe(ProviderEvent::Bound {
            thread_id: "thread".into(),
            turn_id: "turn".into(),
            artifact_root: self.0.clone(),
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
            path: self.0.join("image.png"),
            observed_input_images: Some(
                request
                    .reference
                    .iter()
                    .map(|reference| gameartcraft_core::jobs::ObservedInputImage {
                        sha256: reference.identity.sha256.clone(),
                        matches_sent_reference: true
                    })
                    .collect()
            ),
        }));
        TerminalOutcome::Completed
    }
}

#[test]
fn fresh_revision_can_be_referenced_and_its_pose_approved_as_an_independent_asset() {
    use gameartcraft_core::{
        assets::{self, ApprovalInput, Candidate, PreparedApproval},
        editing::{self, ApplyPixelGridInput, GridFit},
        generation::TargetSize,
    };
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Knight poses").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let artifact = root.path().join("provider");
    fs::create_dir(&artifact).unwrap();
    let original = include_bytes!("fixtures/target-review/sword-tip-kept.png");
    fs::write(artifact.join("image.png"), original).unwrap();
    let start = StartJob {
        project_id: project.id,
        request_id: Uuid::new_v4(),
        prompt: "Knight".into(),
        settings: Some(Default::default()),
        candidate_count: 4,
        reference_revision_id: None,
        references: None,
        edit_revision_id: None,
        ui_kit: None,
        vfx: None,
        tileset: None,
        view: None,
        motion: None,
        style_profile_id: None,
        palette_id: None,
        palette_lock: false,
    };
    let first = jobs
        .start(
            &projects,
            start.clone(),
            Arc::new(Provider(artifact.clone(), false)),
        )
        .unwrap();
    let wait = |projects: &Projects, id| {
        let deadline = Instant::now() + Duration::from_secs(10);
        loop {
            let job = jobs
                .list(projects)
                .unwrap()
                .into_iter()
                .find(|job| job.id == id)
                .unwrap();
            if job
                .slots
                .iter()
                .all(|slot| slot.status() == SlotStatus::Succeeded)
            {
                break job;
            }
            assert!(Instant::now() < deadline, "{job:?}");
            thread::sleep(Duration::from_millis(10));
        }
    };
    let first = wait(&projects, first.id);
    let candidate = first.slots[0].attempts[0].candidate.as_ref().unwrap();
    let preview = |candidate: &Candidate| {
        let request = ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
            colors: None,
            trim: false,
            project_id: project.id,
            result_id: candidate.result_id,
            target_size: TargetSize {
                width: 32,
                height: 32,
            },
            manual_grid: None,
            fit: GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
        };
        let preview = editing::preview_pixel_grid(&projects, request).unwrap();
        let pixels = image::load_from_memory(&preview.target_png)
            .unwrap()
            .into_rgba8();
        (
            ApprovalInput {
                project_id: project.id,
                result_id: candidate.result_id,
                expected_sha256: candidate.sha256.clone(),
                correction_parent: None,
                name: Some("Test Asset".into()),
                tags: vec![],
                operation_id: None,
                prepared: Some(PreparedApproval {
                    request,
                    metadata: preview.metadata,
                }),
            },
            pixels,
        )
    };
    let prepared: Vec<_> = first
        .slots
        .iter()
        .map(|slot| preview(slot.attempts[0].candidate.as_ref().unwrap()))
        .collect();
    assert_eq!(prepared.len(), 4);
    let (input, knight_pixels) = &prepared[0];
    assert_eq!(knight_pixels.dimensions(), (32, 32));
    assert_eq!(knight_pixels.get_pixel(25, 5).0, [255, 240, 0, 255]);
    let knight = assets::approve(&projects, input.clone()).unwrap();
    let knight_png = fs::read(folder.join(&knight.revision.image_path)).unwrap();
    let knight_record = fs::read(folder.join(&knight.revision.record_path)).unwrap();
    assert_eq!(
        image::load_from_memory(&knight_png).unwrap().into_rgba8(),
        *knight_pixels
    );
    assert_eq!(
        fs::read(folder.join(&candidate.image_path)).unwrap(),
        original
    );
    assert_eq!(
        projects
            .current_snapshot()
            .unwrap()
            .unwrap()
            .generation_records
            .iter()
            .filter(|entry| entry.approved_revision.is_some())
            .count(),
        1
    );

    // No close/reopen or fixture Revision: the new identity is immediately
    // accepted as a reference, and the provider sees the exact approved PNG.
    fs::write(artifact.join("reference.png"), &knight_png).unwrap();
    let pose_source = include_bytes!("fixtures/target-review/sword-tip-lost.png");
    fs::write(artifact.join("image.png"), pose_source).unwrap();
    let pose = jobs
        .start(
            &projects,
            StartJob {
                request_id: Uuid::new_v4(),
                prompt: "Alternate pose".into(),
                candidate_count: 1,
                reference_revision_id: Some(knight.revision_id),
                ..start
            },
            Arc::new(Provider(artifact, true)),
        )
        .unwrap();
    let pose = wait(&projects, pose.id);
    let attempt = &pose.slots[0].attempts[0];
    let candidate = attempt.candidate.as_ref().unwrap();
    let candidate_record = fs::read(folder.join(&candidate.record_path)).unwrap();
    let record: Value = serde_json::from_slice(&candidate_record).unwrap();
    let expected = json!({
        "role":"reference", "assetId":knight.asset_id, "revisionId":knight.revision_id,
        "sourceId":knight.revision.source_id, "sourceVersion":knight.revision_id, "sha256":knight.revision.sha256
    });
    assert_eq!(record["generation"]["references"], json!([expected]));
    assert_eq!(record["generation"]["sentReferences"], json!([expected]));
    assert_eq!(record["generation"]["usedReferences"], json!([expected]));
    assert_eq!(record["generation"]["attemptId"], json!(attempt.id));
    assert_eq!(record["generation"]["jobId"], json!(pose.id));
    assert_eq!(record["lineage"], json!([knight.revision_id]));
    assert!(record["assetId"].is_null());
    assert_ne!(candidate.source_id, knight.revision.source_id);
    assert_eq!(
        projects
            .current_snapshot()
            .unwrap()
            .unwrap()
            .generation_records
            .iter()
            .filter(|entry| entry.approved_revision.is_some())
            .count(),
        1
    );

    let (input, pose_pixels) = preview(candidate);
    let independent = assets::approve(&projects, input.clone()).unwrap();
    assert_ne!(independent.asset_id, knight.asset_id);
    assert_ne!(independent.revision_id, knight.revision_id);
    assert_eq!(independent.revision.source_id, candidate.source_id);
    assert_eq!(assets::approve(&projects, input).unwrap(), independent);
    assert_eq!(pose_pixels.get_pixel(25, 5).0, [0, 0, 0, 0]);
    assert_eq!(
        image::open(folder.join(&independent.revision.image_path))
            .unwrap()
            .into_rgba8(),
        pose_pixels
    );
    let approval_record: Value =
        serde_json::from_slice(&fs::read(folder.join(&independent.revision.record_path)).unwrap())
            .unwrap();
    assert_eq!(approval_record["lineage"], json!([candidate.result_id]));
    assert_eq!(
        approval_record["linkedSources"],
        json!([knight.revision.source_id])
    );
    assert_eq!(
        fs::read(folder.join(&candidate.image_path)).unwrap(),
        pose_source
    );
    assert_eq!(
        fs::read(folder.join(&candidate.record_path)).unwrap(),
        candidate_record
    );
    assert_eq!(
        fs::read(folder.join(&knight.revision.image_path)).unwrap(),
        knight_png
    );
    assert_eq!(
        fs::read(folder.join(&knight.revision.record_path)).unwrap(),
        knight_record
    );
    assert_eq!(wait(&projects, first.id), first);
    assert_eq!(wait(&projects, pose.id), pose);

    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );
    let reopened = projects.open(&folder).unwrap();
    let approved: Vec<_> = reopened
        .generation_records
        .iter()
        .filter_map(|entry| entry.approved_revision.as_ref())
        .collect();
    assert_eq!(approved.len(), 2);
    assert!(
        approved
            .iter()
            .any(|revision| revision.asset_id == knight.asset_id
                && revision.revision_id == knight.revision_id)
    );
    assert!(
        approved
            .iter()
            .any(|revision| revision.asset_id == independent.asset_id
                && revision.revision_id == independent.revision_id)
    );
    assert_eq!(
        projects
            .reference_preview(project.id, knight.revision_id)
            .unwrap(),
        knight_png
    );
    assert_eq!(wait(&projects, first.id), first);
    assert_eq!(wait(&projects, pose.id), pose);
}

#[test]
fn approved_revision_is_pinned_and_new_candidate_has_independent_lineage() {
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
    fs::write(knight.join("revision.generation.json"), RECORD).unwrap();
    let mut projects = Projects::default();
    let project = projects.open(&folder).unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let artifact = root.path().join("provider");
    fs::create_dir(&artifact).unwrap();
    fs::write(
        artifact.join("image.png"),
        include_bytes!("fixtures/populated-project/assets/knight/source.png"),
    )
    .unwrap();
    fs::write(artifact.join("reference.png"), KNIGHT).unwrap();
    let provider = Arc::new(Provider(artifact, true));
    let input = StartJob {
        project_id: project.id,
        request_id: Uuid::new_v4(),
        prompt: "Raise the sword overhead".into(),
        settings: Some(Default::default()),
        candidate_count: 1,
        reference_revision_id: Some(REVISION.parse().unwrap()),
        references: None,
        edit_revision_id: None,
        ui_kit: None,
        vfx: None,
        tileset: None,
        view: None,
        motion: None,
        style_profile_id: None,
        palette_id: None,
        palette_lock: false,
    };
    let mut invalid = input.clone();
    invalid.reference_revision_id = Some(Uuid::new_v4());
    assert_eq!(
        jobs.start(&projects, invalid, provider.clone()),
        Err(JobError::InvalidRequest)
    );
    assert_eq!(
        projects
            .reference_preview(project.id, REVISION.parse().unwrap())
            .unwrap(),
        KNIGHT
    );
    fs::write(
        knight.join("revision.png"),
        include_bytes!("fixtures/populated-project/assets/knight/source.png"),
    )
    .unwrap();
    assert_eq!(
        projects.reference_preview(project.id, REVISION.parse().unwrap()),
        Err(ProjectError::RecordInvalid)
    );
    assert_eq!(
        jobs.start(&projects, input.clone(), provider.clone()),
        Err(JobError::InvalidRequest)
    );
    assert!(jobs.list(&projects).unwrap().is_empty());
    fs::write(knight.join("revision.png"), KNIGHT).unwrap();
    let job = jobs.start(&projects, input, provider).unwrap();
    let deadline = Instant::now() + Duration::from_secs(5);
    let candidate = loop {
        let current = jobs.list(&projects).unwrap().remove(0);
        assert_eq!(current.id, job.id);
        if current.slots[0].status() == SlotStatus::Succeeded {
            break current.slots[0].attempts[0].candidate.clone().unwrap();
        }
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(10));
    };
    let record: Value =
        serde_json::from_slice(&fs::read(folder.join(candidate.record_path)).unwrap()).unwrap();
    assert_ne!(candidate.source_id.to_string(), SOURCE);
    assert!(record["assetId"].is_null());
    assert!(record["revisionId"].is_null());
    let expected = json!({"role":"reference","assetId":ASSET,"revisionId":REVISION,"sourceId":SOURCE,"sourceVersion":REVISION,"sha256":HASH});
    assert_eq!(record["generation"]["references"], json!([expected]));
    assert_eq!(record["generation"]["sentReferences"], json!([expected]));
    assert_eq!(record["generation"]["usedReferences"], json!([expected]));
    assert_eq!(record["linkedSources"], json!([SOURCE]));
    assert_eq!(
        record["generation"]["observedInputImages"],
        json!([{"sha256": HASH, "matchesSentReference": true}])
    );
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );
    projects.open(&folder).unwrap();
    assert_eq!(
        jobs.list(&projects).unwrap()[0].slots[0].status(),
        SlotStatus::Succeeded
    );
    assert_eq!(fs::read(knight.join("revision.png")).unwrap(), KNIGHT);
    assert_eq!(
        fs::read(knight.join("revision.generation.json")).unwrap(),
        RECORD
    );
}

#[test]
fn object_reference_uses_subject_neutral_generation_and_preserves_reference_evidence() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    let object = folder.join("assets/chest");
    fs::create_dir_all(&object).unwrap();
    fs::write(
        folder.join("gameartcraft.json"),
        include_bytes!("fixtures/approved-knight/gameartcraft.json"),
    )
    .unwrap();
    // Distinct fixture for an object: a small brown chest with a gold latch.
    let image = image::RgbaImage::from_fn(32, 32, |x, y| match (x, y) {
        (14..=17, 14..=17) => image::Rgba([230, 185, 20, 255]),
        (4..=27, 8..=23) => image::Rgba([120, 75, 30, 255]),
        _ => image::Rgba([0, 0, 0, 0]),
    });
    image.save(object.join("revision.png")).unwrap();
    let bytes = fs::read(object.join("revision.png")).unwrap();
    use sha2::{Digest, Sha256};
    let hash = Sha256::digest(&bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<String>();
    let mut revision: Value = serde_json::from_slice(RECORD).unwrap();
    revision["sourcePath"] = json!("assets/chest/revision.png");
    revision["imagePath"] = json!("assets/chest/revision.png");
    revision["sha256"] = json!(hash);
    revision["sourceSha256"] = json!(hash);
    fs::write(
        object.join("revision.generation.json"),
        serde_json::to_vec(&revision).unwrap(),
    )
    .unwrap();
    let mut projects = Projects::default();
    let project = projects.open(&folder).unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let artifact = root.path().join("provider");
    fs::create_dir(&artifact).unwrap();
    fs::write(artifact.join("reference.png"), &bytes).unwrap();
    fs::write(artifact.join("image.png"), KNIGHT).unwrap();
    let accepted = jobs
        .start(
            &projects,
            StartJob {
                project_id: project.id,
                request_id: Uuid::new_v4(),
                prompt: "Show the same chest with its lid open".into(),
                settings: Some(Default::default()),
                candidate_count: 1,
                reference_revision_id: Some(REVISION.parse().unwrap()),
                references: None,
                edit_revision_id: None,
                ui_kit: None,
                vfx: None,
                tileset: None,
                view: None,
                motion: None,
                style_profile_id: None,
                palette_id: None,
                palette_lock: false,
            },
            Arc::new(Provider(artifact.clone(), true)),
        )
        .unwrap();
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));
    let saved = jobs.list(&projects).unwrap().remove(0);
    assert_eq!(saved.id, accepted.id);
    assert_eq!(saved.slots[0].status(), SlotStatus::Succeeded);
    let path = folder.join(
        &saved.slots[0].attempts[0]
            .candidate
            .as_ref()
            .unwrap()
            .record_path,
    );
    let record: Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
    let generation = &record["generation"];
    let prompt = generation["sentSettings"]["prompt"].as_str().unwrap();
    assert!(prompt.contains("Use the attached Reference"));
    assert!(prompt.contains("Show the same chest with its lid open"));
    assert!(!prompt.contains("character"));
    assert_eq!(generation["references"][0]["role"], "reference");
    assert_eq!(generation["usedReferences"], generation["references"]);
    assert_eq!(generation["references"][0]["sha256"], hash);
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );

    // Existing valid historical character records still reconcile without rewriting their identity.
    let mut legacy = record.clone();
    for field in ["references", "sentReferences", "usedReferences"] {
        legacy["generation"][field][0]["role"] = json!("character");
    }
    let legacy_bytes = serde_json::to_vec(&legacy).unwrap();
    fs::write(&path, &legacy_bytes).unwrap();
    projects.open(&folder).unwrap();
    assert_eq!(
        jobs.list(&projects).unwrap()[0].slots[0].status(),
        SlotStatus::Succeeded
    );
    assert_eq!(fs::read(&path).unwrap(), legacy_bytes);
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );

    // A record contradicting its reported evidence is left out at open.
    let result_id: Uuid = record["resultId"].as_str().unwrap().parse().unwrap();
    for observed in [
        Value::Null,
        json!([]),
        json!([{"sha256": hash, "matchesSentReference": false}]),
        json!([{"sha256": HASH, "matchesSentReference": true}]),
    ] {
        let mut contradictory = record.clone();
        contradictory["generation"]["observedInputImages"] = observed;
        fs::write(&path, serde_json::to_vec(&contradictory).unwrap()).unwrap();
        assert_left_out(&mut projects, &folder, result_id);
    }
    for used in [Value::Null, json!([])] {
        let mut contradictory = record.clone();
        contradictory["generation"]["usedReferences"] = used;
        fs::write(&path, serde_json::to_vec(&contradictory).unwrap()).unwrap();
        assert_left_out(&mut projects, &folder, result_id);
    }
    let mut contradictory = record.clone();
    let generation_fields = contradictory["generation"].as_object_mut().unwrap();
    generation_fields.remove("sentReferences");
    generation_fields.remove("observedInputImages");
    fs::write(&path, serde_json::to_vec(&contradictory).unwrap()).unwrap();
    assert_left_out(&mut projects, &folder, result_id);

    fs::write(&path, serde_json::to_vec(&record).unwrap()).unwrap();
    projects.open(&folder).unwrap();

    // A portable record can have valid evidence in isolation, yet contradict the job's text-only intent.
    let text = jobs
        .start(
            &projects,
            StartJob {
                project_id: project.id,
                request_id: Uuid::new_v4(),
                prompt: "A chest".into(),
                candidate_count: 1,
                settings: Some(Default::default()),
                reference_revision_id: None,
                references: None,
                edit_revision_id: None,
                ui_kit: None,
                vfx: None,
                tileset: None,
                view: None,
                motion: None,
                style_profile_id: None,
                palette_id: None,
                palette_lock: false,
            },
            Arc::new(Provider(artifact, false)),
        )
        .unwrap();
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));
    let text_job = jobs
        .list(&projects)
        .unwrap()
        .into_iter()
        .find(|job| job.id == text.id)
        .unwrap();
    let text_path = folder.join(
        &text_job.slots[0].attempts[0]
            .candidate
            .as_ref()
            .unwrap()
            .record_path,
    );
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );
    let mut contradictory: Value = serde_json::from_slice(&fs::read(&text_path).unwrap()).unwrap();
    let mut legacy_text = contradictory.clone();
    let generation_fields = legacy_text["generation"].as_object_mut().unwrap();
    generation_fields.remove("sentReferences");
    generation_fields.remove("observedInputImages");
    let legacy_text_bytes = serde_json::to_vec(&legacy_text).unwrap();
    fs::write(&text_path, &legacy_text_bytes).unwrap();
    projects.open(&folder).unwrap();
    assert_eq!(jobs.list(&projects).unwrap().len(), 2);
    assert_eq!(fs::read(&text_path).unwrap(), legacy_text_bytes);
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );

    for field in [
        "references",
        "sentReferences",
        "usedReferences",
        "observedInputImages",
    ] {
        contradictory["generation"][field] = generation[field].clone();
    }
    fs::write(&text_path, serde_json::to_vec(&contradictory).unwrap()).unwrap();
    projects.open(&folder).unwrap();
    // Only the contradicted attempt closes; the other job keeps its Candidate.
    let recovered = jobs.list(&projects).unwrap();
    assert_eq!(recovered.len(), 2);
    for job in recovered {
        assert_eq!(job.slots[0].attempts[0].artifact_invalid, job.id == text.id);
    }
}

struct FailedStyleProvider;
impl GenerationProvider for FailedStyleProvider {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        if !observe(ProviderEvent::BeforeSubmission) {
            return TerminalOutcome::UsageLimit;
        }
        let prompt = request.provider_prompt();
        assert!(prompt.contains("Warm outlines; strong silhouettes"));
        assert!(prompt.contains("Ember 16"));
        assert_eq!(request.reference.as_ref().unwrap().bytes, KNIGHT);
        TerminalOutcome::Failed
    }
}

#[test]
fn selected_style_profile_is_snapshotted_and_locked_without_leaking_into_off_job() {
    use gameartcraft_core::{
        generation::ArtType,
        styles::{self, GetStyleProfileInput, SavePaletteInput, SaveStyleProfileInput},
    };
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    let knight = folder.join("assets/knight");
    fs::create_dir_all(&knight).unwrap();
    fs::write(knight.join("revision.png"), KNIGHT).unwrap();
    fs::write(knight.join("revision.generation.json"), RECORD).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Forest").unwrap();
    let palette = styles::save_palette(
        &projects,
        SavePaletteInput {
            editing_id: None,
            project_id: project.id,
            name: "Ember 16".into(),
            colors: (0..16).map(|n| format!("#{n:02X}0000")).collect(),
        },
    )
    .unwrap();
    let profile = styles::save_style_profile(
        &projects,
        SaveStyleProfileInput {
            reference_names: None,
            editing_id: None,
            project_id: project.id,
            name: "Alevli".into(),
            rules: "Warm outlines; strong silhouettes".into(),
            art_type: ArtType::PixelArt,
            palette_id: Some(palette.id),
            palette_lock: true,
            reference_revision_id: Some(REVISION.parse().unwrap()),
        },
    )
    .unwrap();
    let artifact = root.path().join("provider");
    fs::create_dir(&artifact).unwrap();
    fs::write(artifact.join("reference.png"), KNIGHT).unwrap();
    let raw =
        image::RgbaImage::from_raw(3, 1, vec![250, 10, 30, 200, 5, 0, 0, 255, 88, 99, 100, 0])
            .unwrap();
    raw.save(artifact.join("image.png")).unwrap();
    let source_bytes = fs::read(artifact.join("image.png")).unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let on: StartJob = serde_json::from_value(json!({
        "projectId":project.id, "requestId":Uuid::new_v4(), "prompt":"Knight",
        "candidateCount":1, "settings":{"artType":"pixelArt","targetSize":{"width":32,"height":32},"grid":"auto","transparentBackground":true},
        "styleProfileId":profile.id
    })).unwrap();
    // Reject invalid/conflicting selections before the provider gets a turn.
    for invalid in [
        StartJob {
            reference_revision_id: Some(REVISION.parse().unwrap()),
            ..on.clone()
        },
        StartJob {
            palette_id: Some(palette.id),
            ..on.clone()
        },
        StartJob {
            style_profile_id: Some(Uuid::new_v4()),
            ..on.clone()
        },
        StartJob {
            settings: Some(gameartcraft_core::generation::GenerationSettings {
                art_type: ArtType::Hd,
                target_size: None,
                grid: gameartcraft_core::generation::Grid::None,
                transparent_background: true,
            }),
            ..on.clone()
        },
    ] {
        assert_eq!(
            jobs.start_with_provider(&projects, invalid, || panic!(
                "Conflicting selection reached provider"
            )),
            Err(JobError::InvalidRequest)
        );
    }
    let on_job = jobs
        .start(&projects, on.clone(), Arc::new(FailedStyleProvider))
        .unwrap();
    let deadline = Instant::now() + Duration::from_secs(5);
    let failed = loop {
        let current = jobs.list(&projects).unwrap().remove(0);
        if current.slots[0].status() == SlotStatus::Failed {
            break current;
        }
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(10));
    };
    assert_eq!(
        failed.art_direction.as_ref().unwrap().profile.as_ref(),
        Some(&profile)
    );
    assert_eq!(
        failed.art_direction.as_ref().unwrap().palette.as_ref(),
        Some(&palette)
    );
    // Repeating the same request ID is idempotent; changing Off/On is not.
    assert_eq!(
        jobs.start_with_provider(&projects, on.clone(), || panic!("Duplicate request")),
        Ok(failed.clone())
    );
    assert_eq!(
        jobs.start_with_provider(
            &projects,
            StartJob {
                motion: None,
                style_profile_id: None,
                ..on.clone()
            },
            || panic!("Changed request")
        ),
        Err(JobError::InvalidRequest)
    );

    // Retry uses the journal snapshot even after the saved records are edited.
    styles::save_palette(
        &projects,
        SavePaletteInput {
            editing_id: Some(palette.id),
            project_id: project.id,
            name: "Revised Ember".into(),
            colors: vec!["#0000FF".into()],
        },
    )
    .unwrap();
    let updated_profile = styles::save_style_profile(
        &projects,
        SaveStyleProfileInput {
            reference_names: None,
            editing_id: Some(profile.id),
            project_id: project.id,
            name: "Revised Alevli".into(),
            rules: "Cool outlines".into(),
            art_type: profile.art_type,
            palette_id: Some(palette.id),
            palette_lock: true,
            reference_revision_id: None,
        },
    )
    .unwrap();
    let profile_file = folder.join("style-profile.json");
    let palette_file = folder.join("palettes").join(format!("{}.json", palette.id));
    let profile_bytes = fs::read(&profile_file).unwrap();
    let palette_bytes = fs::read(&palette_file).unwrap();
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );
    projects.open(&folder).unwrap();
    jobs.retry(
        &projects,
        gameartcraft_core::jobs::RetrySlot {
            project_id: project.id,
            job_id: on_job.id,
            slot_id: failed.slots[0].id,
            attempt_id: failed.slots[0].attempts[0].id,
        },
        Arc::new(Provider(artifact.clone(), true)),
    )
    .unwrap();
    let deadline = Instant::now() + Duration::from_secs(5);
    loop {
        let current = jobs.list(&projects).unwrap().remove(0);
        if current.slots[0].status() == SlotStatus::Succeeded {
            break;
        }
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(10));
    }
    let off: StartJob = serde_json::from_value(json!({
        "projectId":project.id, "requestId":Uuid::new_v4(), "prompt":"Forest guardian",
        "candidateCount":1, "settings":{"artType":"hd","targetSize":null,"grid":"none","transparentBackground":false}
    })).unwrap();
    let independent_palette = styles::save_palette(
        &projects,
        SavePaletteInput {
            editing_id: None,
            project_id: project.id,
            name: "Independent blue".into(),
            colors: vec!["#0000FF".into()],
        },
    )
    .unwrap();
    let independent = StartJob {
        request_id: Uuid::new_v4(),
        prompt: "Independent pose".into(),
        reference_revision_id: Some(REVISION.parse().unwrap()),
        palette_id: Some(independent_palette.id),
        palette_lock: true,
        ..off.clone()
    };
    let off_job = jobs
        .start(&projects, off, Arc::new(Provider(artifact.clone(), false)))
        .unwrap();
    let independent_job = jobs
        .start(&projects, independent, Arc::new(Provider(artifact, true)))
        .unwrap();
    let deadline = Instant::now() + Duration::from_secs(5);
    let completed = loop {
        let jobs = jobs.list(&projects).unwrap();
        if jobs
            .iter()
            .all(|job| job.slots[0].status() == SlotStatus::Succeeded)
        {
            break jobs;
        }
        assert!(Instant::now() < deadline, "{jobs:?}");
        thread::sleep(Duration::from_millis(10));
    };
    let candidate = |id| {
        completed.iter().find(|job| job.id == id).unwrap().slots[0]
            .attempts
            .last()
            .unwrap()
            .candidate
            .as_ref()
            .unwrap()
    };
    let read = |id| -> Value {
        serde_json::from_slice(&fs::read(folder.join(&candidate(id).record_path)).unwrap()).unwrap()
    };
    let on_record = read(on_job.id);
    let off_record = read(off_job.id);
    assert!(
        on_record["generation"]["sentSettings"]["prompt"]
            .as_str()
            .unwrap()
            .contains(&profile.rules)
    );
    assert_eq!(
        on_record["generation"]["requestedSettings"]["palette"]["id"],
        json!(palette.id)
    );
    assert_eq!(
        on_record["generation"]["requestedSettings"]["paletteLock"],
        true
    );
    assert_eq!(
        on_record["generation"]["sentReferences"][0]["revisionId"],
        REVISION
    );
    assert_eq!(
        fs::read(folder.join(on_record["sourcePath"].as_str().unwrap())).unwrap(),
        source_bytes
    );
    assert_ne!(on_record["sourcePath"], on_record["imagePath"]);
    assert_eq!(
        image::open(folder.join(&candidate(on_job.id).image_path))
            .unwrap()
            .to_rgba8()
            .as_raw(),
        &[15, 0, 0, 200, 5, 0, 0, 255, 88, 99, 100, 0]
    );
    let off_prompt = off_record["generation"]["sentSettings"]["prompt"]
        .as_str()
        .unwrap();
    assert!(off_prompt.contains("Create HD artwork"));
    assert!(
        !off_prompt.contains("Warm outlines")
            && !off_prompt.contains("Ember")
            && !off_prompt.contains("Alevli")
    );
    assert_eq!(off_record["generation"]["sentReferences"], json!([]));
    assert!(off_record["generation"]["requestedSettings"]["palette"].is_null());
    assert_eq!(
        fs::read(folder.join(&candidate(off_job.id).image_path)).unwrap(),
        source_bytes
    );
    let independent_record = read(independent_job.id);
    let independent_prompt = independent_record["generation"]["sentSettings"]["prompt"]
        .as_str()
        .unwrap();
    assert!(
        independent_prompt.contains("Independent blue")
            && independent_prompt.contains("Create HD artwork")
    );
    assert!(
        !independent_prompt.contains("Warm outlines") && !independent_prompt.contains("Ember 16")
    );
    assert_eq!(
        independent_record["generation"]["sentReferences"][0]["revisionId"],
        REVISION
    );
    assert!(independent_record["generation"]["requestedSettings"]["styleProfile"].is_null());
    assert_eq!(
        image::open(folder.join(&candidate(independent_job.id).image_path))
            .unwrap()
            .to_rgba8()
            .as_raw(),
        &[0, 0, 255, 200, 0, 0, 255, 255, 88, 99, 100, 0]
    );
    assert_eq!(fs::read(&profile_file).unwrap(), profile_bytes);
    assert_eq!(fs::read(&palette_file).unwrap(), palette_bytes);
    assert_eq!(
        styles::get_style_profile(
            &projects,
            GetStyleProfileInput {
                project_id: project.id
            }
        )
        .unwrap(),
        Some(updated_profile)
    );
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );
    projects.open(&folder).unwrap();
    assert_eq!(jobs.list(&projects).unwrap(), completed);
    // A valid PNG with a matching rewritten hash must still satisfy the
    // recorded palette. Preview and strict Project recovery both reject it.
    use sha2::{Digest, Sha256};
    let locked = candidate(on_job.id);
    // A delayed preview owns the folder until it releases its cancellation lease.
    let preview = jobs
        .prepare_preview(
            &projects,
            &project.id.to_string(),
            &on_job.id.to_string(),
            &locked.result_id.to_string(),
        )
        .unwrap();
    projects.close();
    assert_eq!(projects.open(&folder), Err(ProjectError::OwnershipBlocked));
    assert_eq!(preview.run(), Err(JobError::ProjectRequired));
    projects.open(&folder).unwrap();
    assert!(
        jobs.preview(
            &projects,
            &project.id.to_string(),
            &on_job.id.to_string(),
            &locked.result_id.to_string(),
        )
        .is_ok()
    );
    let result_path = folder.join(&locked.image_path);
    let record_path = folder.join(&locked.record_path);
    let result_bytes = fs::read(&result_path).unwrap();
    let record_bytes = fs::read(&record_path).unwrap();
    let mut wrong_palette = on_record.clone();
    wrong_palette["generation"]["requestedSettings"]["palette"]["colors"] = json!(["#FFFFFF"]);
    fs::write(
        &record_path,
        serde_json::to_vec_pretty(&wrong_palette).unwrap(),
    )
    .unwrap();
    assert_eq!(
        jobs.preview(
            &projects,
            &project.id.to_string(),
            &on_job.id.to_string(),
            &locked.result_id.to_string()
        ),
        Err(JobError::ArtifactUnavailable)
    );
    projects.close();
    assert_left_out(&mut projects, &folder, locked.result_id);
    fs::write(&record_path, &record_bytes).unwrap();
    fs::write(&result_path, &source_bytes).unwrap();
    let mut wrong_pixels = on_record.clone();
    wrong_pixels["sha256"] = json!(
        Sha256::digest(&source_bytes)
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect::<String>()
    );
    fs::write(
        &record_path,
        serde_json::to_vec_pretty(&wrong_pixels).unwrap(),
    )
    .unwrap();
    assert_left_out(&mut projects, &folder, locked.result_id);
    fs::write(&result_path, result_bytes).unwrap();
    fs::write(&record_path, record_bytes).unwrap();
    projects.open(&folder).unwrap();
    assert_eq!(jobs.list(&projects).unwrap(), completed);
    // Existing locked v1 records without a preparation field are verified
    // from their original recipe; reopening never rewrites those records.
    let mut legacy = on_record.clone();
    legacy["generation"]
        .as_object_mut()
        .unwrap()
        .remove("preparation");
    let legacy_bytes = serde_json::to_vec_pretty(&legacy).unwrap();
    fs::write(&record_path, &legacy_bytes).unwrap();
    projects.close();
    projects.open(&folder).unwrap();
    assert_eq!(jobs.list(&projects).unwrap(), completed);
    assert_eq!(fs::read(&record_path).unwrap(), legacy_bytes);
    fs::write(&record_path, serde_json::to_vec_pretty(&on_record).unwrap()).unwrap();

    // A crash in the brief overlap between committing the prepared record and
    // removing the provisional record must not expose a second Candidate.
    let mut pending = on_record.clone();
    pending["resultId"] = json!(Uuid::new_v4());
    pending["imagePath"] = pending["sourcePath"].clone();
    pending["sha256"] = pending["sourceSha256"].clone();
    pending["generation"]["preparation"] = json!("pending");
    pending["generation"]["turnStatus"] = json!("pending");
    pending["generation"]
        .as_object_mut()
        .unwrap()
        .remove("paletteLockAlgorithmVersion");
    let pending_path = result_path.with_file_name("source.generation.json");
    let pending_bytes = serde_json::to_vec_pretty(&pending).unwrap();
    fs::write(&pending_path, &pending_bytes).unwrap();
    projects.close();
    let reopened = projects.open(&folder).unwrap();
    assert_eq!(reopened.generation_records.len(), 4); // approved Revision + On, Off, independent
    assert_eq!(jobs.list(&projects).unwrap(), completed);
    assert_eq!(fs::read(&pending_path).unwrap(), pending_bytes);
    fs::remove_file(&pending_path).unwrap();

    // Recovery enforces the same independently selected Reference/Palette
    // conflicts as admission, even when the effective snapshot itself matches.
    projects.close();
    let journal = rusqlite::Connection::open(root.path().join("jobs.sqlite3")).unwrap();
    let snapshot =
        serde_json::to_string(completed.iter().find(|job| job.id == on_job.id).unwrap()).unwrap();
    for (key, value) in [
        ("referenceRevisionId", json!(REVISION)),
        ("paletteId", json!(palette.id)),
    ] {
        let mut conflicting: Value = serde_json::from_str(&snapshot).unwrap();
        conflicting["request"][key] = value;
        journal
            .execute(
                "UPDATE jobs SET snapshot = ?1 WHERE job_id = ?2",
                [
                    serde_json::to_string(&conflicting).unwrap(),
                    on_job.id.to_string(),
                ],
            )
            .unwrap();
        projects.open(&folder).unwrap();
        let others: Vec<_> = completed
            .iter()
            .filter(|job| job.id != on_job.id)
            .cloned()
            .collect();
        assert_eq!(jobs.list(&projects).unwrap(), others);
        assert_eq!(
            jobs.journal_status(&projects, project.id),
            Ok(JournalStatus::Available {
                damaged_job_ids: vec![on_job.id.to_string()]
            })
        );
        projects.close();
    }
    journal
        .execute(
            "UPDATE jobs SET snapshot = ?1 WHERE job_id = ?2",
            [snapshot, on_job.id.to_string()],
        )
        .unwrap();
    projects.open(&folder).unwrap();
    assert_eq!(jobs.list(&projects).unwrap(), completed);

    assert_eq!(fs::read(knight.join("revision.png")).unwrap(), KNIGHT);
    assert_eq!(
        fs::read(knight.join("revision.generation.json")).unwrap(),
        RECORD
    );
}

#[test]
fn verified_source_survives_palette_preparation_budget_failure() {
    assert_preparation_failure_preserves_source(false);
}

#[test]
fn verified_source_survives_cancellation_at_image_completion() {
    assert_preparation_failure_preserves_source(true);
}

struct CancelAtImageCompletionProvider(PathBuf);
impl GenerationProvider for CancelAtImageCompletionProvider {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        Provider(self.0.clone(), false).generate(request, &mut |event| {
            if matches!(event, ProviderEvent::ImageCompleted { .. }) {
                request.cancellation.cancel();
            }
            observe(event)
        });
        TerminalOutcome::Cancelled
    }
}

fn assert_preparation_failure_preserves_source(cancel: bool) {
    use gameartcraft_core::styles::{self, SavePaletteInput};
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Forest").unwrap();
    let palette = styles::save_palette(
        &projects,
        SavePaletteInput {
            editing_id: None,
            project_id: project.id,
            name: "Large palette".into(),
            colors: (0..256).map(|n| format!("#{n:02X}0000")).collect(),
        },
    )
    .unwrap();
    let artifact = root.path().join("provider");
    fs::create_dir(&artifact).unwrap();
    let (width, height) = if cancel { (2, 2) } else { (1025, 1024) };
    image::RgbaImage::new(width, height)
        .save(artifact.join("image.png"))
        .unwrap();
    let bytes = fs::read(artifact.join("image.png")).unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let provider: Arc<dyn GenerationProvider> = if cancel {
        Arc::new(CancelAtImageCompletionProvider(artifact))
    } else {
        Arc::new(Provider(artifact, false))
    };
    let job = jobs
        .start(
            &projects,
            StartJob {
                project_id: project.id,
                request_id: Uuid::new_v4(),
                prompt: "Knight".into(),
                candidate_count: 1,
                settings: Some(Default::default()),
                reference_revision_id: None,
                references: None,
                edit_revision_id: None,
                ui_kit: None,
                vfx: None,
                tileset: None,
                view: None,
                motion: None,
                style_profile_id: None,
                palette_id: Some(palette.id),
                palette_lock: true,
            },
            provider,
        )
        .unwrap();
    let deadline = Instant::now() + Duration::from_secs(10);
    let current = loop {
        let current = jobs.list(&projects).unwrap().remove(0);
        if current.slots[0]
            .attempts
            .last()
            .is_some_and(|a| a.terminal.is_some())
        {
            break current;
        }
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(10));
    };
    let attempt = &current.slots[0].attempts[0];
    assert_eq!(
        attempt.terminal,
        Some(if cancel {
            TerminalOutcome::Cancelled
        } else {
            TerminalOutcome::Completed
        })
    );
    assert!(!attempt.artifact_invalid);
    let source = attempt
        .candidate
        .as_ref()
        .expect("verified Source retained");
    assert_eq!(fs::read(folder.join(&source.image_path)).unwrap(), bytes);
    assert_eq!(current.view().verified_count, 0);
    assert_eq!(current.slots[0].status(), SlotStatus::PreparationFailed);
    assert!(!current.slots[0].retry_eligible());
    let record: Value =
        serde_json::from_slice(&fs::read(folder.join(&source.record_path)).unwrap()).unwrap();
    assert_eq!(
        record["generation"]["preparation"],
        if cancel {
            "cancelled"
        } else {
            "processingLimit"
        }
    );
    assert_eq!(
        record["generation"]["turnStatus"],
        if cancel { "cancelled" } else { "completed" }
    );
    assert!(record["generation"]["paletteLockAlgorithmVersion"].is_null());
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );
    projects.open(&folder).unwrap();
    let recovered = jobs.list(&projects).unwrap().remove(0);
    assert_eq!(recovered.id, job.id);
    assert_eq!(recovered, current);
    assert_eq!(
        jobs.retry_with_provider(
            &projects,
            gameartcraft_core::jobs::RetrySlot {
                project_id: project.id,
                job_id: job.id,
                slot_id: current.slots[0].id,
                attempt_id: attempt.id
            },
            || panic!("local failure must not reach provider")
        ),
        Err(JobError::RetryNotEligible)
    );
}

#[test]
fn oversized_effective_profile_is_rejected_before_provider_admission() {
    use gameartcraft_core::{generation::ArtType, styles::StyleProfile};
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Forest").unwrap();
    // Simulate a v1 profile saved before the creation budget was enforced.
    let profile = StyleProfile {
        reference_names: Default::default(),
        id: Uuid::new_v4(),
        name: "Large profile".into(),
        rules: "x".repeat(5 * 1024 * 1024),
        art_type: ArtType::PixelArt,
        palette_id: None,
        palette_lock: false,
        reference: None,
    };
    fs::write(
        folder.join("style-profile.json"),
        serde_json::to_vec_pretty(&json!({"schemaVersion": 1, "styleProfile": profile})).unwrap(),
    )
    .unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let input: StartJob = serde_json::from_value(json!({
        "projectId":project.id, "requestId":Uuid::new_v4(), "prompt":"Knight",
        "candidateCount":1, "settings":{"artType":"pixelArt","targetSize":{"width":32,"height":32},"grid":"auto","transparentBackground":true},
        "styleProfileId":profile.id
    })).unwrap();
    assert_eq!(
        jobs.start_with_provider(&projects, input, || panic!(
            "oversized profile reached provider"
        )),
        Err(JobError::InputTooLarge)
    );
    assert!(jobs.list(&projects).unwrap().is_empty());
}

/// The open succeeds and leaves only the damaged result out of the Project.
fn assert_left_out(projects: &mut Projects, folder: &std::path::Path, result_id: Uuid) {
    let project = projects.open(folder).unwrap();
    projects.close();
    assert!(
        project
            .damaged_records
            .iter()
            .any(|record| record.result_id == Some(result_id)),
        "{:?}",
        project.damaged_records
    );
    assert!(
        project
            .generation_records
            .iter()
            .all(|entry| entry.result_id != result_id)
    );
}

#[test]
fn an_edit_takes_the_rules_of_a_style_profile_and_leaves_its_picture() {
    use gameartcraft_core::{
        generation::ArtType,
        styles::{self, SaveStyleProfileInput},
    };
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    let style_revision = Uuid::new_v4();
    for (name, revision) in [
        ("knight", REVISION.parse().unwrap()),
        ("banner", style_revision),
    ] {
        let asset = folder.join("assets").join(name);
        fs::create_dir_all(&asset).unwrap();
        fs::write(asset.join("revision.png"), KNIGHT).unwrap();
        let mut record = String::from_utf8(RECORD.to_vec()).unwrap();
        if name != "knight" {
            record = record
                .replace("assets/knight", "assets/banner")
                .replace(REVISION, &revision.to_string())
                .replace(ASSET, &Uuid::new_v4().to_string())
                .replace(SOURCE, &Uuid::new_v4().to_string())
                .replace(
                    "c44f290b-d0ab-492a-a2fa-1153cc773bcf",
                    &Uuid::new_v4().to_string(),
                );
        }
        fs::write(asset.join("revision.generation.json"), record).unwrap();
    }
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Forest").unwrap();
    let profile = styles::save_style_profile(
        &projects,
        SaveStyleProfileInput {
            reference_names: None,
            editing_id: None,
            project_id: project.id,
            name: "Alevli".into(),
            rules: "Warm outlines".into(),
            art_type: ArtType::PixelArt,
            palette_id: None,
            palette_lock: false,
            reference_revision_id: Some(style_revision),
        },
    )
    .unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let edit: StartJob = serde_json::from_value(json!({
        "projectId":project.id, "requestId":Uuid::new_v4(), "prompt":"Blue cloak",
        "candidateCount":1, "settings":{"artType":"pixelArt","targetSize":{"width":32,"height":32},"grid":"auto","transparentBackground":true},
        "styleProfileId":profile.id, "editRevisionId":REVISION
    }))
    .unwrap();
    let job = jobs
        .start(&projects, edit, Arc::new(FailedStyleProvider))
        .unwrap();
    assert_eq!(
        job.reference.unwrap().revision_id,
        REVISION.parse::<Uuid>().unwrap()
    );
    assert_eq!(job.art_direction.unwrap().profile, Some(profile));
}
