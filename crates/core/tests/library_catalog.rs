#![cfg(any(unix, windows))]

use gameartcraft_core::{
    assets::{self, ApprovalInput, ProjectAssetsInput},
    library::{
        GalleryArtifactInput, GalleryError, GalleryFilter, GalleryListInput, GalleryPreviewInput,
        Library,
    },
    projects::{DamageReason, Projects},
};
use std::{fs, path::Path, time::Instant};
use uuid::Uuid;

const SAVED_AI: Uuid = Uuid::from_u128(0x33333333_3333_4333_8333_333333333333);
const SAVED_LOCAL: Uuid = Uuid::from_u128(0x77777777_7777_4777_8777_777777777777);

// cargo test --release --locked -p gameartcraft-core --test library_catalog \
//   benchmark_library_catalog -- --ignored --nocapture
#[test]
#[ignore = "Library performance benchmark"]
fn benchmark_library_catalog() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let png = root.path().join("source.png");
    fs::write(
        &png,
        include_bytes!("fixtures/populated-project/assets/knight/source.png"),
    )
    .unwrap();
    let mut projects = Projects::default();
    let project_id = projects.create(&folder, "Catalog benchmark").unwrap().id;
    let input = ProjectAssetsInput { project_id };
    let source = assets::import_png(&projects, input, &png).unwrap();
    let approval = assets::approve(
        &projects,
        ApprovalInput {
            project_id,
            result_id: source.result_id,
            expected_sha256: source.sha256.clone(),
            correction_parent: None,
            name: Some("Knight 000".into()),
            tags: vec![],
            operation_id: None,
            prepared: None,
        },
    )
    .unwrap();
    let original_ids = [
        source.result_id,
        source.source_id,
        approval.revision.result_id,
        approval.asset_id,
        approval.revision_id,
    ]
    .map(|id| id.to_string());
    let records = [&source, &approval.revision].map(|result| {
        (
            result.record_path.to_str().unwrap(),
            result.image_path.to_str().unwrap(),
            fs::read_to_string(folder.join(&result.record_path)).unwrap(),
        )
    });
    // Clone a valid import and first Revision with distinct IDs and paths.
    for number in 1..500 {
        let ids = original_ids
            .each_ref()
            .map(|old| (old, Uuid::new_v4().to_string()));
        let replace_ids = |text: &str| {
            ids.iter().fold(text.to_owned(), |text, (old, new)| {
                text.replace(old.as_str(), new)
            })
        };
        for (path, image, record) in &records {
            let path = folder.join(replace_ids(path));
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::copy(&png, folder.join(replace_ids(image))).unwrap();
            fs::write(
                path,
                replace_ids(record).replace("Knight 000", &format!("Knight {number:03}")),
            )
            .unwrap();
        }
    }
    let mut open_ms = Vec::new();
    let mut cold_ms = Vec::new();
    let mut search_ms = Vec::new();
    for run in 0..5 {
        projects.close();
        let start = Instant::now();
        let project = projects.open(&folder).unwrap();
        open_ms.push(start.elapsed().as_secs_f64() * 1000.0);
        assert_eq!(project.generation_records.len(), 1_000);
        assert!(project.damaged_records.is_empty());
        let library = Library::new(&root.path().join(format!("device-{run}")));
        let start = Instant::now();
        let needs_rebuild = library
            .prepare(&projects, project_id)
            .unwrap()
            .catalog_needs_rebuild(&library)
            .unwrap();
        let gallery = library.list(&projects, input).unwrap();
        cold_ms.push(start.elapsed().as_secs_f64() * 1000.0);
        assert!(needs_rebuild);
        assert_eq!(gallery.approved.len(), 500);

        let searches: Vec<_> = (0..10)
            .map(|number| GalleryListInput {
                project_id,
                filter: Some(GalleryFilter {
                    text: Some(format!("knight {number:03}")),
                    tag: None,
                }),
            })
            .collect();
        let start = Instant::now();
        for search in searches {
            assert_eq!(
                library
                    .browse(&projects, search)
                    .unwrap()
                    .matched_results
                    .unwrap()
                    .len(),
                1
            );
        }
        search_ms.push(start.elapsed().as_secs_f64() * 1000.0);
    }
    open_ms.sort_by(f64::total_cmp);
    cold_ms.sort_by(f64::total_cmp);
    search_ms.sort_by(f64::total_cmp);
    println!(
        "500 assets, median of 5 runs (ms): project open {:.2}, cold Library {:.2}, 10 searches {:.2}",
        open_ms[2], cold_ms[2], search_ms[2]
    );
    println!(
        "Open samples: {open_ms:.2?}; cold Library samples: {cold_ms:.2?}; search samples: {search_ms:.2?}"
    );
    assert!(open_ms[2] < 10_000.0, "500-asset recovery exceeded 10 s");
    assert!(
        search_ms[2] < 750.0,
        "500-asset search batch exceeded 750 ms: {:.2} ms",
        search_ms[2]
    );
}

