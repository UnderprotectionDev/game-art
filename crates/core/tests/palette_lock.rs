#![cfg(any(unix, windows))]

use gameartcraft_core::{
    assets::{self, ProjectAssetsInput},
    editing::{self, ApplyPaletteLockInput, PaletteLockError},
    projects::Projects,
    styles::{self, ListPalettesInput, SavePaletteInput},
};
use std::fs;
use uuid::Uuid;

#[test]
fn remap_repeated_rgb_preserves_full_precision_palette_order_and_each_alpha() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("tones.png");
    // 257 is halfway between the red samples 514 and 0. Values on
    // either side must stay distinct even when their high or low bytes match.
    let reds = [257u16, 256, 257, 1, 257, 258, 257];
    let alphas = [65535, 1, 33, 65535, 0, 17, 65535];
    image::ImageBuffer::from_fn(reds.len() as u32, 1, |x, _| {
        image::Rgba([reds[x as usize], 0, 0, alphas[x as usize]])
    })
    .save(&external)
    .unwrap();
    let mut projects = Projects::default();
    let project_id = projects.create(&folder, "Offline").unwrap().id;
    let source =
        assets::import_png(&projects, ProjectAssetsInput { project_id }, &external).unwrap();
    for (colors, tied) in [(["#020000", "#000000"], 514), (["#000000", "#020000"], 0)] {
        let palette = styles::save_palette(
            &projects,
            SavePaletteInput {
                editing_id: None,
                project_id,
                name: format!("Tie {tied}"),
                colors: colors.map(str::to_owned).to_vec(),
            },
        )
        .unwrap();
        let preview = editing::preview_palette_remap(
            &projects,
            editing::PaletteRemapInput {
                project_id,
                result_id: source.result_id,
                palette_id: palette.id,
            },
        )
        .unwrap();
        assert!(preview.changed);
        let decoded = image::load_from_memory(&preview.after_png).unwrap();
        let expected = [tied, 0, tied, 0, 257, 514, tied];
        for (x, pixel) in decoded.as_rgba16().unwrap().pixels().enumerate() {
            assert_eq!(pixel.0, [expected[x], 0, 0, alphas[x]]);
        }
    }
}

