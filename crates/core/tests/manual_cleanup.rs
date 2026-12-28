use gameartcraft_core::{assets, editing::CleanupInput, editing::SaveCleanupInput};

#[cfg(any(unix, windows))]
use gameartcraft_core::{
    assets::{ApprovalInput, ProjectAssetsInput},
    editing::{self, CleanupPoint},
    projects::Projects,
};
#[cfg(any(unix, windows))]
use image::{Rgba, RgbaImage};
#[cfg(any(unix, windows))]
use std::fs;

#[cfg(any(unix, windows))]
#[test]
fn one_drag_is_one_undo_and_approval_preserves_the_input_revision_and_source() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("edge.png");
    let original = RgbaImage::from_fn(4, 2, |x, y| {
        Rgba([
            x as u8 + 20,
            y as u8 + 40,
            70,
            if y == 0 { 96 } else { 255 },
        ])
    });
    original.save(&external).unwrap();
    let jobs = gameartcraft_core::jobs::Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Cleanup").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let first = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: source.result_id,
            expected_sha256: source.sha256.clone(),
            prepared: None,
            correction_parent: None,
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap();
    let source_bytes = fs::read(folder.join(&source.image_path)).unwrap();
    let revision_bytes = fs::read(folder.join(&first.revision.image_path)).unwrap();
    let revision_record = fs::read(folder.join(&first.revision.record_path)).unwrap();
    assert!(jobs.list(&projects).unwrap().is_empty());
    let mut input = CleanupInput {
        project_id: project.id,
        result_id: first.revision.result_id,
        strokes: vec![],
    };
    let decode = |bytes: &[u8]| image::load_from_memory(bytes).unwrap().into_rgba8();
    let before = editing::preview_cleanup(&projects, input.clone()).unwrap();
    assert_eq!(decode(&before.png), original);
    input.strokes.push(
        vec![vec![
            CleanupPoint { x: 0, y: 0 },
            CleanupPoint { x: 2, y: 0 },
        ]]
        .into(),
    );
    let erased = editing::preview_cleanup(&projects, input.clone()).unwrap();
    let mut expected = original.clone();
    for x in 0..=2 {
        expected.get_pixel_mut(x, 0)[3] = 0;
    }
    assert_eq!(decode(&erased.png), expected);
    input.strokes.push(
        vec![vec![
            CleanupPoint { x: 1, y: 0 },
            CleanupPoint { x: 1, y: 1 },
        ]]
        .into(),
    );
    let second = editing::preview_cleanup(&projects, input.clone()).unwrap();
    expected.get_pixel_mut(1, 1)[3] = 0;
    assert_eq!(decode(&second.png), expected);
    let undone = editing::undo_cleanup(&projects, input.clone()).unwrap();
    assert_eq!(undone.metadata.stroke_count, 1);
    assert_eq!(decode(&undone.png), decode(&erased.png));
    input.strokes.pop();
    let restored = editing::undo_cleanup(&projects, input.clone()).unwrap();
    assert_eq!(restored.metadata.stroke_count, 0);
    assert_eq!(decode(&restored.png), original);
    assert_eq!(restored.png, revision_bytes);
    // Leaving the image and re-entering is still one drag, but disconnected
    // in-image paths must not erase the gap or require multiple undos.
    let mut disconnected = input.clone();
    disconnected.strokes = vec![
        vec![
            vec![CleanupPoint { x: 0, y: 0 }],
            vec![CleanupPoint { x: 3, y: 0 }],
        ]
        .into(),
    ];
    let corners = editing::preview_cleanup(&projects, disconnected.clone()).unwrap();
    let mut expected = original.clone();
    expected.get_pixel_mut(0, 0)[3] = 0;
    expected.get_pixel_mut(3, 0)[3] = 0;
    assert_eq!(decode(&corners.png), expected);
    assert_eq!(corners.metadata.stroke_count, 1);
    assert_eq!(
        editing::undo_cleanup(&projects, disconnected).unwrap().png,
        revision_bytes
    );
    assert_eq!(fs::read_dir(folder.join("assets")).unwrap().count(), 2);
    assert_eq!(
        editing::apply_cleanup(
            &projects,
            SaveCleanupInput {
                input: input.clone(),
                expected_sha256: "0".repeat(64)
            }
        ),
        Err(editing::CleanupError::StalePreview)
    );
    let mut invalid = input.clone();
    invalid
        .strokes
        .push(vec![vec![CleanupPoint { x: 4, y: 0 }]].into());
    assert!(matches!(
        editing::preview_cleanup(&projects, invalid),
        Err(editing::CleanupError::InvalidStroke)
    ));
    assert_eq!(fs::read_dir(folder.join("assets")).unwrap().count(), 2);
    let saved = editing::apply_cleanup(
        &projects,
        SaveCleanupInput {
            input: input.clone(),
            expected_sha256: erased.metadata.sha256,
        },
    )
    .unwrap();
    assert_eq!(
        decode(&fs::read(folder.join(&saved.image_path)).unwrap()),
        decode(&erased.png)
    );
    let approved = assets::approve(
        &projects,
        ApprovalInput {
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
            project_id: project.id,
            result_id: saved.result_id,
            expected_sha256: saved.sha256.clone(),
            prepared: None,
            correction_parent: Some(gameartcraft_core::generation::RevisionReference {
                asset_id: first.asset_id,
                revision_id: first.revision_id,
                source_id: first.revision.source_id,
                sha256: first.revision.sha256.clone(),
            }),
        },
    )
    .unwrap();
    assert_eq!(approved.asset_id, first.asset_id);
    assert_ne!(approved.revision_id, first.revision_id);
    assert_eq!(
        fs::read(folder.join(&source.image_path)).unwrap(),
        source_bytes
    );
    assert_eq!(
        fs::read(folder.join(&first.revision.image_path)).unwrap(),
        revision_bytes
    );
    assert_eq!(
        fs::read(folder.join(&first.revision.record_path)).unwrap(),
        revision_record
    );
    projects.close();
    let reopened = projects.open(&folder).unwrap();
    assert_eq!(reopened.generation_records.len(), 4);
    let saved_results = editing::prepare_cleanup_list(
        &projects,
        assets::ImportedSourceInput {
            project_id: project.id,
            result_id: first.revision.result_id,
        },
    )
    .unwrap()
    .run()
    .unwrap();
    assert_eq!(saved_results, vec![saved]);
    assert!(jobs.list(&projects).unwrap().is_empty());
}