fn copy_knight_project(folder: &Path) {
    let fixture = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/populated-project");
    fs::create_dir_all(folder.join("assets/knight")).unwrap();
    fs::copy(
        fixture.join("gameartcraft.json"),
        folder.join("gameartcraft.json"),
    )
    .unwrap();
    for name in [
        "source.png",
        "source.generation.json",
        "candidate.png",
        "candidate.generation.json",
    ] {
        let relative = Path::new("assets/knight").join(name);
        fs::copy(fixture.join(&relative), folder.join(relative)).unwrap();
    }
}

#[test]
fn reuses_the_catalog_until_a_saved_record_changes() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    let device = root.path().join("device");
    copy_knight_project(&folder);
    let mut projects = Projects::default();
    let project_id = projects.open(&folder).unwrap().id;
    let library = Library::new(&device);
    let input = ProjectAssetsInput { project_id };
    let before = library.list(&projects, input).unwrap();
    let observer =
        rusqlite::Connection::open(device.join(format!("catalog/{project_id}.sqlite3"))).unwrap();
    let catalog_version = || {
        observer
            .pragma_query_value(None, "data_version", |row| row.get::<_, u32>(0))
            .unwrap()
    };
    let search = |text: &str| {
        library
            .browse(
                &projects,
                GalleryListInput {
                    project_id,
                    filter: Some(GalleryFilter {
                        text: Some(text.into()),
                        tag: None,
                    }),
                },
            )
            .unwrap()
            .matched_results
            .unwrap()
    };

    let version = catalog_version();
    assert_eq!(search("tiny knight icon"), [SAVED_LOCAL, SAVED_AI]);
    assert_eq!(catalog_version(), version);
    let new_library = Library::new(&device);
    assert_eq!(new_library.list(&projects, input).unwrap(), before);
    assert_eq!(catalog_version(), version);

    let record = folder.join("assets/knight/source.generation.json");
    let original = fs::read_to_string(&record).unwrap();
    let changed = original.replace("tiny knight icon", "tiny dragon icon");
    assert_eq!(original.len(), changed.len());
    fs::write(&record, changed).unwrap();
    assert_eq!(search("tiny dragon icon"), [SAVED_LOCAL, SAVED_AI]);
    assert!(search("tiny knight icon").is_empty());
    assert_ne!(catalog_version(), version);

    fs::remove_file(&record).unwrap();
    assert!(search("tiny dragon icon").is_empty());
    fs::write(record, original).unwrap();
    assert_eq!(search("tiny knight icon"), [SAVED_LOCAL, SAVED_AI]);
}