#[test]
fn reopened_palette_locks_actual_png_without_changing_source_or_alpha() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("colors.png");
    // On-palette, off-palette opaque, off-palette partial alpha, transparent.
    let original = include_bytes!("fixtures/palette-lock.png");
    fs::write(&external, original).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Offline").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let source = assets::import_png(&projects, scope, &external).unwrap();
    let colors = [
        "#000000", "#FF0000", "#00FF00", "#0000FF", "#FFFFFF", "#112233", "#223344", "#334455",
        "#445566", "#556677", "#667788", "#778899", "#8899AA", "#99AABB", "#AABBCC", "#BBCCDD",
    ]
    .map(str::to_owned)
    .to_vec();
    let saved = styles::save_palette(
        &projects,
        SavePaletteInput {
            editing_id: None,
            project_id: project.id,
            name: "Ember 16".into(),
            colors,
        },
    )
    .unwrap();
    projects.close();
    projects.open(&folder).unwrap();
    assert_eq!(
        styles::list_palettes(
            &projects,
            ListPalettesInput {
                project_id: project.id
            }
        )
        .unwrap()
        .palettes,
        vec![saved.clone()]
    );
    let input = ApplyPaletteLockInput {
        project_id: project.id,
        result_id: source.result_id,
        palette_id: Some(saved.id),
    };
    let result = editing::apply_palette_lock(&projects, input).unwrap();
    assert_eq!(result.palette, Some(saved));
    assert_eq!(result.input_result_id, source.result_id);
    assert_eq!(result.candidate.source_id, source.source_id);
    assert_ne!(result.candidate.image_path, source.image_path);
    let record: serde_json::Value =
        serde_json::from_slice(&fs::read(folder.join(&result.candidate.record_path)).unwrap())
            .unwrap();
    assert_eq!(record["kind"], "local");
    assert_eq!(
        record["sourcePath"],
        source.image_path.to_str().unwrap().replace('\\', "/")
    );
    assert_eq!(record["sourceSha256"], source.sha256);
    assert_eq!(record["local"]["operation"], "paletteLock");
    assert_eq!(
        record["local"]["parameters"]["palette"],
        serde_json::json!(result.palette)
    );
    assert_eq!(
        record["local"]["parameters"]["inputResultId"],
        serde_json::json!(source.result_id)
    );
    assert_eq!(record["local"]["algorithmVersion"], "1");
    let decoded = image::open(folder.join(&result.candidate.image_path))
        .unwrap()
        .into_rgba8();
    assert_eq!(
        decoded.into_raw(),
        vec![0, 0, 0, 255, 255, 0, 0, 255, 0, 255, 0, 127, 17, 18, 19, 0]
    );
    let unlocked = editing::apply_palette_lock(
        &projects,
        ApplyPaletteLockInput {
            palette_id: None,
            ..input
        },
    )
    .unwrap();
    assert_eq!(
        fs::read(folder.join(&unlocked.candidate.image_path)).unwrap(),
        original
    );
    assert_eq!(fs::read(folder.join(&source.image_path)).unwrap(), original);
    assert_eq!(fs::read(&external).unwrap(), original);
    assert_eq!(
        editing::apply_palette_lock(
            &projects,
            ApplyPaletteLockInput {
                palette_id: Some(Uuid::new_v4()),
                ..input
            }
        ),
        Err(PaletteLockError::PaletteUnavailable)
    );
    assert_eq!(
        editing::apply_palette_lock(
            &projects,
            ApplyPaletteLockInput {
                project_id: Uuid::new_v4(),
                ..input
            }
        ),
        Err(PaletteLockError::ProjectRequired)
    );
    projects.close();
    assert_eq!(projects.open(&folder).unwrap().generation_records.len(), 3);
    let results = editing::list_palette_lock_results(&projects, scope).unwrap();
    let preview = editing::palette_lock_preview(
        &projects,
        gameartcraft_core::assets::ImportedSourceInput {
            project_id: project.id,
            result_id: result.candidate.result_id,
        },
    )
    .unwrap();
    assert_eq!(
        image::load_from_memory_with_format(&preview, image::ImageFormat::Png)
            .unwrap()
            .into_rgba8()
            .into_raw(),
        vec![0, 0, 0, 255, 255, 0, 0, 255, 0, 255, 0, 127, 17, 18, 19, 0]
    );
    assert_eq!(results.len(), 2);
    let shared_fixture: serde_json::Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/palette-lock.json"
    ))
    .unwrap();
    let shared_png: Vec<u8> =
        serde_json::from_value(shared_fixture["preview"]["pngBytes"].clone()).unwrap();
    let shared_rgba: Vec<u8> =
        serde_json::from_value(shared_fixture["preview"]["rgba"].clone()).unwrap();
    assert_eq!(preview, shared_png);
    assert_eq!(
        image::load_from_memory(&shared_png)
            .unwrap()
            .into_rgba8()
            .into_raw(),
        shared_rgba
    );
    assert!(results.contains(&result) && results.contains(&unlocked));
    // A valid PNG and hash are not enough: an inconsistent saved palette
    // snapshot must not be accepted as a currently verified result.
    let record_path = folder.join(&result.candidate.record_path);
    let mut inconsistent = record.clone();
    inconsistent["local"]["parameters"]["palette"]["colors"] = serde_json::json!(["#FFFFFF"]);
    fs::write(&record_path, serde_json::to_vec(&inconsistent).unwrap()).unwrap();
    assert_eq!(
        editing::palette_lock_preview(
            &projects,
            gameartcraft_core::assets::ImportedSourceInput {
                project_id: project.id,
                result_id: result.candidate.result_id,
            },
        ),
        Err(PaletteLockError::ArtifactUnavailable)
    );
    // Missing PNG matches the preview-specific shared contract error.
    fs::write(&record_path, serde_json::to_vec(&record).unwrap()).unwrap();
    let png_path = folder.join(&result.candidate.image_path);
    let result_bytes = fs::read(&png_path).unwrap();
    fs::remove_file(&png_path).unwrap();
    let error = editing::palette_lock_preview(
        &projects,
        gameartcraft_core::assets::ImportedSourceInput {
            project_id: project.id,
            result_id: result.candidate.result_id,
        },
    )
    .unwrap_err();
    assert_eq!(
        serde_json::to_value(error).unwrap(),
        shared_fixture["preview"]["error"]
    );
    fs::write(&png_path, result_bytes).unwrap();
    // Invalid recipe versions, shape and lineage are reported as damaged
    // results at open, never silently omitted or repaired.
    for invalid in [
        ("algorithmVersion", serde_json::json!("unknown")),
        (
            "parameters",
            serde_json::json!({"palette": null, "inputResultId": Uuid::new_v4(), "extra": true}),
        ),
        (
            "parameters",
            serde_json::json!({"palette": null, "inputResultId": Uuid::new_v4()}),
        ),
    ] {
        let mut invalid_record = record.clone();
        invalid_record["local"][invalid.0] = invalid.1;
        fs::write(&record_path, serde_json::to_vec(&invalid_record).unwrap()).unwrap();
        projects.close();
        assert_left_out(&mut projects, &folder, result.candidate.result_id);
    }
    // Two mutually consistent but fabricated lineage fields still cannot
    // substitute for the actual imported Candidate.
    let mut invalid_record = record;
    let fabricated_id = Uuid::new_v4();
    invalid_record["local"]["parameters"]["inputResultId"] = serde_json::json!(fabricated_id);
    invalid_record["lineage"] = serde_json::json!([fabricated_id]);
    fs::write(&record_path, serde_json::to_vec(&invalid_record).unwrap()).unwrap();
    assert_left_out(&mut projects, &folder, result.candidate.result_id);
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
fn expensive_work_is_bounded_and_closed_project_lease_cancels_before_publication() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("large.png");
    image::RgbaImage::from_pixel(1024, 1024, image::Rgba([23, 45, 67, 255]))
        .save(&external)
        .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Offline").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let source = assets::import_png(&projects, scope, &external).unwrap();
    let palette = styles::save_palette(
        &projects,
        SavePaletteInput {
            editing_id: None,
            project_id: project.id,
            name: "Large palette".into(),
            colors: (0..300).map(|color| format!("#{color:06x}")).collect(),
        },
    )
    .unwrap();
    let input = ApplyPaletteLockInput {
        project_id: project.id,
        result_id: source.result_id,
        palette_id: Some(palette.id),
    };
    assert_eq!(
        editing::apply_palette_lock(&projects, input),
        Err(PaletteLockError::ProcessingLimit)
    );
    assert!(
        editing::list_palette_lock_results(&projects, scope)
            .unwrap()
            .is_empty()
    );

    let op = editing::prepare_palette_lock(
        &projects,
        ApplyPaletteLockInput {
            palette_id: None,
            ..input
        },
    )
    .unwrap();
    projects.close();
    let mut contender = Projects::default();
    assert_eq!(
        contender.open(&folder),
        Err(gameartcraft_core::projects::ProjectError::OwnershipBlocked)
    );
    assert_eq!(
        op.run(gameartcraft_core::ActionId::new()),
        Err(PaletteLockError::ProjectRequired)
    );
    contender.open(&folder).unwrap();
    assert!(
        editing::list_palette_lock_results(&contender, scope)
            .unwrap()
            .is_empty()
    );
}