#[test]
fn shared_cleanup_contract_roundtrips_requests_metadata_and_errors() {
    use gameartcraft_core::editing::{CleanupError, CleanupPreviewMetadata};
    use serde_json::{Value, json};
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/manual-cleanup.json"
    ))
    .unwrap();
    let input: CleanupInput = serde_json::from_value(fixture["input"].clone()).unwrap();
    assert_eq!(serde_json::to_value(&input).unwrap(), fixture["input"]);
    let brush: CleanupInput = serde_json::from_value(fixture["brushInput"].clone()).unwrap();
    assert_eq!(serde_json::to_value(&brush).unwrap(), fixture["brushInput"]);
    let clipped: CleanupInput =
        serde_json::from_value(fixture["clippedBrushInput"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(&clipped).unwrap(),
        fixture["clippedBrushInput"]
    );
    let apply: SaveCleanupInput = serde_json::from_value(fixture["applyInput"].clone()).unwrap();
    assert_eq!(serde_json::to_value(&apply).unwrap(), fixture["applyInput"]);
    let list: assets::ImportedSourceInput =
        serde_json::from_value(fixture["listInput"].clone()).unwrap();
    assert_eq!(serde_json::to_value(list).unwrap(), fixture["listInput"]);
    let metadata: CleanupPreviewMetadata =
        serde_json::from_value(fixture["metadata"].clone()).unwrap();
    let bytes: Vec<u8> = serde_json::from_value(fixture["pngBytes"].clone()).unwrap();
    assert_eq!(
        image::load_from_memory(&bytes)
            .unwrap()
            .into_rgba8()
            .into_raw(),
        [20, 40, 70, 0, 21, 40, 70, 255]
    );
    assert_eq!(
        serde_json::to_value(Ok::<_, CleanupError>(&metadata)).unwrap(),
        json!({"Ok":fixture["metadata"]})
    );
    let candidate: assets::Candidate =
        serde_json::from_value(fixture["candidate"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(Ok::<_, CleanupError>(&candidate)).unwrap(),
        json!({"Ok":fixture["candidate"]})
    );
    assert_eq!(
        serde_json::to_value(Ok::<_, CleanupError>(vec![candidate])).unwrap(),
        json!({"Ok":[fixture["candidate"]]})
    );
    for code in fixture["errors"].as_array().unwrap() {
        let error: CleanupError = serde_json::from_value(code.clone()).unwrap();
        assert_eq!(
            serde_json::to_value(Err::<CleanupPreviewMetadata, _>(error)).unwrap(),
            json!({"Err":code})
        );
        assert_eq!(
            serde_json::to_value(Err::<assets::Candidate, _>(error)).unwrap(),
            json!({"Err":code})
        );
        assert_eq!(
            serde_json::to_value(Err::<Vec<assets::Candidate>, _>(error)).unwrap(),
            json!({"Err":code})
        );
    }
}

#[cfg(any(unix, windows))]
#[test]
fn cleanup_after_background_keeps_the_prepared_candidate_and_preserved_alpha_immutable() {
    use editing::{AlphaProfile, ApplyBackgroundInput, BackgroundMethod};
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("tests/fixtures/background-transparency/knight-opaque.png");
    let mut projects = Projects::default();
    let project = projects
        .create(&folder, "Cleanup after background")
        .unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let background = editing::apply_background(
        &projects,
        ApplyBackgroundInput {
            project_id: project.id,
            result_id: source.result_id,
            method: BackgroundMethod::Auto,
            profile: AlphaProfile::SingleObject,
        },
    )
    .unwrap();
    let saved = fs::read(folder.join(&background.candidate.image_path)).unwrap();
    let preserved = fs::read(folder.join(&background.settings.preserved_path)).unwrap();
    let input = CleanupInput {
        project_id: project.id,
        result_id: background.candidate.result_id,
        strokes: vec![vec![vec![CleanupPoint { x: 30, y: 6 }]].into()],
    };
    let edited = editing::preview_cleanup(&projects, input.clone()).unwrap();
    let before = image::load_from_memory(&saved).unwrap().into_rgba8();
    let mut expected = before.clone();
    assert_eq!(*before.get_pixel(30, 6), Rgba([209, 226, 235, 255]));
    expected.get_pixel_mut(30, 6)[3] = 0;
    assert_eq!(
        image::load_from_memory(&edited.png).unwrap().into_rgba8(),
        expected
    );
    assert_eq!(
        editing::undo_cleanup(&projects, input.clone()).unwrap().png,
        saved
    );
    let result = editing::apply_cleanup(
        &projects,
        SaveCleanupInput {
            input,
            expected_sha256: edited.metadata.sha256,
        },
    )
    .unwrap();
    assert_eq!(
        fs::read(folder.join(&result.image_path)).unwrap(),
        edited.png
    );
    assert_eq!(
        fs::read(folder.join(&background.candidate.image_path)).unwrap(),
        saved
    );
    assert_eq!(
        fs::read(folder.join(&background.settings.preserved_path)).unwrap(),
        preserved
    );
    assert_eq!(
        fs::read(folder.join(&source.image_path)).unwrap(),
        fs::read(external).unwrap()
    );
    let approved = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: result.result_id,
            expected_sha256: result.sha256,
            prepared: None,
            correction_parent: None,
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap();
    assert_eq!(
        fs::read(folder.join(&approved.revision.image_path)).unwrap(),
        edited.png
    );
}

#[cfg(any(unix, windows))]
#[test]
fn sixteen_bit_and_hidden_rgb_are_restored_exactly() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("edge.png");
    let original = image::ImageBuffer::from_pixel(2, 1, Rgba([1234u16, 2345, 3456, 4567]));
    original.save(&external).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "16-bit cleanup").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let input = CleanupInput {
        project_id: project.id,
        result_id: source.result_id,
        strokes: vec![vec![vec![CleanupPoint { x: 0, y: 0 }]].into()],
    };
    let preview = editing::preview_cleanup(&projects, input.clone()).unwrap();
    let decode = |bytes: &[u8]| image::load_from_memory(bytes).unwrap().into_rgba16();
    assert_eq!(
        decode(&preview.png).into_raw(),
        [1234, 2345, 3456, 0, 1234, 2345, 3456, 4567]
    );
    assert_eq!(
        decode(&editing::undo_cleanup(&projects, input.clone()).unwrap().png),
        original
    );
    let saved = editing::apply_cleanup(
        &projects,
        SaveCleanupInput {
            input,
            expected_sha256: preview.metadata.sha256,
        },
    )
    .unwrap();
    let approved = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: saved.result_id,
            expected_sha256: saved.sha256,
            prepared: None,
            correction_parent: None,
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap();
    assert_eq!(
        fs::read(folder.join(approved.revision.image_path)).unwrap(),
        preview.png
    );
    assert_eq!(
        fs::read(folder.join(source.image_path)).unwrap(),
        fs::read(external).unwrap()
    );
}