#[test]
fn rebuilds_approved_and_pending_results_after_moving_the_project_without_a_journal() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    let app_data = root.path().join("device");
    copy_knight_project(&folder);
    let mut projects = Projects::default();
    let project = projects.open(&folder).unwrap();
    let input = ProjectAssetsInput {
        project_id: project.id,
    };
    let library = Library::new(&app_data);
    let pending =
        assets::import_png(&projects, input, &folder.join("assets/knight/source.png")).unwrap();
    let knight = assets::import_png(
        &projects,
        input,
        &folder.join("assets/knight/candidate.png"),
    )
    .unwrap();
    let approval = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: knight.result_id,
            expected_sha256: knight.sha256,
            correction_parent: None,
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
            prepared: None,
        },
    )
    .unwrap();
    let before = library.list(&projects, input).unwrap();
    assert_eq!(before.approved.len(), 1);
    assert_eq!(before.approved[0].result_id, approval.revision.result_id);
    assert_eq!(
        before
            .candidates
            .iter()
            .map(|item| item.result.result_id)
            .collect::<Vec<_>>(),
        [pending.result_id, SAVED_LOCAL, SAVED_AI]
    );
    assert!(before.previous.is_empty());
    assert_eq!(
        before
            .imports
            .iter()
            .map(|import| import.result.result_id)
            .collect::<Vec<_>>(),
        [knight.result_id, pending.result_id]
    );
    let matches = |text: &str| {
        library
            .browse(
                &projects,
                GalleryListInput {
                    project_id: project.id,
                    filter: Some(GalleryFilter {
                        text: Some(text.into()),
                        tag: None,
                    }),
                },
            )
            .unwrap()
            .matched_results
            .unwrap()
    };
    assert_eq!(matches("tEST asset"), [approval.revision.result_id]);
    assert_eq!(matches("LOCAl Candidate 7777"), [SAVED_LOCAL]);
    assert_eq!(matches("assets/knight/source.png"), [SAVED_AI]);
    #[cfg(windows)]
    assert_eq!(matches(r"assets\knight\source.png"), [SAVED_AI]);
    assert_eq!(
        matches(&format!("Source {}", &knight.result_id.to_string()[..8])),
        [knight.result_id]
    );
    assert_eq!(matches(&pending.result_id.to_string()), [pending.result_id]);

    projects.close();
    fs::remove_dir_all(app_data.join("catalog")).unwrap();
    let moved = root.path().join("moved");
    fs::rename(&folder, &moved).unwrap();
    projects.open(&moved).unwrap();
    let rebuilt = library.list(&projects, input).unwrap();
    assert_eq!(rebuilt, before);
    for result in rebuilt
        .candidates
        .iter()
        .map(|item| &item.result)
        .chain([&approval.revision])
    {
        let preview = library
            .preview(
                &projects,
                GalleryPreviewInput {
                    project_id: project.id,
                    result_id: result.result_id,
                },
            )
            .unwrap();
        let image = image::load_from_memory(&preview).unwrap();
        assert_eq!(
            (image.width(), image.height()),
            (result.width, result.height)
        );
        assert!(moved.join(&result.record_path).is_file());
    }
}

#[test]
fn isolates_missing_media_in_the_gallery_and_leaves_it_out_on_reopen() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    copy_knight_project(&folder);
    let mut projects = Projects::default();
    let project = projects.open(&folder).unwrap();
    let input = ProjectAssetsInput {
        project_id: project.id,
    };
    let app_data = root.path().join("device");
    let library = Library::new(&app_data);
    let original = library.list(&projects, input).unwrap();
    let preview_input = GalleryPreviewInput {
        project_id: project.id,
        result_id: SAVED_LOCAL,
    };
    let preview = library.preview(&projects, preview_input).unwrap();
    let cache = app_data.join("catalog/thumbnails");
    let entry = fs::read_dir(&cache)
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .find(|path| path.extension().is_some_and(|ext| ext == "bin"))
        .unwrap();
    let stored = fs::read(&entry).unwrap();
    assert!(stored.ends_with(&preview));
    let reopened_cache = Library::new(&app_data);
    assert_eq!(
        reopened_cache.preview(&projects, preview_input).unwrap(),
        preview
    );
    fs::write(&entry, b"interrupted thumbnail").unwrap();
    assert_eq!(
        reopened_cache.preview(&projects, preview_input).unwrap(),
        preview
    );
    assert_eq!(fs::read(&entry).unwrap(), stored);

    fs::remove_file(folder.join("assets/knight/candidate.png")).unwrap();
    assert_eq!(library.list(&projects, input).unwrap(), original);
    assert_eq!(
        library.preview(
            &projects,
            GalleryPreviewInput {
                project_id: project.id,
                result_id: SAVED_LOCAL,
            }
        ),
        Err(GalleryError::MediaMissing)
    );
    assert!(
        library
            .preview(
                &projects,
                GalleryPreviewInput {
                    project_id: project.id,
                    result_id: SAVED_AI,
                }
            )
            .is_ok()
    );
    projects.close();
    // Reopening leaves the result without media out instead of failing.
    let reopened = projects.open(&folder).unwrap();
    assert_eq!(
        reopened
            .damaged_records
            .iter()
            .map(|record| (record.result_id, record.reason))
            .collect::<Vec<_>>(),
        vec![(Some(SAVED_LOCAL), DamageReason::MissingImage)]
    );
    let gallery = library.list(&projects, input).unwrap();
    let ids = |gallery: &gameartcraft_core::library::Gallery| {
        gallery
            .candidates
            .iter()
            .map(|candidate| candidate.result.result_id)
            .collect::<Vec<_>>()
    };
    let mut expected = ids(&original);
    expected.retain(|id| *id != SAVED_LOCAL);
    assert_eq!(ids(&gallery), expected);
    assert_eq!(gallery.approved, original.approved);
}