#[test]
fn shared_palette_lock_contract_round_trips() {
    use gameartcraft_core::{assets::ImportedSourceInput, editing::PaletteLockResult};
    use serde_json::{Value, json};
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/palette-lock.json"
    ))
    .unwrap();
    for key in ["input", "unlockedInput"] {
        let input: ApplyPaletteLockInput = serde_json::from_value(fixture[key].clone()).unwrap();
        assert_eq!(serde_json::to_value(input).unwrap(), fixture[key]);
    }
    let list: ProjectAssetsInput = serde_json::from_value(fixture["listInput"].clone()).unwrap();
    assert_eq!(serde_json::to_value(list).unwrap(), fixture["listInput"]);
    let preview: ImportedSourceInput =
        serde_json::from_value(fixture["previewInput"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(preview).unwrap(),
        fixture["previewInput"]
    );
    let result: PaletteLockResult = serde_json::from_value(fixture["result"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(Ok::<_, PaletteLockError>(result.clone())).unwrap(),
        json!({"Ok":fixture["result"]})
    );
    assert_eq!(
        serde_json::to_value(Ok::<_, PaletteLockError>(vec![result])).unwrap(),
        json!({"Ok":[fixture["result"]]})
    );
    for code in fixture["errors"].as_array().unwrap() {
        let error: PaletteLockError = serde_json::from_value(code.clone()).unwrap();
        assert_eq!(
            serde_json::to_value(Err::<PaletteLockResult, _>(error)).unwrap(),
            json!({"Err":code})
        );
    }
}

proptest::proptest! {
    #![proptest_config(proptest::test_runner::Config::with_cases(16))]
    #[test]
    fn sixteen_bit_png_maps_only_nontransparent_rgb(
        pixels in proptest::collection::vec(proptest::array::uniform4(proptest::num::u16::ANY), 1..12),
    ) {
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join("art");
        fs::create_dir(&folder).unwrap();
        let external = root.path().join("source.png");
        let mut original = pixels;
        // Always include alpha = 0 with meaningful hidden RGB, and a partial
        // alpha value that cannot be represented in 8 bits.
        original.extend([[17, 18, 19, 0], [60000, 60000, 60000, 1]]);
        let image = image::ImageBuffer::<image::Rgba<u16>,_>::from_raw(
            original.len() as u32, 1, original.iter().flatten().copied().collect::<Vec<_>>()
        ).unwrap();
        image.save(&external).unwrap();
        let bytes = fs::read(&external).unwrap();
        let mut projects = Projects::default();
        let project = projects.create(&folder, "16 bit").unwrap();
        let source = assets::import_png(&projects, ProjectAssetsInput { project_id: project.id }, &external).unwrap();
        let palette = styles::save_palette(&projects, SavePaletteInput {
            editing_id: None,
            project_id: project.id, name: "Black and white".into(), colors: vec!["#000000".into(), "#FFFFFF".into()],
        }).unwrap();
        let result = editing::apply_palette_lock(&projects, ApplyPaletteLockInput {
            project_id: project.id, result_id: source.result_id, palette_id: Some(palette.id),
        }).unwrap();
        let decoded = image::open(folder.join(result.candidate.image_path)).unwrap().into_rgba16();
        for (pixel, original) in decoded.pixels().zip(original) {
            proptest::prop_assert_eq!(pixel.0[3], original[3]);
            if original[3] == 0 {
                proptest::prop_assert_eq!(pixel.0, original);
            } else {
                proptest::prop_assert!(pixel.0[..3] == [0;3] || pixel.0[..3] == [u16::MAX;3]);
            }
        }
        proptest::prop_assert_eq!(fs::read(folder.join(source.image_path)).unwrap(), bytes);
    }
}

#[test]
fn palette_edit_preview_keeps_actual_dimensions_beyond_gallery_thumbnail() {
    use gameartcraft_core::assets::ImportedSourceInput;
    use image::{Rgba, RgbaImage};

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("palette.png");
    let image = RgbaImage::from_fn(320, 96, |x, y| Rgba([(x % 251) as u8, y as u8, 20, 127]));
    image.save(&external).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Palette").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let result = editing::apply_palette_lock(
        &projects,
        ApplyPaletteLockInput {
            project_id: project.id,
            result_id: source.result_id,
            palette_id: None,
        },
    )
    .unwrap();
    let preview = editing::palette_lock_preview(
        &projects,
        ImportedSourceInput {
            project_id: project.id,
            result_id: result.candidate.result_id,
        },
    )
    .unwrap();
    let decoded = image::load_from_memory(&preview).unwrap().into_rgba8();
    assert_eq!(decoded.dimensions(), (320, 96));
    assert!(decoded == image);
}