#[cfg(any(unix, windows))]
#[test]
fn sized_eraser_removes_a_large_visible_residue_in_one_stroke_and_undo_restores_it() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("large.png");
    // A small opaque residue and a nearby detail in a high-resolution image.
    let original = RgbaImage::from_fn(1254, 1254, |x, y| {
        if (280..310).contains(&x) && (720..750).contains(&y) {
            Rgba([0, 245, 251, 254])
        } else if (330..350).contains(&x) && (720..750).contains(&y) {
            Rgba([220, 90, 20, 255])
        } else {
            Rgba([17, 18, 19, 0])
        }
    });
    original.save(&external).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Cleanup brush").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let input: CleanupInput = serde_json::from_value(serde_json::json!({
        "projectId": project.id,
        "resultId": source.result_id,
        "strokes": [{"size": 40, "paths": [[{"x": 295, "y": 735}]]}]
    }))
    .unwrap();
    let erased = editing::preview_cleanup(&projects, input.clone()).unwrap();
    let decoded = image::load_from_memory(&erased.png).unwrap().into_rgba8();
    let mut expected = original.clone();
    for y in 720..750 {
        for x in 280..310 {
            expected.get_pixel_mut(x, y)[3] = 0;
        }
    }
    assert_eq!(decoded, expected);
    assert_eq!(erased.metadata.stroke_count, 1);
    let mut continued = input.clone();
    continued.strokes.push(
        serde_json::from_value(serde_json::json!({
            "size": 6, "paths": [[{"x": 335, "y": 735}, {"x": 344, "y": 735}]]
        }))
        .unwrap(),
    );
    let second = editing::preview_cleanup(&projects, continued.clone()).unwrap();
    // The second, differently sized stroke sweeps one contiguous square
    // brush along the segment, without reinterpreting the first stroke.
    for y in 732..738 {
        for x in 332..347 {
            expected.get_pixel_mut(x, y)[3] = 0;
        }
    }
    assert_eq!(
        image::load_from_memory(&second.png).unwrap().into_rgba8(),
        expected
    );
    assert_eq!(
        editing::undo_cleanup(&projects, continued).unwrap().png,
        erased.png
    );
    let mut invalid = input.clone();
    invalid.strokes.push(
        serde_json::from_value(serde_json::json!({
            "size": 257, "paths": [[{"x": 0, "y": 0}]]
        }))
        .unwrap(),
    );
    assert!(matches!(
        editing::preview_cleanup(&projects, invalid),
        Err(editing::CleanupError::InvalidStroke)
    ));
    let restored = editing::undo_cleanup(&projects, input.clone()).unwrap();
    assert_eq!(
        image::load_from_memory(&restored.png).unwrap().into_rgba8(),
        original
    );
    let saved = editing::apply_cleanup(
        &projects,
        SaveCleanupInput {
            input,
            expected_sha256: erased.metadata.sha256,
        },
    )
    .unwrap();
    projects.close();
    projects.open(&folder).unwrap();
    let results = editing::prepare_cleanup_list(
        &projects,
        assets::ImportedSourceInput {
            project_id: project.id,
            result_id: source.result_id,
        },
    )
    .unwrap()
    .run()
    .unwrap();
    assert_eq!(results, vec![saved]);
    assert_eq!(
        fs::read(folder.join(source.image_path)).unwrap(),
        fs::read(external).unwrap()
    );
}