#[test]
fn round_trips_the_shared_gallery_contract() {
    let fixture: serde_json::Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/library.json"
    ))
    .unwrap();
    let input: ProjectAssetsInput = serde_json::from_value(fixture["input"].clone()).unwrap();
    assert_eq!(serde_json::to_value(input).unwrap(), fixture["input"]);
    let preview_input: GalleryPreviewInput =
        serde_json::from_value(fixture["previewInput"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(preview_input).unwrap(),
        fixture["previewInput"]
    );
    let source_input: GalleryArtifactInput =
        serde_json::from_value(fixture["sourcePreviewInput"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(source_input).unwrap(),
        fixture["sourcePreviewInput"]
    );
    let mut invalid = fixture["sourcePreviewInput"].clone();
    invalid["path"] = serde_json::json!("/tmp/knight.png");
    assert!(serde_json::from_value::<GalleryArtifactInput>(invalid).is_err());
    let gallery: gameartcraft_core::library::Gallery =
        serde_json::from_value(fixture["gallery"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(Ok::<_, GalleryError>(gallery)).unwrap(),
        serde_json::json!({ "Ok": fixture["gallery"] })
    );
    for error in fixture["errors"].as_array().unwrap() {
        let code: GalleryError = serde_json::from_value(error.clone()).unwrap();
        assert_eq!(
            serde_json::to_value(Err::<(), _>(code)).unwrap(),
            serde_json::json!({ "Err": error })
        );
    }
}

#[test]
fn approval_consumes_only_its_preparations_and_keeps_previous_revisions_browsable() {
    use gameartcraft_core::{
        editing::{self, ApplyIntegerScaleInput, ApplyPixelGridInput, GridFit},
        generation::TargetSize,
    };

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("knight.png");
    fs::write(&external, include_bytes!("fixtures/pixel-grid-soft.png")).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Knight").unwrap();
    let input = ProjectAssetsInput {
        project_id: project.id,
    };
    let library = Library::new(&root.path().join("device"));
    let source = assets::import_png(&projects, input, &external).unwrap();
    let grid = ApplyPixelGridInput {
        sampling: None,
        guide_revision_id: None,
        colors: None,
        trim: false,
        project_id: project.id,
        result_id: source.result_id,
        target_size: TargetSize {
            width: 32,
            height: 32,
        },
        manual_grid: None,
        fit: GridFit::Pad,
        palette_id: None,
        alpha_threshold: None,
    };
    let alternate = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            target_size: TargetSize {
                width: 16,
                height: 16,
            },
            ..grid
        },
    )
    .unwrap()
    .candidate;
    let prepared = editing::apply_pixel_grid(&projects, grid)
        .unwrap()
        .candidate;
    let enlarged = editing::apply_integer_scale(
        &projects,
        ApplyIntegerScaleInput {
            project_id: project.id,
            result_id: prepared.result_id,
            factor: 2,
        },
    )
    .unwrap()
    .candidate;
    let approve = |projects: &Projects, result: &assets::Candidate, correction_parent| {
        assets::approve(
            projects,
            ApprovalInput {
                name: Some("Test Asset".into()),
                tags: vec![],
                operation_id: None,
                project_id: project.id,
                result_id: result.result_id,
                expected_sha256: result.sha256.clone(),
                correction_parent,
                prepared: None,
            },
        )
        .unwrap()
    };
    let original = approve(&projects, &enlarged, None);
    let tag = "Knight".to_owned();
    library
        .save_asset_tags(
            &projects,
            gameartcraft_core::library::SaveAssetTagsInput {
                project_id: input.project_id,
                asset_id: original.asset_id,
                tags: vec![tag.clone()],
            },
        )
        .unwrap();
    let gallery = library.list(&projects, input).unwrap();
    assert_eq!(gallery.candidates.len(), 1);
    assert_eq!(gallery.candidates[0].result, alternate);
    assert_eq!(
        gallery.candidates[0].parent_result_id,
        Some(source.result_id)
    );
    assert_eq!(
        gallery.candidates[0].operation,
        Some(gameartcraft_core::library::CandidateOperation::PixelGrid)
    );
    assert_eq!(gallery.imports.len(), 1);
    assert_eq!(gallery.imports[0].result, source);

    let correction = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            result_id: original.revision.result_id,
            ..grid
        },
    )
    .unwrap()
    .candidate;
    let corrected = approve(
        &projects,
        &correction,
        gallery.approved[0].approved_revision.clone(),
    );
    projects.close();
    projects.open(&folder).unwrap();
    let latest = library.list(&projects, input).unwrap();
    assert_eq!(latest.candidates, gallery.candidates);
    assert_eq!(latest.approved.len(), 1);
    assert_eq!(latest.approved[0].result_id, corrected.revision.result_id);
    assert_eq!(latest.previous.len(), 1);
    assert_eq!(latest.previous[0].result_id, original.revision.result_id);
    assert_eq!(
        latest.asset_tags[&corrected.asset_id],
        Some(vec![tag.clone()])
    );
    let filtered = library
        .browse(
            &projects,
            gameartcraft_core::library::GalleryListInput {
                project_id: input.project_id,
                filter: Some(gameartcraft_core::library::GalleryFilter {
                    text: None,
                    tag: Some(tag),
                }),
            },
        )
        .unwrap();
    assert_eq!(
        filtered.matched_results,
        Some(vec![
            corrected.revision.result_id,
            original.revision.result_id
        ])
    );
    assert!(
        library
            .preview(
                &projects,
                GalleryPreviewInput {
                    project_id: project.id,
                    result_id: original.revision.result_id,
                }
            )
            .is_ok()
    );
}