#[test]
fn palette_remap_previews_without_publication_then_saves_exact_pixels_to_a_new_candidate() {
    use gameartcraft_core::editing::{
        ApplyPaletteRemapInput, PaletteRemapError, PaletteRemapInput,
    };

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    let original = include_bytes!("fixtures/palette-lock.png");
    fs::write(&external, original).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Remap").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let source = assets::import_png(&projects, scope, &external).unwrap();
    let palette = styles::save_palette(
        &projects,
        SavePaletteInput {
            editing_id: None,
            project_id: project.id,
            name: "Blue and black".into(),
            colors: vec!["#000000".into(), "#0000FF".into()],
        },
    )
    .unwrap();
    let input = PaletteRemapInput {
        project_id: project.id,
        result_id: source.result_id,
        palette_id: palette.id,
    };
    let original_record = fs::read(folder.join(&source.record_path)).unwrap();
    assert_eq!(
        editing::preview_palette_remap(
            &projects,
            PaletteRemapInput {
                palette_id: Uuid::new_v4(),
                ..input
            }
        )
        .unwrap_err(),
        PaletteRemapError::PaletteUnavailable
    );
    assert_eq!(
        editing::preview_palette_remap(
            &projects,
            PaletteRemapInput {
                project_id: Uuid::new_v4(),
                ..input
            }
        )
        .unwrap_err(),
        PaletteRemapError::ProjectRequired
    );
    let preview = editing::preview_palette_remap(&projects, input).unwrap();
    assert!(preview.changed);
    assert_eq!(
        image::load_from_memory(&preview.before_png)
            .unwrap()
            .into_rgba8(),
        image::load_from_memory(original).unwrap().into_rgba8()
    );
    let expected = vec![0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 127, 17, 18, 19, 0];
    assert_eq!(
        image::load_from_memory(&preview.after_png)
            .unwrap()
            .into_rgba8()
            .into_raw(),
        expected
    );
    assert!(
        editing::list_palette_remap_results(&projects, scope)
            .unwrap()
            .is_empty()
    );
    assert_eq!(fs::read_dir(folder.join("assets")).unwrap().count(), 1);
    assert_eq!(
        editing::apply_palette_remap(
            &projects,
            ApplyPaletteRemapInput {
                remap: input,
                expected_sha256: "0".repeat(64),
            }
        ),
        Err(PaletteRemapError::StalePreview)
    );
    assert_eq!(fs::read_dir(folder.join("assets")).unwrap().count(), 1);
    let result = editing::apply_palette_remap(
        &projects,
        ApplyPaletteRemapInput {
            remap: input,
            expected_sha256: preview.sha256.clone(),
        },
    )
    .unwrap();
    assert_ne!(result.candidate.result_id, source.result_id);
    assert_eq!(result.candidate.source_id, source.source_id);
    assert_eq!(result.input_result_id, source.result_id);
    assert_eq!(result.palette, palette);
    assert_eq!(
        fs::read(folder.join(&result.candidate.image_path)).unwrap(),
        preview.after_png
    );
    assert_eq!(fs::read(folder.join(&source.image_path)).unwrap(), original);
    assert_eq!(
        fs::read(folder.join(&source.record_path)).unwrap(),
        original_record
    );
    assert_eq!(fs::read(&external).unwrap(), original);
    let record: serde_json::Value =
        serde_json::from_slice(&fs::read(folder.join(&result.candidate.record_path)).unwrap())
            .unwrap();
    assert_eq!(record["local"]["operation"], "paletteRemap");
    assert_eq!(record["local"]["algorithmVersion"], "1");
    assert_eq!(
        record["local"]["parameters"]["palette"],
        serde_json::json!(palette)
    );
    assert_eq!(
        record["local"]["parameters"]["inputResultId"],
        serde_json::json!(source.result_id)
    );
    assert!(record["assetId"].is_null());
    assert!(record["revisionId"].is_null());
    assert!(
        editing::list_palette_lock_results(&projects, scope)
            .unwrap()
            .is_empty()
    );
    let remap_again = PaletteRemapInput {
        result_id: result.candidate.result_id,
        ..input
    };
    let unchanged = editing::preview_palette_remap(&projects, remap_again).unwrap();
    assert!(!unchanged.changed);
    assert_eq!(unchanged.before_png, unchanged.after_png);
    assert_eq!(
        editing::apply_palette_remap(
            &projects,
            ApplyPaletteRemapInput {
                remap: remap_again,
                expected_sha256: unchanged.sha256,
            }
        ),
        Err(PaletteRemapError::NoChanges)
    );
    assert_eq!(fs::read_dir(folder.join("assets")).unwrap().count(), 2);
    projects.close();
    projects.open(&folder).unwrap();
    assert_eq!(
        editing::list_palette_remap_results(&projects, scope).unwrap(),
        vec![result.clone()]
    );
    let saved = editing::palette_remap_preview(
        &projects,
        assets::ImportedSourceInput {
            project_id: project.id,
            result_id: result.candidate.result_id,
        },
    )
    .unwrap();
    assert_eq!(
        image::load_from_memory(&saved)
            .unwrap()
            .into_rgba8()
            .into_raw(),
        expected
    );

    let regridded = editing::apply_pixel_grid(
        &projects,
        editing::ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
            colors: None,
            trim: false,
            project_id: project.id,
            result_id: result.candidate.result_id,
            target_size: gameartcraft_core::generation::TargetSize {
                width: result.candidate.width,
                height: result.candidate.height,
            },
            manual_grid: Some(editing::PixelGrid {
                pitch_x: 1.0,
                pitch_y: 1.0,
                phase_x: 0.0,
                phase_y: 0.0,
            }),
            fit: editing::GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
        },
    )
    .unwrap();
    let pixels = image::open(folder.join(&regridded.candidate.image_path))
        .unwrap()
        .into_rgba8();
    assert_eq!(
        pixels.into_raw(),
        [0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 0]
    );
    assert_eq!(
        regridded.settings.input_result_id,
        result.candidate.result_id
    );
    assert_eq!(regridded.candidate.source_id, source.source_id);

    // Exercise a portable v1 fixture with distinct timestamps, including
    // a legacy record without createdAt. Assign times opposite to UUID
    // path order so the expected result never depends on random UUIDs.
    let mut history = vec![result];
    for _ in 0..2 {
        history.push(
            editing::apply_palette_remap(
                &projects,
                ApplyPaletteRemapInput {
                    remap: input,
                    expected_sha256: preview.sha256.clone(),
                },
            )
            .unwrap(),
        );
    }
    projects.close();
    history.sort_by(|a, b| a.candidate.record_path.cmp(&b.candidate.record_path));
    for (entry, created_at) in history.iter().zip([
        None,
        Some("2026-12-10T12:00:00Z"),
        Some("2026-12-11T12:00:00Z"),
    ]) {
        let path = folder.join(&entry.candidate.record_path);
        let mut record: serde_json::Value =
            serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
        match created_at {
            Some(date) => record["createdAt"] = serde_json::json!(date),
            None => {
                record.as_object_mut().unwrap().remove("createdAt");
            }
        }
        fs::write(path, serde_json::to_vec(&record).unwrap()).unwrap();
    }
    projects.open(&folder).unwrap();
    history.reverse();
    assert_eq!(
        editing::list_palette_remap_results(&projects, scope).unwrap(),
        history
    );
    // One unrelated unreadable record must not hide the verified results.
    let listed = editing::list_palette_remap_results(&projects, scope).unwrap();
    let damaged = folder
        .join(&listed[0].candidate.record_path)
        .with_file_name("damaged.generation.json");
    fs::write(damaged, b"{").unwrap();
    assert_eq!(
        editing::list_palette_remap_results(&projects, scope).unwrap(),
        listed
    );
}