#[cfg(any(unix, windows))]
#[test]
fn viewport_limited_brush_cannot_erase_hidden_pixels_and_reopens_with_exact_undo() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("viewport.png");
    let original = RgbaImage::from_fn(8, 6, |x, y| Rgba([x as u8, y as u8, 70, 255]));
    original.save(&external).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Viewport cleanup").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let input: CleanupInput = serde_json::from_value(serde_json::json!({
        "projectId": project.id,
        "resultId": source.result_id,
        "strokes": [{
            "size": 6,
            "paths": [[{"x": 2, "y": 1}, {"x": 4, "y": 3}]],
            "clip": {"left": 2, "top": 1, "right": 5, "bottom": 4}
        }]
    }))
    .unwrap();
    let erased = editing::preview_cleanup(&projects, input.clone()).unwrap();
    let mut expected = original.clone();
    for y in 1..4 {
        for x in 2..5 {
            expected.get_pixel_mut(x, y)[3] = 0;
        }
    }
    assert_eq!(
        image::load_from_memory(&erased.png).unwrap().into_rgba8(),
        expected
    );
    assert_eq!(
        editing::undo_cleanup(&projects, input.clone()).unwrap().png,
        fs::read(&external).unwrap()
    );
    let mut invalid = serde_json::to_value(&input).unwrap();
    invalid["strokes"][0]["paths"][0][0]["x"] = serde_json::json!(1);
    let invalid: CleanupInput = serde_json::from_value(invalid).unwrap();
    assert!(matches!(
        editing::preview_cleanup(&projects, invalid),
        Err(editing::CleanupError::InvalidStroke)
    ));
    let saved = editing::apply_cleanup(
        &projects,
        SaveCleanupInput {
            input,
            expected_sha256: erased.metadata.sha256,
        },
    )
    .unwrap();
    let record: serde_json::Value =
        serde_json::from_slice(&fs::read(folder.join(&saved.record_path)).unwrap()).unwrap();
    assert_eq!(record["local"]["algorithmVersion"], "3");
    projects.close();
    projects.open(&folder).unwrap();
    assert_eq!(
        editing::prepare_cleanup_list(
            &projects,
            assets::ImportedSourceInput {
                project_id: project.id,
                result_id: source.result_id,
            }
        )
        .unwrap()
        .run()
        .unwrap(),
        vec![saved]
    );
}