#[test]
fn keeps_saved_turn_pending_candidates_but_excludes_provisional_palette_lock_sources() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    copy_knight_project(&folder);
    let path = folder.join("assets/knight/source.generation.json");
    let mut source: serde_json::Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
    source["generation"]["turnStatus"] = serde_json::json!("pending");
    fs::write(&path, serde_json::to_vec(&source).unwrap()).unwrap();
    let mut projects = Projects::default();
    let project = projects.open(&folder).unwrap();
    let input = ProjectAssetsInput {
        project_id: project.id,
    };
    let library = Library::new(&root.path().join("device"));
    assert_eq!(library.list(&projects, input).unwrap().candidates.len(), 2);

    // A palette-locked attempt first persists only its immutable Source.
    // Until the replacement Candidate is published, the Source is not a
    // stable input for an editor that saves Candidate lineage by result ID.
    projects.close();
    source["generation"]["preparation"] = serde_json::json!("pending");
    source["generation"]["requestedSettings"]["paletteLock"] = serde_json::json!(true);
    source["generation"]["requestedSettings"]["palette"] = serde_json::json!({
        "id": "88888888-8888-4888-8888-888888888888",
        "name": "Knight",
        "colors": ["#6464C8"],
    });
    fs::write(&path, serde_json::to_vec(&source).unwrap()).unwrap();
    projects.open(&folder).unwrap();
    let gallery = library.list(&projects, input).unwrap();
    assert_eq!(gallery.candidates.len(), 1);
    assert_eq!(gallery.candidates[0].result.result_id, SAVED_LOCAL);

    // A failed preparation publishes nothing later, so its Source stays listed.
    projects.close();
    source["generation"]["preparation"] = serde_json::json!("failed");
    fs::write(&path, serde_json::to_vec(&source).unwrap()).unwrap();
    projects.open(&folder).unwrap();
    let gallery = library.list(&projects, input).unwrap();
    assert_eq!(gallery.candidates.len(), 2);
    assert_eq!(
        gallery
            .candidates
            .iter()
            .filter(|item| item.source_only)
            .count(),
        1
    );

    // A record that breaks while the Project is open is reported, not dropped.
    assert_eq!(gallery.unreadable_records, 0);
    fs::write(&path, b"{").unwrap();
    assert_eq!(
        library.list(&projects, input).unwrap().unreadable_records,
        1
    );
}