#[test]
fn a_grid_step_after_a_palette_step_still_corrects_the_approved_revision() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    fs::write(&external, include_bytes!("fixtures/palette-lock.png")).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Palette lineage").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let source = assets::import_png(&projects, scope, &external).unwrap();
    let approve = |candidate: &gameartcraft_core::jobs::Candidate, correction_parent| {
        let name = match correction_parent {
            None => Some("Test Asset".into()),
            Some(_) => None,
        };
        assets::approve(
            &projects,
            assets::ApprovalInput {
                project_id: project.id,
                result_id: candidate.result_id,
                expected_sha256: candidate.sha256.clone(),
                prepared: None,
                correction_parent,
                name,
                tags: vec![],
                operation_id: None,
            },
        )
        .unwrap()
    };
    let approved = approve(&source, None);
    let palette = styles::save_palette(
        &projects,
        SavePaletteInput {
            editing_id: None,
            project_id: project.id,
            name: "Blue and black".into(),
            colors: vec!["#000000".into(), "#0000FF".into()],
        },
    )
    .unwrap();
    let remap = editing::PaletteRemapInput {
        project_id: project.id,
        result_id: approved.revision.result_id,
        palette_id: palette.id,
    };
    let preview = editing::preview_palette_remap(&projects, remap).unwrap();
    let recolored = editing::apply_palette_remap(
        &projects,
        editing::ApplyPaletteRemapInput {
            remap,
            expected_sha256: preview.sha256,
        },
    )
    .unwrap()
    .candidate;
    let corrected = editing::apply_pixel_grid(
        &projects,
        editing::ApplyPixelGridInput {
            colors: None,
            trim: false,
            sampling: None,
            guide_revision_id: None,
            project_id: project.id,
            result_id: recolored.result_id,
            target_size: gameartcraft_core::generation::TargetSize {
                width: recolored.width,
                height: recolored.height,
            },
            manual_grid: Some(editing::PixelGrid {
                pitch_x: 1.0,
                pitch_y: 1.0,
                phase_x: 0.0,
                phase_y: 0.0,
            }),
            fit: editing::GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
        },
    )
    .unwrap()
    .candidate;
    let next = approve(
        &corrected,
        Some(gameartcraft_core::generation::RevisionReference {
            asset_id: approved.asset_id,
            revision_id: approved.revision_id,
            source_id: approved.revision.source_id,
            sha256: approved.revision.sha256.clone(),
        }),
    );
    assert_eq!(next.asset_id, approved.asset_id);
    assert_ne!(next.revision_id, approved.revision_id);
}