#[cfg(any(unix, windows))]
#[test]
fn saved_cleanup_can_be_cleaned_again_and_pixel_grid_keeps_both_erasures() {
    use editing::{ApplyPixelGridInput, GridFit};
    use gameartcraft_core::generation::TargetSize;

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("flat.png");
    RgbaImage::from_pixel(16, 16, Rgba([30, 60, 90, 255]))
        .save(&external)
        .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Cleanup lineage").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();

    let clean = |projects: &Projects, result_id, x| {
        let input = CleanupInput {
            project_id: project.id,
            result_id,
            strokes: vec![vec![vec![CleanupPoint { x, y: 0 }]].into()],
        };
        let preview = editing::preview_cleanup(projects, input.clone()).unwrap();
        editing::apply_cleanup(
            projects,
            SaveCleanupInput {
                input,
                expected_sha256: preview.metadata.sha256,
            },
        )
        .unwrap()
    };
    let first = clean(&projects, source.result_id, 0);
    let second = clean(&projects, first.result_id, 5);
    let approved = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: second.result_id,
            expected_sha256: second.sha256.clone(),
            prepared: None,
            correction_parent: None,
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap();

    let inspection = editing::inspect_pixel_grid(
        &projects,
        assets::ImportedSourceInput {
            project_id: project.id,
            result_id: approved.revision.result_id,
        },
    )
    .unwrap();
    assert_eq!(inspection.preparation_input, Some(second));
    let grid = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
            colors: None,
            trim: false,
            project_id: project.id,
            result_id: approved.revision.result_id,
            target_size: TargetSize {
                width: 16,
                height: 16,
            },
            manual_grid: None,
            fit: GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
        },
    )
    .unwrap();
    let pixels = image::open(folder.join(&grid.candidate.image_path))
        .unwrap()
        .into_rgba8();
    assert_eq!(pixels.get_pixel(0, 0)[3], 0);
    assert_eq!(pixels.get_pixel(5, 0)[3], 0);
    assert_eq!(pixels.get_pixel(1, 0)[3], 255);

    projects.close();
    projects.open(&folder).unwrap();
    assert_eq!(
        editing::list_pixel_grid_results(
            &projects,
            ProjectAssetsInput {
                project_id: project.id
            }
        )
        .unwrap()
        .len(),
        1
    );

    let cleaned = clean(&projects, approved.revision.result_id, 7);
    let corrected = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            colors: None,
            trim: false,
            project_id: project.id,
            result_id: cleaned.result_id,
            target_size: TargetSize {
                width: 16,
                height: 16,
            },
            manual_grid: None,
            fit: GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
            sampling: None,
            guide_revision_id: None,
        },
    )
    .unwrap()
    .candidate;
    let next = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: corrected.result_id,
            expected_sha256: corrected.sha256,
            prepared: None,
            correction_parent: Some(gameartcraft_core::generation::RevisionReference {
                asset_id: approved.asset_id,
                revision_id: approved.revision_id,
                source_id: approved.revision.source_id,
                sha256: approved.revision.sha256,
            }),
            name: None,
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap();
    assert_eq!(next.asset_id, approved.asset_id);
    assert_ne!(next.revision_id, approved.revision_id);
    projects.close();
    projects.open(&folder).unwrap();
}