#[test]
fn finds_tagged_approved_assets_after_reopen_and_rebuild() {
    use gameartcraft_core::library::{GalleryFilter, GalleryListInput, SaveAssetTagsInput};

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    let device = root.path().join("device");
    copy_knight_project(&folder);
    let mut projects = Projects::default();
    let project_id = projects.open(&folder).unwrap().id;
    let approve = |result_id| {
        let gallery = Library::new(&device)
            .list(&projects, ProjectAssetsInput { project_id })
            .unwrap();
        let result = &gallery
            .candidates
            .iter()
            .find(|item| item.result.result_id == result_id)
            .unwrap()
            .result;
        assets::approve(
            &projects,
            ApprovalInput {
                project_id,
                result_id,
                expected_sha256: result.sha256.clone(),
                correction_parent: None,
                name: Some("Test Asset".into()),
                tags: vec![],
                operation_id: None,
                prepared: None,
            },
        )
        .unwrap()
    };
    let guardian = approve(SAVED_LOCAL);
    let other = assets::import_png(
        &projects,
        ProjectAssetsInput { project_id },
        &folder.join("assets/knight/source.png"),
    )
    .unwrap();
    let other = approve(other.result_id);
    let library = Library::new(&device);
    let before_tags = library
        .browse(
            &projects,
            GalleryListInput {
                project_id,
                filter: Some(GalleryFilter {
                    text: Some("TINY KNIGHT ICON".into()),
                    tag: None,
                }),
            },
        )
        .unwrap();
    assert_eq!(
        before_tags.matched_results,
        Some(vec![guardian.revision.result_id])
    );
    assert!(before_tags.tag_options.is_empty());
    let tags = ["Knight".to_owned(), "Playable".to_owned()];
    let blocked_device = root.path().join("blocked-device");
    fs::create_dir(&blocked_device).unwrap();
    fs::write(blocked_device.join("catalog"), b"catalog unavailable").unwrap();
    let blocked_library = Library::new(&blocked_device);
    assert_eq!(
        blocked_library.list(&projects, ProjectAssetsInput { project_id }),
        Err(GalleryError::CatalogUnavailable)
    );
    let revision_path = folder.join(&guardian.revision.record_path);
    let original_record = fs::read(&revision_path).unwrap();
    assert_eq!(
        library.save_asset_tags(
            &projects,
            SaveAssetTagsInput {
                project_id,
                asset_id: SAVED_LOCAL,
                tags: tags.to_vec()
            },
        ),
        Err(GalleryError::AssetRequired)
    );
    assert_eq!(
        blocked_library
            .save_asset_tags(
                &projects,
                SaveAssetTagsInput {
                    project_id,
                    asset_id: guardian.asset_id,
                    tags: vec![" Knight ".into(), "knight".into(), "Playable".into()],
                },
            )
            .unwrap(),
        tags
    );
    assert_eq!(fs::read(&revision_path).unwrap(), original_record);

    // Also open a v1 catalog as produced by 17.02.
    let catalog_path = device.join(format!("catalog/{project_id}.sqlite3"));
    fs::remove_file(&catalog_path).unwrap();
    let connection = rusqlite::Connection::open(&catalog_path).unwrap();
    connection
        .execute_batch(include_str!(
            "../src/storage/catalog/migrations/001-gallery.sql"
        ))
        .unwrap();
    connection.pragma_update(None, "user_version", 1).unwrap();
    drop(connection);

    projects.close();
    projects.open(&folder).unwrap();
    let search = |projects: &Projects, text: &str, tag: &str| {
        library
            .browse(
                projects,
                GalleryListInput {
                    project_id,
                    filter: Some(GalleryFilter {
                        text: Some(text.into()),
                        tag: Some(tag.into()),
                    }),
                },
            )
            .unwrap()
    };
    let found = search(&projects, "nIgHt", "PLAYABLE");
    assert_eq!(
        found.matched_results,
        Some(vec![guardian.revision.result_id])
    );
    assert_eq!(found.asset_tags[&guardian.asset_id], Some(tags.to_vec()));
    assert!(
        found
            .approved
            .iter()
            .any(|entry| entry.result_id == other.revision.result_id)
    );
    assert_eq!(
        search(&projects, "night", "play").matched_results,
        Some(vec![])
    );

    projects.close();
    fs::remove_dir_all(device.join("catalog")).unwrap();
    let moved = root.path().join("moved");
    fs::rename(&folder, &moved).unwrap();
    projects.open(&moved).unwrap();
    assert_eq!(search(&projects, "night", "knight"), found);
    let path = moved.join(format!("asset-tags/{}.json", guardian.asset_id));
    let original = fs::read(&path).unwrap();
    let unsupported = serde_json::json!({
        "schemaVersion": 2,
        "assetId": guardian.asset_id,
        "tags": ["Knight", "Playable"],
    });
    let unsupported = serde_json::to_vec(&unsupported).unwrap();
    fs::write(&path, &unsupported).unwrap();
    assert_eq!(
        search(&projects, "night", "knight").asset_tags[&guardian.asset_id],
        None
    );
    assert_eq!(
        library.save_asset_tags(
            &projects,
            SaveAssetTagsInput {
                project_id,
                asset_id: guardian.asset_id,
                tags: vec!["Mages".into()],
            }
        ),
        Err(GalleryError::TagsWriteFailed)
    );
    assert_eq!(fs::read(&path).unwrap(), unsupported);
    fs::write(&path, original).unwrap();
    assert_eq!(search(&projects, "night", "knight"), found);
}