#[test]
fn shared_palette_remap_contract_round_trips() {
    use gameartcraft_core::editing::{
        ApplyPaletteRemapInput, PaletteRemapError, PaletteRemapInput, PaletteRemapResult,
    };
    use serde_json::{Value, json};
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/palette-remap.json"
    ))
    .unwrap();
    let input: PaletteRemapInput = serde_json::from_value(fixture["input"].clone()).unwrap();
    assert_eq!(serde_json::to_value(input).unwrap(), fixture["input"]);
    let apply: ApplyPaletteRemapInput =
        serde_json::from_value(fixture["applyInput"].clone()).unwrap();
    assert_eq!(serde_json::to_value(apply).unwrap(), fixture["applyInput"]);
    let result: PaletteRemapResult = serde_json::from_value(fixture["result"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(Ok::<_, PaletteRemapError>(result.clone())).unwrap(),
        json!({"Ok": fixture["result"]})
    );
    assert_eq!(
        serde_json::to_value(Ok::<_, PaletteRemapError>(vec![result])).unwrap(),
        json!({"Ok": [fixture["result"]]})
    );
    for code in fixture["errors"].as_array().unwrap() {
        let error: PaletteRemapError = serde_json::from_value(code.clone()).unwrap();
        assert_eq!(serde_json::to_value(error).unwrap(), *code);
    }
    assert!(
        serde_json::from_value::<PaletteRemapInput>(
            json!({"projectId":input.project_id,"resultId":input.result_id,"paletteId":null})
        )
        .is_err()
    );
}

#[test]
fn queued_remap_listing_retains_the_project_lease_and_is_cancelled_on_close() {
    let root = tempfile::tempdir().unwrap();
    let mut projects = Projects::default();
    let project = projects.create(root.path(), "Remap history").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let listing = editing::prepare_palette_remap_list(&projects, scope).unwrap();
    projects.close();
    assert_eq!(
        projects.open(root.path()),
        Err(gameartcraft_core::projects::ProjectError::OwnershipBlocked)
    );
    assert_eq!(
        listing.run(),
        Err(editing::PaletteRemapError::ProjectRequired)
    );
    projects.open(root.path()).unwrap();
    assert!(
        editing::list_palette_remap_results(&projects, scope)
            .unwrap()
            .is_empty()
    );
}

#[test]
fn lock_and_remap_use_only_the_requested_palette() {
    use gameartcraft_core::editing::{
        ApplyPaletteRemapInput, PaletteRemapError, PaletteRemapInput,
    };

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("colors.png");
    fs::write(&external, include_bytes!("fixtures/palette-lock.png")).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Offline").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let palette = styles::save_palette(
        &projects,
        SavePaletteInput {
            editing_id: None,
            project_id: project.id,
            name: "Ember".into(),
            colors: vec!["#FF0000".into()],
        },
    )
    .unwrap();
    let broken = Uuid::new_v4();
    let damaged_path = folder.join(format!("palettes/{broken}.json"));
    let bytes = b"{";
    fs::write(&damaged_path, bytes).unwrap();

    let lock = ApplyPaletteLockInput {
        project_id: project.id,
        result_id: source.result_id,
        palette_id: Some(broken),
    };
    assert_eq!(
        editing::apply_palette_lock(&projects, lock),
        Err(PaletteLockError::PaletteUnavailable)
    );
    let remap = PaletteRemapInput {
        project_id: project.id,
        result_id: source.result_id,
        palette_id: broken,
    };
    assert_eq!(
        editing::preview_palette_remap(&projects, remap).unwrap_err(),
        PaletteRemapError::PaletteUnavailable
    );
    assert_eq!(
        editing::apply_palette_remap(
            &projects,
            ApplyPaletteRemapInput {
                remap,
                expected_sha256: "a".repeat(64),
            }
        ),
        Err(PaletteRemapError::PaletteUnavailable)
    );

    let locked = editing::apply_palette_lock(
        &projects,
        ApplyPaletteLockInput {
            palette_id: Some(palette.id),
            ..lock
        },
    )
    .unwrap();
    assert_eq!(locked.palette.as_ref(), Some(&palette));
    let remap = PaletteRemapInput {
        palette_id: palette.id,
        ..remap
    };
    let preview = editing::preview_palette_remap(&projects, remap).unwrap();
    let remapped = editing::apply_palette_remap(
        &projects,
        ApplyPaletteRemapInput {
            remap,
            expected_sha256: preview.sha256,
        },
    )
    .unwrap();
    assert_eq!(remapped.palette, palette);
    assert_eq!(fs::read(damaged_path).unwrap(), bytes);
}