#[test]
fn round_trips_the_shared_library_tag_contract() {
    use gameartcraft_core::library::{Gallery, GalleryListInput, SaveAssetTagsInput};

    let fixture: serde_json::Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/library-tags.json"
    ))
    .unwrap();
    let input: GalleryListInput = serde_json::from_value(fixture["listInput"].clone()).unwrap();
    assert_eq!(serde_json::to_value(input).unwrap(), fixture["listInput"]);
    let input: SaveAssetTagsInput = serde_json::from_value(fixture["saveInput"].clone()).unwrap();
    assert_eq!(serde_json::to_value(input).unwrap(), fixture["saveInput"]);
    let mut gallery: serde_json::Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/library.json"
    ))
    .unwrap();
    let value = gallery["gallery"].as_object_mut().unwrap();
    value.extend(fixture["listMatches"].as_object().unwrap().clone());
    let found: Gallery = serde_json::from_value(gallery["gallery"].clone()).unwrap();
    assert_eq!(serde_json::to_value(found).unwrap(), gallery["gallery"]);
    for error in fixture["saveErrors"]
        .as_array()
        .unwrap()
        .iter()
        .chain([&fixture["filterError"]])
    {
        let code: GalleryError = serde_json::from_value(error.clone()).unwrap();
        assert_eq!(
            serde_json::to_value(Err::<(), _>(code)).unwrap(),
            serde_json::json!({ "Err": error })
        );
    }
}

#[test]
fn rolls_back_the_actual_v2_migration_when_its_second_alter_fails() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    let device = root.path().join("device");
    copy_knight_project(&folder);
    let mut projects = Projects::default();
    let project_id = projects.open(&folder).unwrap().id;
    let input = ProjectAssetsInput { project_id };
    let library = Library::new(&device);
    fs::create_dir_all(device.join("catalog")).unwrap();
    let path = device.join(format!("catalog/{project_id}.sqlite3"));
    let connection = rusqlite::Connection::open(&path).unwrap();
    connection
        .execute_batch(include_str!(
            "../src/storage/catalog/migrations/001-gallery.sql"
        ))
        .unwrap();
    // Force the real migration's second ALTER to fail after its first succeeds.
    connection
        .execute_batch("ALTER TABLE results ADD COLUMN tag_keys TEXT; PRAGMA user_version = 1;")
        .unwrap();
    let before = fs::read(&path).unwrap();
    drop(connection);
    assert_eq!(
        library.list(&projects, input),
        Err(GalleryError::CatalogUnavailable)
    );
    let connection = rusqlite::Connection::open(&path).unwrap();
    assert_eq!(
        connection
            .query_row("PRAGMA user_version", [], |row| row.get::<_, i32>(0))
            .unwrap(),
        1
    );
    assert_eq!(fs::read(&path).unwrap(), before);

    // Removing only the injected conflict is sufficient for a successful retry.
    connection
        .execute_batch("ALTER TABLE results DROP COLUMN tag_keys;")
        .unwrap();
    drop(connection);
    let before = library.list(&projects, input).unwrap();
    assert_eq!(before.candidates.len(), 2);
}

#[test]
fn rebuilds_only_a_corrupt_catalog_when_browsing_a_reopened_project() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    let device = root.path().join("device");
    copy_knight_project(&folder);
    let mut projects = Projects::default();
    let project_id = projects.open(&folder).unwrap().id;
    let input = ProjectAssetsInput { project_id };
    let library = Library::new(&device);
    let needs_rebuild = |projects: &Projects| {
        library
            .prepare(projects, project_id)
            .unwrap()
            .catalog_needs_rebuild(&library)
    };
    assert_eq!(needs_rebuild(&projects), Ok(true));
    let original = library.list(&projects, input).unwrap();
    assert_eq!(needs_rebuild(&projects), Ok(false));
    let path = device.join(format!("catalog/{project_id}.sqlite3"));
    let journal = device.join("jobs.sqlite3");
    fs::write(&journal, b"unrelated journal fixture").unwrap();
    let sidecar = folder.join("assets/knight/source.generation.json");
    let portable = fs::read(&sidecar).unwrap();
    projects.close();
    fs::write(&path, b"not a SQLite database").unwrap();
    projects.open(&folder).unwrap();

    assert_eq!(needs_rebuild(&projects), Ok(true));
    assert_eq!(library.list(&projects, input).unwrap(), original);
    assert_eq!(needs_rebuild(&projects), Ok(false));
    // Leave a valid SQLite header and corrupt the first b-tree page.
    let mut corrupt = fs::read(&path).unwrap();
    corrupt[100] = 0;
    fs::write(&path, corrupt).unwrap();
    assert_eq!(needs_rebuild(&projects), Ok(true));
    assert_eq!(library.list(&projects, input).unwrap(), original);
    assert_eq!(fs::read(&sidecar).unwrap(), portable);
    assert_eq!(fs::read(&journal).unwrap(), b"unrelated journal fixture");
    let connection = rusqlite::Connection::open(&path).unwrap();
    connection.pragma_update(None, "user_version", 99).unwrap();
    drop(connection);
    let future = fs::read(&path).unwrap();
    assert_eq!(
        library.list(&projects, input),
        Err(GalleryError::CatalogUnavailable)
    );
    assert_eq!(fs::read(&path).unwrap(), future);
}

#[test]
fn incomplete_or_changed_catalog_rows_are_rebuilt_from_the_project() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    let device = root.path().join("device");
    copy_knight_project(&folder);
    let mut projects = Projects::default();
    let project_id = projects.open(&folder).unwrap().id;
    let input = ProjectAssetsInput { project_id };
    let original = Library::new(&device).list(&projects, input).unwrap();
    assert_eq!(original.candidates.len(), 2);
    let path = device.join(format!("catalog/{project_id}.sqlite3"));
    for statement in [
        "DELETE FROM results WHERE result_id = ?1",
        "UPDATE results SET section = NULL WHERE result_id = ?1",
        "UPDATE results SET result_id = 'wrong-id' WHERE result_id = ?1",
    ] {
        projects.close();
        let connection = rusqlite::Connection::open(&path).unwrap();
        assert_eq!(
            connection
                .execute(statement, [SAVED_LOCAL.to_string()])
                .unwrap(),
            1
        );
        drop(connection);
        let project = projects.open(&folder).unwrap();
        assert_eq!(project.generation_records.len(), 2);
        assert!(project.damaged_records.is_empty());
        let library = Library::new(&device);
        let needs_rebuild = || {
            library
                .prepare(&projects, project_id)
                .unwrap()
                .catalog_needs_rebuild(&library)
                .unwrap()
        };
        assert!(needs_rebuild());
        assert_eq!(library.list(&projects, input).unwrap(), original);
        assert!(!needs_rebuild());
    }
}

#[test]
fn rebuilds_catalog_when_valid_json_metadata_loses_saved_tags() {
    use gameartcraft_core::library::SaveAssetTagsInput;

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    let device = root.path().join("device");
    copy_knight_project(&folder);
    let mut projects = Projects::default();
    let project_id = projects.open(&folder).unwrap().id;
    let input = ProjectAssetsInput { project_id };
    let source =
        assets::import_png(&projects, input, &folder.join("assets/knight/source.png")).unwrap();
    let approval = assets::approve(
        &projects,
        ApprovalInput {
            project_id,
            result_id: source.result_id,
            expected_sha256: source.sha256,
            correction_parent: None,
            name: Some("Knight".into()),
            tags: vec![],
            operation_id: None,
            prepared: None,
        },
    )
    .unwrap();
    let library = Library::new(&device);
    let tags = vec!["Playable".to_owned()];
    library
        .save_asset_tags(
            &projects,
            SaveAssetTagsInput {
                project_id,
                asset_id: approval.asset_id,
                tags: tags.clone(),
            },
        )
        .unwrap();
    let search = |projects: &Projects, library: &Library| {
        library
            .browse(
                projects,
                GalleryListInput {
                    project_id,
                    filter: Some(GalleryFilter {
                        text: Some("knight".into()),
                        tag: Some("playable".into()),
                    }),
                },
            )
            .unwrap()
    };
    let original = search(&projects, &library);
    assert_eq!(original.asset_tags[&approval.asset_id], Some(tags));
    assert_eq!(original.tag_options.len(), 1);
    assert_eq!(
        original.matched_results,
        Some(vec![approval.revision.result_id])
    );
    let tag_path = folder.join(format!("asset-tags/{}.json", approval.asset_id));
    let saved_tags = fs::read(&tag_path).unwrap();

    projects.close();
    let path = device.join(format!("catalog/{project_id}.sqlite3"));
    let connection = rusqlite::Connection::open(path).unwrap();
    assert_eq!(
        connection
            .execute(
                "UPDATE projections SET metadata = json_set(metadata, '$.metadata', json('{}'))",
                [],
            )
            .unwrap(),
        1
    );
    drop(connection);
    assert!(projects.open(&folder).unwrap().damaged_records.is_empty());
    let library = Library::new(&device);
    let needs_rebuild = || {
        library
            .prepare(&projects, project_id)
            .unwrap()
            .catalog_needs_rebuild(&library)
            .unwrap()
    };

    assert!(needs_rebuild());
    assert_eq!(search(&projects, &library), original);
    assert!(!needs_rebuild());
    assert_eq!(fs::read(tag_path).unwrap(), saved_tags);
}
