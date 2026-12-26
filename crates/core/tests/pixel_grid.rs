#![cfg(any(unix, windows))]

use gameartcraft_core::{
    assets::{self, ApprovalInput, ProjectAssetsInput},
    editing::{self, ApplyPixelGridInput, GridFit, PixelGridError},
    exports::{self, WritePngInput},
    generation::TargetSize,
    projects::Projects,
};
use image::{Rgba, RgbaImage};
use std::fs;

#[test]
fn soft_32_pixel_grid_is_corrected_from_the_immutable_source() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    let colors = [Rgba([230, 40, 30, 255]), Rgba([0; 4])];
    // Versioned fixture with softened outermost cell pixels, but stable cell centers.
    let original = include_bytes!("fixtures/pixel-grid-soft.png");
    fs::write(&external, original).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Grid").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let source = assets::import_png(&projects, scope, &external).unwrap();
    let result = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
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
        },
    )
    .unwrap();
    let decoded = image::open(folder.join(&result.candidate.image_path))
        .unwrap()
        .into_rgba8();
    assert_eq!(decoded.dimensions(), (32, 32));
    for (x, y, pixel) in decoded.enumerate_pixels() {
        assert_eq!(*pixel, colors[((x + y) % 2) as usize]);
    }
    assert_eq!(result.candidate.source_id, source.source_id);
    assert_ne!(result.candidate.result_id, source.result_id);
    assert_eq!(fs::read(folder.join(&source.image_path)).unwrap(), original);
    assert_eq!(fs::read(external).unwrap(), original);
}

#[test]
fn an_explicit_approved_guide_is_pinned_and_used_only_with_supported_edges() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Grid guide").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let guide_path = root.path().join("guide.png");
    RgbaImage::from_pixel(8, 8, Rgba([30, 40, 50, 255]))
        .save(&guide_path)
        .unwrap();
    let guide = assets::import_png(&projects, scope, &guide_path).unwrap();
    let target_size = TargetSize {
        width: 8,
        height: 8,
    };
    let input = ApplyPixelGridInput {
        sampling: None,
        guide_revision_id: Some(guide.result_id),
        project_id: project.id,
        result_id: guide.result_id,
        target_size,
        manual_grid: None,
        fit: GridFit::Pad,
        palette_id: None,
        alpha_threshold: None,
    };
    assert!(matches!(
        editing::preview_pixel_grid(&projects, input),
        Err(PixelGridError::GuideUnavailable)
    ));
    let approved = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: guide.result_id,
            expected_sha256: guide.sha256.clone(),
            correction_parent: None,
            prepared: None,
            name: Some("Approved grid guide".into()),
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap();

    let output = root.path().join("source.png");
    RgbaImage::from_fn(32, 32, |x, y| {
        let value = if (x / 4 + y / 4) % 2 == 0 { 0 } else { 255 };
        Rgba([value, value, value, 255])
    })
    .save(&output)
    .unwrap();
    let source = assets::import_png(&projects, scope, &output).unwrap();
    let guided = ApplyPixelGridInput {
        guide_revision_id: Some(approved.revision_id),
        result_id: source.result_id,
        ..input
    };
    let saved = editing::apply_pixel_grid(&projects, guided).unwrap();
    let measured = saved.settings.detected_grid.unwrap();
    assert_eq!((measured.pitch_x, measured.pitch_y), (4.0, 4.0));
    let evidence = saved.settings.guide.as_ref().unwrap();
    assert_eq!(evidence.revision.revision_id, approved.revision_id);
    assert_eq!(evidence.revision.sha256, guide.sha256);
    assert_eq!(evidence.logical_size, target_size);
    let blank = editing::preview_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            result_id: guide.result_id,
            ..guided
        },
    )
    .unwrap();
    assert!(blank.metadata.settings.detected_grid.is_none());
    projects.close();
    projects.open(&folder).unwrap();
    assert!(
        editing::list_pixel_grid_results(&projects, scope)
            .unwrap()
            .contains(&saved)
    );
}

#[test]
fn uncertain_source_can_be_adjusted_and_exported_at_exact_grid_sizes() {
    use gameartcraft_core::assets::ImportedSourceInput;
    use gameartcraft_core::editing::{PixelGrid, PixelGridError};
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("uncertain.png");
    // No repeated lines, opaque red left half, transparent hidden blue right.
    let image = RgbaImage::from_fn(8, 4, |x, _| {
        if x < 4 {
            Rgba([220, 0, 0, 255])
        } else {
            Rgba([0, 0, 255, 0])
        }
    });
    image.save(&external).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Grid").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let source = assets::import_png(&projects, scope, &external).unwrap();
    let source_bytes = fs::read(folder.join(&source.image_path)).unwrap();
    let identity = ImportedSourceInput {
        project_id: project.id,
        result_id: source.result_id,
    };
    assert_eq!(
        editing::inspect_pixel_grid(&projects, identity)
            .unwrap()
            .detected_grid,
        None
    );
    let input = ApplyPixelGridInput {
        sampling: None,
        guide_revision_id: None,
        project_id: project.id,
        result_id: source.result_id,
        target_size: TargetSize {
            width: 16,
            height: 16,
        },
        manual_grid: Some(PixelGrid {
            pitch_x: 2.0,
            pitch_y: 2.0,
            phase_x: 0.0,
            phase_y: 0.0,
        }),
        fit: GridFit::Pad,
        palette_id: None,
        alpha_threshold: None,
    };
    for size in [16, 32, 64, 128] {
        let result = editing::apply_pixel_grid(
            &projects,
            ApplyPixelGridInput {
                target_size: TargetSize {
                    width: size,
                    height: size,
                },
                ..input
            },
        )
        .unwrap();
        assert_eq!(result.settings.detected_grid, None);
        assert_eq!(result.settings.manual_grid, input.manual_grid);
        assert!(!result.settings.silhouette_cropped);
        let approval = assets::approve(
            &projects,
            ApprovalInput {
                project_id: project.id,
                result_id: result.candidate.result_id,
                expected_sha256: result.candidate.sha256,
                correction_parent: None,
                prepared: None,
                name: Some("Test Asset".into()),
                tags: vec![],
                operation_id: None,
            },
        )
        .unwrap();
        let path = root.path().join(format!("grid-{size}.png"));
        let receipt = exports::prepare_png_export(
            &projects,
            WritePngInput {
                project_id: project.id,
                revision_id: approval.revision_id,
            },
        )
        .unwrap()
        .run(&path, None)
        .unwrap();
        assert!(receipt.validation.alpha.has_transparent_pixels);
        let decoded = image::open(path).unwrap().into_rgba8();
        assert_eq!(decoded.dimensions(), (size, size));
        assert_eq!(decoded.get_pixel(0, 0).0, [0; 4]);
        assert_eq!(decoded.get_pixel(size / 4, size / 2).0, [220, 0, 0, 255]);
        assert_eq!(decoded.get_pixel(size * 3 / 4, size / 2).0, [0; 4]);
    }
    let cropped = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            fit: GridFit::Crop,
            ..input
        },
    )
    .unwrap();
    assert!(cropped.settings.silhouette_cropped);
    let shifted = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            manual_grid: Some(PixelGrid {
                pitch_x: 2.0,
                pitch_y: 2.0,
                phase_x: 1.0,
                phase_y: 1.0,
            }),
            ..input
        },
    )
    .unwrap();
    assert_ne!(shifted.candidate.sha256, cropped.candidate.sha256);
    assert_eq!(
        editing::apply_pixel_grid(
            &projects,
            ApplyPixelGridInput {
                manual_grid: Some(PixelGrid {
                    pitch_x: 0.0,
                    pitch_y: 2.0,
                    phase_x: 0.0,
                    phase_y: 0.0
                }),
                ..input
            }
        ),
        Err(PixelGridError::InvalidGrid)
    );
    let first = editing::apply_pixel_grid(&projects, input).unwrap();
    let repeated = editing::apply_pixel_grid(&projects, input).unwrap();
    assert_eq!(first.candidate.sha256, repeated.candidate.sha256);
    assert_eq!(
        fs::read(folder.join(&source.image_path)).unwrap(),
        source_bytes
    );
    projects.close();
    assert_eq!(projects.open(&folder).unwrap().generation_records.len(), 13);
    let results = editing::list_pixel_grid_results(&projects, scope).unwrap();
    assert_eq!(results.len(), 8);
    let preview = editing::prepare_grid_result_preview(
        &projects,
        ImportedSourceInput {
            project_id: project.id,
            result_id: first.candidate.result_id,
        },
    )
    .unwrap()
    .run()
    .unwrap();
    assert_eq!(
        image::load_from_memory(&preview)
            .unwrap()
            .into_rgba8()
            .dimensions(),
        (16, 16)
    );
}

#[test]
fn grid_preparation_optionally_applies_saved_palette_and_alpha_threshold() {
    use gameartcraft_core::styles::{self, SavePaletteInput};
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    RgbaImage::from_fn(4, 4, |x, _| {
        if x < 2 {
            Rgba([230, 10, 5, 200])
        } else {
            Rgba([5, 10, 230, 90])
        }
    })
    .save(&external)
    .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Grid").unwrap();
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
            name: "Red".into(),
            colors: vec!["#FF0000".into(), "#0000FF".into()],
        },
    )
    .unwrap();
    let broken = uuid::Uuid::new_v4();
    let damaged_path = folder.join(format!("palettes/{broken}.json"));
    fs::write(&damaged_path, b"{").unwrap();
    let input = ApplyPixelGridInput {
        sampling: None,
        guide_revision_id: None,
        project_id: project.id,
        result_id: source.result_id,
        target_size: TargetSize {
            width: 16,
            height: 16,
        },
        manual_grid: None,
        fit: GridFit::Pad,
        palette_id: Some(palette.id),
        alpha_threshold: Some(128),
    };
    let damaged_input = ApplyPixelGridInput {
        palette_id: Some(broken),
        ..input
    };
    assert_eq!(
        editing::apply_pixel_grid(&projects, damaged_input).unwrap_err(),
        editing::PixelGridError::PaletteUnavailable
    );
    let result = editing::apply_pixel_grid(&projects, input).unwrap();
    assert_eq!(fs::read(damaged_path).unwrap(), b"{");
    assert_eq!(result.settings.palette, Some(palette));
    let decoded = image::open(folder.join(&result.candidate.image_path))
        .unwrap()
        .into_rgba8();
    assert_eq!(decoded.get_pixel(2, 8).0, [255, 0, 0, 255]);
    assert_eq!(decoded.get_pixel(12, 8)[3], 0);
}

#[test]
fn roundtrips_shared_pixel_grid_contract() {
    use gameartcraft_core::editing::{
        GridInspection, GridPreviewMetadata, PixelGridError, PixelGridResult, SavePixelGridInput,
    };
    use serde_json::json;
    let fixture: serde_json::Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/pixel-grid.json"
    ))
    .unwrap();
    let input: ApplyPixelGridInput = serde_json::from_value(fixture["input"].clone()).unwrap();
    assert_eq!(serde_json::to_value(input).unwrap(), fixture["input"]);
    let save: SavePixelGridInput = serde_json::from_value(fixture["saveInput"].clone()).unwrap();
    assert_eq!(serde_json::to_value(save).unwrap(), fixture["saveInput"]);
    assert!(
        serde_json::from_value::<SavePixelGridInput>(json!({"grid": fixture["input"]})).is_err()
    );
    let inspection: GridInspection = serde_json::from_value(fixture["inspection"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(Ok::<_, PixelGridError>(inspection)).unwrap(),
        json!({"Ok": fixture["inspection"]})
    );
    let revision: GridInspection =
        serde_json::from_value(fixture["revisionInspection"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(revision).unwrap(),
        fixture["revisionInspection"]
    );
    let result: PixelGridResult = serde_json::from_value(fixture["result"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(Ok::<_, PixelGridError>(result.clone())).unwrap(),
        json!({"Ok": fixture["result"]})
    );
    assert_eq!(
        serde_json::to_value(Ok::<_, PixelGridError>(vec![result])).unwrap(),
        json!({"Ok": [fixture["result"]]})
    );
    let preview: GridPreviewMetadata =
        serde_json::from_value(fixture["previewMetadata"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(Ok::<_, PixelGridError>(preview)).unwrap(),
        json!({"Ok": fixture["previewMetadata"]})
    );
    let mut prepared = fixture["previewMetadata"].clone();
    prepared["preparationInput"] = fixture["result"]["candidate"].clone();
    let preview: GridPreviewMetadata = serde_json::from_value(prepared.clone()).unwrap();
    assert_eq!(serde_json::to_value(preview).unwrap(), prepared);
    let mut fractional_input = fixture["input"].clone();
    fractional_input["manualGrid"] = fixture["fractionalGrid"].clone();
    let input: ApplyPixelGridInput = serde_json::from_value(fractional_input.clone()).unwrap();
    assert_eq!(serde_json::to_value(input).unwrap(), fractional_input);
    let mut fractional_inspection = fixture["inspection"].clone();
    fractional_inspection["detectedGrid"] = fixture["fractionalGrid"].clone();
    let inspection: GridInspection = serde_json::from_value(fractional_inspection.clone()).unwrap();
    assert_eq!(
        serde_json::to_value(inspection).unwrap(),
        fractional_inspection
    );
    let mut fractional_result = fixture["result"].clone();
    fractional_result["settings"]["manualGrid"] = fixture["fractionalGrid"].clone();
    fractional_result["settings"]["detectedGrid"] = fixture["fractionalGrid"].clone();
    let result: PixelGridResult = serde_json::from_value(fractional_result.clone()).unwrap();
    assert_eq!(serde_json::to_value(result).unwrap(), fractional_result);
    for code in fixture["errors"].as_array().unwrap() {
        let error: PixelGridError = serde_json::from_value(code.clone()).unwrap();
        assert_eq!(
            serde_json::to_value(Err::<GridPreviewMetadata, _>(error)).unwrap(),
            json!({"Err": code})
        );
        assert_eq!(
            serde_json::to_value(Err::<PixelGridResult, _>(error)).unwrap(),
            json!({"Err": code})
        );
    }
}

#[test]
fn crop_warning_considers_the_original_visible_silhouette_not_only_sampled_centers() {
    use gameartcraft_core::editing::PixelGrid;
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    RgbaImage::from_fn(8, 4, |x, y| {
        if (x, y) == (0, 0) {
            Rgba([255, 0, 0, 255])
        } else {
            Rgba([0; 4])
        }
    })
    .save(&external)
    .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Grid").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let result = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
            project_id: project.id,
            result_id: source.result_id,
            target_size: TargetSize {
                width: 16,
                height: 16,
            },
            manual_grid: Some(PixelGrid {
                pitch_x: 2.0,
                pitch_y: 2.0,
                phase_x: 0.0,
                phase_y: 0.0,
            }),
            fit: GridFit::Crop,
            palette_id: None,
            alpha_threshold: None,
        },
    )
    .unwrap();
    assert!(result.settings.silhouette_cropped);
}

#[test]
fn uncertain_area_sampling_sharpens_within_each_cells_visible_colors() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    let levels = [30, 90, 60, 130, 190, 160, 240, 240, 240];
    let image = RgbaImage::from_fn(9, 3, |x, _| {
        let level = levels[x as usize];
        Rgba([level, 255 - level, level / 2, 255])
    });
    image.save(&external).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Area Sampling").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let source = assets::import_png(&projects, scope, &external).unwrap();
    let input = ApplyPixelGridInput {
        sampling: None,
        guide_revision_id: None,
        project_id: project.id,
        result_id: source.result_id,
        target_size: TargetSize {
            width: 3,
            height: 1,
        },
        manual_grid: None,
        fit: GridFit::Pad,
        palette_id: None,
        alpha_threshold: None,
    };
    let result = editing::apply_pixel_grid(&projects, input).unwrap();
    assert_eq!(result.settings.detected_grid, None);
    let output = fs::read(folder.join(&result.candidate.image_path)).unwrap();
    let decoded = image::load_from_memory(&output).unwrap().into_rgba8();
    assert_eq!(decoded.dimensions(), (3, 1));
    assert!(i16::from(decoded.get_pixel(1, 0)[0]) - i16::from(decoded.get_pixel(0, 0)[0]) > 100);
    for (x, _, pixel) in decoded.enumerate_pixels() {
        for c in 0..4 {
            let cell = (x * 3..x * 3 + 3).map(|sx| image.get_pixel(sx, 0)[c]);
            assert!((cell.clone().min().unwrap()..=cell.max().unwrap()).contains(&pixel[c]));
        }
    }
    assert_eq!(decoded.get_pixel(2, 0), image.get_pixel(6, 0));

    let one_to_one = editing::preview_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            target_size: TargetSize {
                width: 9,
                height: 3,
            },
            ..input
        },
    )
    .unwrap();
    assert_eq!(one_to_one.metadata.settings.detected_grid, None);
    assert_eq!(
        image::load_from_memory(&one_to_one.target_png)
            .unwrap()
            .into_rgba8(),
        image
    );
    let repeated = editing::apply_pixel_grid(&projects, input).unwrap();
    assert_eq!(
        fs::read(folder.join(&repeated.candidate.image_path)).unwrap(),
        output
    );
    let record: serde_json::Value =
        serde_json::from_slice(&fs::read(folder.join(&result.candidate.record_path)).unwrap())
            .unwrap();
    assert_eq!(record["local"]["algorithmVersion"], "4");
}

#[test]
fn legacy_grid_records_reopen_and_an_untouched_revision_keeps_its_png_and_version() {
    use editing::{ApplyPaletteRemapInput, PaletteRemapInput};
    use gameartcraft_core::{
        assets::{ImportedSourceInput, PreparedApproval},
        styles::{self, SavePaletteInput},
    };
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    fs::write(&external, include_bytes!("fixtures/pixel-grid-soft.png")).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Legacy Grid").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let source = assets::import_png(&projects, scope, &external).unwrap();
    let input = ApplyPixelGridInput {
        sampling: None,
        guide_revision_id: None,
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
    let saved = editing::apply_pixel_grid(&projects, input).unwrap();
    let preview = editing::preview_pixel_grid(&projects, input).unwrap();
    let approved = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: source.result_id,
            expected_sha256: source.sha256,
            correction_parent: None,
            prepared: Some(PreparedApproval {
                request: input,
                metadata: preview.metadata,
            }),
            name: Some("Legacy Asset".into()),
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap();
    let palette = styles::save_palette(
        &projects,
        SavePaletteInput {
            editing_id: None,
            project_id: project.id,
            name: "Blue".into(),
            colors: vec!["#0000FF".into(), "#0088FF".into()],
        },
    )
    .unwrap();
    let remap = PaletteRemapInput {
        project_id: project.id,
        result_id: source.result_id,
        palette_id: palette.id,
    };
    let remap_preview = editing::preview_palette_remap(&projects, remap).unwrap();
    let remapped = editing::apply_palette_remap(
        &projects,
        ApplyPaletteRemapInput {
            remap,
            expected_sha256: remap_preview.sha256,
        },
    )
    .unwrap();
    let remapped_grid = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            result_id: remapped.candidate.result_id,
            ..input
        },
    )
    .unwrap();
    let revision_path = folder.join(&approved.revision.image_path);
    let revision_png = fs::read(&revision_path).unwrap();
    assert_eq!(revision_png, preview.target_png);
    projects.close();

    // This trusted grid has the same stored pixels under the legacy algorithms.
    let mut legacy_records = Vec::new();
    for (path, current, legacy) in [
        (&saved.candidate.record_path, "4", "2"),
        (&approved.revision.record_path, "4", "2"),
        (&remapped_grid.candidate.record_path, "5", "3"),
    ] {
        let path = folder.join(path);
        let mut record: serde_json::Value =
            serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
        assert_eq!(record["local"]["algorithmVersion"], current);
        record["local"]["algorithmVersion"] = serde_json::json!(legacy);
        let bytes = serde_json::to_vec(&record).unwrap();
        fs::write(&path, &bytes).unwrap();
        legacy_records.push((path, bytes));
    }

    projects.open(&folder).unwrap();
    let results = editing::list_pixel_grid_results(&projects, scope).unwrap();
    assert!(results.contains(&saved));
    assert!(results.contains(&remapped_grid));
    let revision_input = ApplyPixelGridInput {
        result_id: approved.revision.result_id,
        ..input
    };
    let inspection = editing::inspect_pixel_grid(
        &projects,
        ImportedSourceInput {
            project_id: project.id,
            result_id: revision_input.result_id,
        },
    )
    .unwrap();
    assert!(inspection.starting_settings.is_some());
    let untouched = editing::preview_pixel_grid(&projects, revision_input).unwrap();
    assert_eq!(untouched.target_png, revision_png);
    let untouched_saved = editing::apply_pixel_grid(&projects, revision_input).unwrap();
    let record: serde_json::Value = serde_json::from_slice(
        &fs::read(folder.join(&untouched_saved.candidate.record_path)).unwrap(),
    )
    .unwrap();
    assert_eq!(record["local"]["algorithmVersion"], "2");
    assert_eq!(fs::read(revision_path).unwrap(), revision_png);
    for (path, bytes) in legacy_records {
        assert_eq!(fs::read(path).unwrap(), bytes);
    }
}

#[test]
fn uncertain_area_sampling_keeps_sixteen_bit_color_with_binary_alpha() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    let mut image = image::ImageBuffer::from_pixel(2, 2, Rgba([34_567_u16, 123, 45, 60_000]));
    image.put_pixel(1, 1, Rgba([0, 60_000, 32_000, 0]));
    image.save(&external).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Grid").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let result = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
            project_id: project.id,
            result_id: source.result_id,
            target_size: TargetSize {
                width: 1,
                height: 1,
            },
            manual_grid: None,
            fit: GridFit::Crop,
            palette_id: None,
            alpha_threshold: None,
        },
    )
    .unwrap();
    let image = image::open(folder.join(&result.candidate.image_path)).unwrap();
    assert_eq!(image.color(), image::ColorType::Rgba16);
    assert_eq!(
        image.into_rgba16().get_pixel(0, 0).0,
        [34_567, 123, 45, u16::MAX]
    );
    let scaled = editing::apply_integer_scale(
        &projects,
        editing::ApplyIntegerScaleInput {
            project_id: project.id,
            result_id: result.candidate.result_id,
            factor: 3,
        },
    )
    .unwrap();
    let decoded = image::open(folder.join(&scaled.candidate.image_path)).unwrap();
    assert_eq!(decoded.color(), image::ColorType::Rgba16);
    let decoded = decoded.into_rgba16();
    assert_eq!(decoded.dimensions(), (3, 3));
    for pixel in decoded.pixels() {
        assert_eq!(pixel.0, [34_567, 123, 45, u16::MAX]);
    }
}

#[test]
fn grid_can_be_applied_to_a_saved_generation_source_without_using_a_provider() {
    use gameartcraft_core::assets::ImportedSourceInput;
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    let fixture =
        std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/populated-project");
    fs::create_dir_all(folder.join("assets/knight")).unwrap();
    fs::copy(
        fixture.join("gameartcraft.json"),
        folder.join("gameartcraft.json"),
    )
    .unwrap();
    for entry in fs::read_dir(fixture.join("assets/knight")).unwrap() {
        let entry = entry.unwrap();
        fs::copy(
            entry.path(),
            folder.join("assets/knight").join(entry.file_name()),
        )
        .unwrap();
    }
    let mut projects = Projects::default();
    let project = projects.open(&folder).unwrap();
    let source_id = uuid::Uuid::parse_str("33333333-3333-4333-8333-333333333333").unwrap();
    let inspection = editing::inspect_pixel_grid(
        &projects,
        ImportedSourceInput {
            project_id: project.id,
            result_id: source_id,
        },
    )
    .unwrap();
    assert_eq!((inspection.source.width, inspection.source.height), (2, 2));
    let source = fs::read(folder.join(&inspection.source.image_path)).unwrap();
    let record = fs::read(folder.join("assets/knight/source.generation.json")).unwrap();
    let result = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
            project_id: project.id,
            result_id: source_id,
            target_size: TargetSize {
                width: 64,
                height: 64,
            },
            manual_grid: None,
            fit: GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
        },
    )
    .unwrap();
    assert_eq!(result.settings.input_result_id, source_id);
    assert_eq!(result.candidate.source_id, inspection.source.source_id);
    assert_eq!(
        image::open(folder.join(&result.candidate.image_path))
            .unwrap()
            .into_rgba8()
            .dimensions(),
        (64, 64)
    );
    assert_eq!(
        fs::read(folder.join(&inspection.source.image_path)).unwrap(),
        source
    );
    assert_eq!(
        fs::read(folder.join("assets/knight/source.generation.json")).unwrap(),
        record
    );
    projects.close();
    let path = folder.join("assets/knight/source.generation.json");
    let mut record: serde_json::Value = serde_json::from_slice(&record).unwrap();
    record["generation"]["requestedSettings"]["grid"] = serde_json::json!("none");
    fs::write(&path, serde_json::to_vec(&record).unwrap()).unwrap();
    let project = projects.open(&folder).unwrap();
    let preview = editing::preview_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
            project_id: project.id,
            result_id: source_id,
            target_size: TargetSize {
                width: 32,
                height: 32,
            },
            manual_grid: None,
            fit: GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
        },
    )
    .unwrap();
    assert!(preview.metadata.grid_detection_skipped);
    assert_eq!(preview.metadata.settings.detected_grid, None);
    assert_eq!(
        image::load_from_memory(&preview.target_png)
            .unwrap()
            .width(),
        32
    );
    projects.close();
    assert_eq!(projects.open(&folder).unwrap().generation_records.len(), 3);
}

#[test]
fn hd_generation_source_is_not_grid_corrected() {
    use gameartcraft_core::assets::ImportedSourceInput;
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    let fixture =
        std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/populated-project");
    fs::create_dir_all(folder.join("assets/knight")).unwrap();
    fs::copy(
        fixture.join("gameartcraft.json"),
        folder.join("gameartcraft.json"),
    )
    .unwrap();
    for entry in fs::read_dir(fixture.join("assets/knight")).unwrap() {
        let entry = entry.unwrap();
        fs::copy(
            entry.path(),
            folder.join("assets/knight").join(entry.file_name()),
        )
        .unwrap();
    }
    let record_path = folder.join("assets/knight/source.generation.json");
    let mut record: serde_json::Value =
        serde_json::from_slice(&fs::read(&record_path).unwrap()).unwrap();
    record["generation"]["requestedSettings"]["artType"] = serde_json::json!("hd");
    fs::write(&record_path, serde_json::to_vec(&record).unwrap()).unwrap();
    let mut projects = Projects::default();
    let project = projects.open(&folder).unwrap();
    let source_id = uuid::Uuid::parse_str("33333333-3333-4333-8333-333333333333").unwrap();
    assert_eq!(
        editing::inspect_pixel_grid(
            &projects,
            ImportedSourceInput {
                project_id: project.id,
                result_id: source_id,
            },
        )
        .err(),
        Some(PixelGridError::HdUnsupported)
    );
    assert_eq!(
        editing::apply_pixel_grid(
            &projects,
            ApplyPixelGridInput {
                sampling: None,
                guide_revision_id: None,
                project_id: project.id,
                result_id: source_id,
                target_size: TargetSize {
                    width: 32,
                    height: 32,
                },
                manual_grid: None,
                fit: GridFit::Pad,
                palette_id: None,
                alpha_threshold: None,
            },
        )
        .err(),
        Some(PixelGridError::HdUnsupported)
    );
    assert_eq!(
        editing::preview_pixel_grid(
            &projects,
            ApplyPixelGridInput {
                sampling: None,
                guide_revision_id: None,
                project_id: project.id,
                result_id: source_id,
                target_size: TargetSize {
                    width: 32,
                    height: 32
                },
                manual_grid: None,
                fit: GridFit::Pad,
                palette_id: None,
                alpha_threshold: None,
            },
        )
        .err(),
        Some(PixelGridError::HdUnsupported)
    );
}

#[test]
fn archived_real_candidates_are_prepared_locally_at_exact_target_sizes() {
    use gameartcraft_core::assets::ImportedSourceInput;
    let root = tempfile::tempdir().unwrap();
    let project_path = root.path().join("project");
    fs::create_dir(&project_path).unwrap();
    let mut projects = Projects::default();
    let project = projects
        .create(&project_path, "Real grid candidates")
        .unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let samples: [(&str, &[u8], &str, &[u32]); 2] = [
        (
            "clean-guided.png",
            include_bytes!("fixtures/real-grid/clean-guided.png"),
            "7cadfe482313c35d255db5e630c0a686befb973230d1b51d1a01dc17bba9757d",
            &[16, 32, 64, 128],
        ),
        (
            "uncertain-draft.png",
            include_bytes!("fixtures/real-grid/uncertain-draft.png"),
            "a1bb77e55c491b73350888f2b7628d79aba7ba67dfba5d119e88d6b7c8fb2ac7",
            &[32, 64],
        ),
    ];
    for (name, bytes, hash, sizes) in samples {
        let external = root.path().join(name);
        fs::write(&external, bytes).unwrap();
        let source = assets::import_png(&projects, scope, &external).unwrap();
        assert_eq!(source.sha256, hash);
        assert_eq!((source.width, source.height), (1254, 1254));
        let identity = ImportedSourceInput {
            project_id: project.id,
            result_id: source.result_id,
        };
        let inspection = editing::inspect_pixel_grid(&projects, identity).unwrap();
        if name == "clean-guided.png" {
            let grid = inspection.detected_grid.expect("regular archived grid");
            eprintln!("Archived clean-guided grid: {grid:?}");
            assert!((grid.pitch_x - 39.34).abs() < 0.75, "{grid:?}");
            assert!((grid.pitch_y - 39.34).abs() < 0.75, "{grid:?}");
            assert!((grid.phase_x - 37.0).abs() < 2.0, "{grid:?}");
            assert!((grid.phase_y - 37.0).abs() < 2.0, "{grid:?}");
        } else {
            assert!(
                inspection.detected_grid.is_none(),
                "uneven grid requires review"
            );
        }
        for &size in sizes {
            let input = ApplyPixelGridInput {
                sampling: None,
                guide_revision_id: None,
                project_id: project.id,
                result_id: source.result_id,
                target_size: TargetSize {
                    width: size,
                    height: size,
                },
                manual_grid: None,
                fit: GridFit::Pad,
                palette_id: None,
                alpha_threshold: None,
            };
            let result = editing::apply_pixel_grid(&projects, input).unwrap();
            let decoded = image::open(project_path.join(&result.candidate.image_path))
                .unwrap()
                .into_rgba8();
            assert_eq!(decoded.dimensions(), (size, size));
            assert!(decoded.pixels().any(|pixel| pixel[3] != 0));
            assert_eq!(result.settings.detected_grid, inspection.detected_grid);
            assert_eq!(result.candidate.source_id, source.source_id);
            assert_eq!(
                fs::read(project_path.join(&source.image_path)).unwrap(),
                bytes
            );
            let repeat = editing::apply_pixel_grid(&projects, input).unwrap();
            assert_eq!(result.candidate.sha256, repeat.candidate.sha256);
        }
    }
    projects.close();
    assert_eq!(
        projects
            .open(&project_path)
            .unwrap()
            .generation_records
            .len(),
        14
    );
}

#[test]
fn trusted_grid_noninteger_fit_uses_only_cell_colors() {
    use gameartcraft_core::editing::PixelGrid;
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("grid.png");
    let colors = [
        Rgba([255, 0, 0, 255]),
        Rgba([0, 0, 255, 240]),
        Rgba([10, 20, 30, 255]),
    ];
    RgbaImage::from_fn(6, 2, |x, _| colors[(x / 2) as usize])
        .save(&external)
        .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Grid").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let result = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
            project_id: project.id,
            result_id: source.result_id,
            target_size: TargetSize {
                width: 5,
                height: 2,
            },
            manual_grid: Some(PixelGrid {
                pitch_x: 2.0,
                pitch_y: 2.0,
                phase_x: 0.0,
                phase_y: 0.0,
            }),
            fit: GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
        },
    )
    .unwrap();
    let decoded = image::open(folder.join(&result.candidate.image_path))
        .unwrap()
        .into_rgba8();
    assert_eq!(decoded.dimensions(), (5, 2));
    for y in 0..2 {
        assert_eq!(
            (0..5).map(|x| *decoded.get_pixel(x, y)).collect::<Vec<_>>(),
            vec![
                colors[0],
                colors[0],
                Rgba([0, 0, 255, 255]),
                colors[2],
                colors[2],
            ]
        );
    }
}

#[test]
fn reopen_leaves_out_grid_pitch_larger_than_original_source() {
    use gameartcraft_core::editing::PixelGrid;
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    RgbaImage::from_pixel(4, 4, Rgba([200, 100, 50, 255]))
        .save(&external)
        .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Grid").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let corrected = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
            project_id: project.id,
            result_id: source.result_id,
            target_size: TargetSize {
                width: 16,
                height: 16,
            },
            manual_grid: Some(PixelGrid {
                pitch_x: 2.0,
                pitch_y: 2.0,
                phase_x: 0.0,
                phase_y: 0.0,
            }),
            fit: GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
        },
    )
    .unwrap();
    projects.close();
    let path = folder.join(&corrected.candidate.record_path);
    let mut record: serde_json::Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
    record["local"]["parameters"]["manualGrid"]["pitchX"] = serde_json::json!(5.0);
    fs::write(path, serde_json::to_vec(&record).unwrap()).unwrap();
    assert_left_out(&mut projects, &folder, corrected.candidate.result_id);
}

/// The open succeeds and leaves only the damaged result out of the Project.
fn assert_left_out(projects: &mut Projects, folder: &std::path::Path, result_id: uuid::Uuid) {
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
fn fractional_manual_grid_samples_shifted_cells_and_reopens() {
    use gameartcraft_core::editing::PixelGrid;
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    let colors = [
        Rgba([10, 20, 30, 255]),
        Rgba([40, 80, 120, 180]),
        Rgba([240, 12, 7, 255]),
    ];
    RgbaImage::from_fn(7, 2, |x, _| {
        colors[match x {
            0..=1 => 0,
            2..=4 => 1,
            _ => 2,
        }]
    })
    .save(&external)
    .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Grid").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let source = assets::import_png(&projects, scope, &external).unwrap();
    let input = ApplyPixelGridInput {
        sampling: None,
        guide_revision_id: None,
        project_id: project.id,
        result_id: source.result_id,
        target_size: TargetSize {
            width: 3,
            height: 1,
        },
        manual_grid: Some(PixelGrid {
            pitch_x: 2.25,
            pitch_y: 2.0,
            phase_x: 0.25,
            phase_y: 0.0,
        }),
        fit: GridFit::Pad,
        palette_id: None,
        alpha_threshold: None,
    };
    let corrected = editing::apply_pixel_grid(&projects, input).unwrap();
    let decoded = image::open(folder.join(&corrected.candidate.image_path))
        .unwrap()
        .into_rgba8();
    assert_eq!(
        decoded.pixels().copied().collect::<Vec<_>>(),
        [colors[0], Rgba([40, 80, 120, 255]), colors[2]]
    );
    projects.close();
    projects.open(&folder).unwrap();
    assert_eq!(
        editing::list_pixel_grid_results(&projects, scope).unwrap(),
        vec![corrected]
    );
}

#[test]
fn saved_palette_lock_candidate_can_be_gridded_from_its_immutable_source() {
    use gameartcraft_core::{
        editing::ApplyPaletteLockInput,
        styles::{self, SavePaletteInput},
    };

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    let original = include_bytes!("fixtures/pixel-grid-soft.png");
    fs::write(&external, original).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Grid after Palette Lock").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let source = assets::import_png(&projects, scope, &external).unwrap();
    let palette = styles::save_palette(
        &projects,
        SavePaletteInput {
            editing_id: None,
            project_id: project.id,
            name: "Red and Blue".into(),
            colors: vec!["#FF0000".into(), "#0000FF".into()],
        },
    )
    .unwrap();
    let locked = editing::apply_palette_lock(
        &projects,
        ApplyPaletteLockInput {
            project_id: project.id,
            result_id: source.result_id,
            palette_id: Some(palette.id),
        },
    )
    .unwrap()
    .candidate;
    let locked_path = folder.join(&locked.image_path);
    let locked_png = fs::read(&locked_path).unwrap();
    assert_ne!(locked_png, original);

    let input = ApplyPixelGridInput {
        sampling: None,
        guide_revision_id: None,
        project_id: project.id,
        result_id: locked.result_id,
        target_size: TargetSize {
            width: 32,
            height: 32,
        },
        manual_grid: None,
        fit: GridFit::Pad,
        palette_id: None,
        alpha_threshold: None,
    };
    let preview = editing::preview_pixel_grid(&projects, input).unwrap();
    assert_eq!(preview.metadata.input_candidate, locked);
    assert_eq!(preview.input_png, original);
    assert_eq!(preview.metadata.settings.palette.as_ref(), Some(&palette));

    let saved = editing::apply_pixel_grid(&projects, input).unwrap();
    assert_eq!(saved.settings.input_result_id, locked.result_id);
    assert_eq!(saved.settings.palette, Some(palette));
    assert_ne!(saved.candidate.result_id, locked.result_id);
    let output = fs::read(folder.join(&saved.candidate.image_path)).unwrap();
    assert_eq!(output, preview.target_png);
    let decoded = image::load_from_memory(&output).unwrap().into_rgba8();
    assert_eq!(decoded.dimensions(), (32, 32));
    let colors = [Rgba([255, 0, 0, 255]), Rgba([0; 4])];
    for (x, y, pixel) in decoded.enumerate_pixels() {
        assert_eq!(*pixel, colors[((x + y) % 2) as usize]);
    }
    let record: serde_json::Value =
        serde_json::from_slice(&fs::read(folder.join(&saved.candidate.record_path)).unwrap())
            .unwrap();
    assert_eq!(record["lineage"], serde_json::json!([locked.result_id]));
    assert_eq!(record["sourceId"], serde_json::json!(source.source_id));
    assert_eq!(
        record["sourcePath"],
        source.image_path.to_str().unwrap().replace('\\', "/")
    );
    assert_eq!(record["sourceSha256"], source.sha256);
    assert_eq!(fs::read(folder.join(&source.image_path)).unwrap(), original);
    assert_eq!(fs::read(&locked_path).unwrap(), locked_png);

    projects.close();
    assert_eq!(projects.open(&folder).unwrap().generation_records.len(), 3);
    let replay = editing::preview_pixel_grid(&projects, input).unwrap();
    assert_eq!(replay.target_png, output);

    // Model an older project that saved a Palette Lock Candidate from an HD import.
    let source_record_path = folder.join(&source.record_path);
    let mut source_record: serde_json::Value =
        serde_json::from_slice(&fs::read(&source_record_path).unwrap()).unwrap();
    source_record["artType"] = serde_json::json!("hd");
    fs::write(
        source_record_path,
        serde_json::to_vec(&source_record).unwrap(),
    )
    .unwrap();
    assert_eq!(
        editing::preview_pixel_grid(&projects, input).err(),
        Some(PixelGridError::HdUnsupported)
    );
}

#[test]
fn palette_prepared_ai_candidate_retains_selected_result_lineage_and_raw_source() {
    use gameartcraft_core::assets::ImportedSourceInput;
    use sha2::{Digest, Sha256};
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    let fixture =
        std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/populated-project");
    let assets = folder.join("assets/knight");
    fs::create_dir_all(&assets).unwrap();
    fs::copy(
        fixture.join("gameartcraft.json"),
        folder.join("gameartcraft.json"),
    )
    .unwrap();
    let raw = fs::read(fixture.join("assets/knight/source.png")).unwrap();
    fs::write(assets.join("source.png"), &raw).unwrap();
    let prepared_path = assets.join("result.png");
    RgbaImage::from_pixel(2, 2, Rgba([255, 0, 0, 255]))
        .save(&prepared_path)
        .unwrap();
    let prepared = fs::read(&prepared_path).unwrap();
    let prepared_hash: String = Sha256::digest(&prepared)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect();
    let mut record: serde_json::Value = serde_json::from_slice(
        &fs::read(fixture.join("assets/knight/source.generation.json")).unwrap(),
    )
    .unwrap();
    let selected_id = uuid::Uuid::new_v4();
    record["resultId"] = serde_json::json!(selected_id);
    record["imagePath"] = serde_json::json!("assets/knight/result.png");
    record["sha256"] = serde_json::json!(prepared_hash);
    record["generation"]["preparation"] = serde_json::json!("locked");
    record["generation"]["paletteLockAlgorithmVersion"] = serde_json::json!("1");
    record["generation"]["requestedSettings"]["paletteLock"] = serde_json::json!(true);
    record["generation"]["requestedSettings"]["palette"] = serde_json::json!({
        "id": uuid::Uuid::new_v4(), "name": "Red", "colors": ["#FF0000"]
    });
    let record_bytes = serde_json::to_vec(&record).unwrap();
    fs::write(assets.join("result.generation.json"), &record_bytes).unwrap();
    let mut projects = Projects::default();
    let project = projects.open(&folder).unwrap();
    let inspection = editing::inspect_pixel_grid(
        &projects,
        ImportedSourceInput {
            project_id: project.id,
            result_id: selected_id,
        },
    )
    .unwrap();
    assert_eq!(
        inspection.source.sha256,
        record["sourceSha256"].as_str().unwrap()
    );
    assert_ne!(inspection.source.sha256, prepared_hash);
    assert_eq!(
        inspection.source.image_path,
        std::path::Path::new("assets/knight/source.png")
    );
    let input = ApplyPixelGridInput {
        sampling: None,
        guide_revision_id: None,
        project_id: project.id,
        result_id: selected_id,
        target_size: TargetSize {
            width: 32,
            height: 32,
        },
        manual_grid: None,
        fit: GridFit::Pad,
        palette_id: None,
        alpha_threshold: None,
    };
    let preview = editing::preview_pixel_grid(&projects, input).unwrap();
    assert_eq!(preview.metadata.source.sha256, inspection.source.sha256);
    assert_eq!(preview.metadata.input_candidate.result_id, selected_id);
    assert_eq!(preview.metadata.input_candidate.sha256, prepared_hash);
    assert_eq!(preview.input_png, raw);
    assert_eq!(
        preview.metadata.settings.palette,
        inspection.inherited_palette
    );
    assert_eq!(fs::read_dir(&assets).unwrap().count(), 3);
    let preview_pixels = image::load_from_memory(&preview.target_png)
        .unwrap()
        .into_rgba8();
    assert!(
        preview_pixels
            .pixels()
            .all(|p| p[3] == 0 || p.0[..3] == [255, 0, 0])
    );
    // The preview is no longer eligible when the selected prepared Candidate
    // disappears, even though its immutable original Source is still intact.
    fs::remove_file(&prepared_path).unwrap();
    assert_eq!(
        editing::preview_pixel_grid(&projects, input).err(),
        Some(PixelGridError::ArtifactUnavailable)
    );
    fs::write(&prepared_path, &prepared).unwrap();
    let corrected = editing::apply_pixel_grid(&projects, input).unwrap();
    assert_eq!(corrected.candidate.sha256, preview.metadata.target_sha256);
    assert_eq!(
        fs::read(folder.join(&corrected.candidate.image_path)).unwrap(),
        preview.target_png
    );
    assert_eq!(corrected.settings.input_result_id, selected_id);
    assert_eq!(corrected.settings.palette, inspection.inherited_palette);
    let saved: serde_json::Value =
        serde_json::from_slice(&fs::read(folder.join(&corrected.candidate.record_path)).unwrap())
            .unwrap();
    assert_eq!(saved["lineage"], serde_json::json!([selected_id]));
    assert_eq!(saved["sourcePath"], record["sourcePath"]);
    assert_eq!(saved["sourceSha256"], record["sourceSha256"]);
    assert_eq!(fs::read(&prepared_path).unwrap(), prepared);
    assert_eq!(
        fs::read(assets.join("result.generation.json")).unwrap(),
        record_bytes
    );
    assert_eq!(fs::read(assets.join("source.png")).unwrap(), raw);
    let pending = editing::prepare_pixel_grid(&projects, input).unwrap();
    projects.close();
    assert_eq!(
        pending.preview().err(),
        Some(PixelGridError::ProjectRequired)
    );
    assert_eq!(projects.open(&folder).unwrap().generation_records.len(), 2);
}

#[test]
fn editing_source_preview_preserves_every_pixel_beyond_thumbnail_size() {
    use gameartcraft_core::assets::ImportedSourceInput;
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    let image = RgbaImage::from_fn(320, 96, |x, y| {
        Rgba([(x % 251) as u8, y as u8, (x % 2 * 255) as u8, 255])
    });
    image.save(&external).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Actual size").unwrap();
    let candidate = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let preview = editing::prepare_grid_source(
        &projects,
        ImportedSourceInput {
            project_id: project.id,
            result_id: candidate.result_id,
        },
    )
    .unwrap()
    .preview()
    .unwrap();
    let decoded = image::load_from_memory(&preview).unwrap().into_rgba8();
    assert_eq!(decoded.dimensions(), (320, 96));
    assert!(decoded == image);
}

#[test]
fn softened_rectangle_without_repeated_cells_requires_grid_review() {
    use gameartcraft_core::assets::ImportedSourceInput;
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("rectangle.png");
    // Two softened silhouette boundaries per axis are not a repeating grid.
    let coverage = |coordinate| match coordinate {
        12 | 44 => 128,
        13..=43 => 255,
        _ => 0,
    };
    RgbaImage::from_fn(64, 64, |x, y| {
        Rgba([200, 90, 20, coverage(x).min(coverage(y))])
    })
    .save(&external)
    .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Grid").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let inspection = editing::inspect_pixel_grid(
        &projects,
        ImportedSourceInput {
            project_id: project.id,
            result_id: source.result_id,
        },
    )
    .unwrap();
    assert_eq!(
        inspection.detected_grid, None,
        "two softened boundaries are not three distinct grid lines"
    );
}

#[test]
fn real_candidate_grid_calibration_replays_source_and_manual_previews_offline() {
    use gameartcraft_core::{assets::ImportedSourceInput, editing::PixelGrid, jobs::Jobs};
    use sha2::{Digest, Sha256};

    // Verify the actual guide raster sent to the provider was the exact
    // nearest-expanded logical guide, not merely a visual style reference.
    let guide = include_bytes!("fixtures/real-grid/grid-guide-logical.png");
    let sent = include_bytes!("fixtures/real-grid/grid-guide-input.png");
    assert_eq!(
        Sha256::digest(guide)
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect::<String>(),
        "85e030ddd41b5370279354287b6cd7e10a2319dd05415068959135aa1f7ce3f8"
    );
    assert_eq!(
        Sha256::digest(sent)
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect::<String>(),
        "1ad3af8cc1c3ea626627c9122c6682e604dc1aa9f93a89829b442219e9201377"
    );
    let guide = image::load_from_memory(guide).unwrap().into_rgba8();
    let sent = image::load_from_memory(sent).unwrap().into_rgba8();
    assert_eq!(guide.dimensions(), (32, 32));
    assert_eq!(sent.dimensions(), (1024, 1024));
    assert_eq!(
        sent,
        image::imageops::resize(&guide, 1024, 1024, image::imageops::FilterType::Nearest)
    );

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Grid calibration").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let samples = [
        (
            "clean-guided",
            include_bytes!("fixtures/real-grid/clean-guided.png").as_slice(),
            "7cadfe482313c35d255db5e630c0a686befb973230d1b51d1a01dc17bba9757d",
            [39.25, 39.25, 37.0, 36.75],
            true,
        ),
        (
            "uncertain-draft",
            include_bytes!("fixtures/real-grid/uncertain-draft.png").as_slice(),
            "a1bb77e55c491b73350888f2b7628d79aba7ba67dfba5d119e88d6b7c8fb2ac7",
            [36.0, 31.0, 16.0, 21.75],
            false,
        ),
        (
            "unguided-gem",
            include_bytes!("fixtures/real-grid/unguided-gem.png").as_slice(),
            "fc364ef997f03d28f06fadd33e108130b35ccd8101ebbbeff7057e5002067563",
            [28.0, 28.0, 12.0, 22.0],
            false,
        ),
        (
            "character-a",
            include_bytes!("fixtures/real-grid/character-a.png").as_slice(),
            "e8d668ecd82ca312bb7d0665e0af0ef89ee1538dc738ada4e5acd1bd1dcd6565",
            [43.0, 43.0, 0.0, 0.0],
            false,
        ),
        (
            "character-b",
            include_bytes!("fixtures/real-grid/character-b.png").as_slice(),
            "b3c6884e83df862520f33ad03573e52962371d976fbab05d5af49a946e364d84",
            [41.0, 41.0, 0.0, 0.0],
            false,
        ),
        (
            "character-c",
            include_bytes!("fixtures/real-grid/character-c.png").as_slice(),
            "0845bb78338c9eaff7a4a57499dae84d4cdaa57c3ff321b3c30c9c6696d3d287",
            [41.0, 41.0, 0.0, 0.0],
            false,
        ),
    ];
    assert!(jobs.list(&projects).unwrap().is_empty());
    let mut preserved = Vec::new();
    let mut legacy_record = None;
    for (name, bytes, hash, [pitch_x, pitch_y, phase_x, phase_y], trusted) in samples {
        let external = root.path().join(format!("{name}.png"));
        fs::write(&external, bytes).unwrap();
        let source = assets::import_png(
            &projects,
            ProjectAssetsInput {
                project_id: project.id,
            },
            &external,
        )
        .unwrap();
        assert_eq!(source.sha256, hash);
        let input = ImportedSourceInput {
            project_id: project.id,
            result_id: source.result_id,
        };
        let (inspection, evidence) =
            editing::inspect_pixel_grid_with_evidence(&projects, input).unwrap();
        eprintln!("{name}: {evidence:?}");
        assert_eq!(inspection.detected_grid.is_some(), trusted, "{name}");
        if trusted {
            assert_eq!(evidence.consistent_blocks, Some(true));
            assert!(evidence.x.unwrap().confidence >= 0.5);
            assert!(evidence.y.unwrap().confidence >= 0.5);
            let grid = inspection.detected_grid.unwrap();
            assert!((grid.pitch_x - pitch_x).abs() <= 0.75, "{name}: X pitch");
            assert!((grid.pitch_y - pitch_y).abs() <= 0.75, "{name}: Y pitch");
            assert!((grid.phase_x - phase_x).abs() <= 2.0, "{name}: X phase");
            assert!((grid.phase_y - phase_y).abs() <= 2.0, "{name}: Y phase");
        } else {
            assert_eq!(evidence.consistent_blocks, None);
            assert!(evidence.x.unwrap().confidence < 0.5);
            assert!(evidence.y.unwrap().confidence < 0.5);
        }
        let apply = ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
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
        let auto = editing::apply_pixel_grid(&projects, apply).unwrap();
        let manual = editing::apply_pixel_grid(
            &projects,
            ApplyPixelGridInput {
                manual_grid: Some(PixelGrid {
                    pitch_x,
                    pitch_y,
                    phase_x,
                    phase_y,
                }),
                ..apply
            },
        )
        .unwrap();
        for (mode, result) in [("auto", &auto), ("manual", &manual)] {
            let path = folder.join(&result.candidate.image_path);
            let decoded = image::open(&path).unwrap().into_rgba8();
            assert_eq!(decoded.dimensions(), (32, 32));
            assert!(decoded.pixels().any(|p| p[3] == 255));
            assert!(decoded.pixels().all(|p| matches!(p[3], 0 | 255)));
            assert_eq!(result.candidate.source_id, source.source_id);
            assert_eq!(result.settings.detected_grid, inspection.detected_grid);
            let record_path = folder.join(&result.candidate.record_path);
            let record: serde_json::Value =
                serde_json::from_slice(&fs::read(&record_path).unwrap()).unwrap();
            assert_eq!(record["local"]["algorithmVersion"], "4");
            // This clean grid produced the same automatic result under v1.
            if name == "clean-guided" && mode == "auto" {
                legacy_record = Some((record_path, record));
            }
            preserved.push((path.clone(), fs::read(&path).unwrap()));
            eprintln!("{name} {mode}: {}", result.candidate.sha256);
            if let Some(out) = std::env::var_os("GAC_GRID_CALIBRATION_OUTPUT") {
                fs::copy(
                    &path,
                    std::path::Path::new(&out).join(format!("{name}-{mode}.png")),
                )
                .unwrap();
            } else {
                let expected = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
                    .join("tests/fixtures/real-grid/calibration")
                    .join(format!("{name}-{mode}.png"));
                assert_eq!(
                    decoded,
                    image::open(expected).unwrap().into_rgba8(),
                    "{name} {mode}"
                );
            }
        }
        assert_eq!(
            manual.settings.manual_grid,
            Some(PixelGrid {
                pitch_x,
                pitch_y,
                phase_x,
                phase_y
            })
        );
        assert_ne!(auto.candidate.result_id, manual.candidate.result_id);
        if !trusted {
            assert_ne!(auto.candidate.sha256, manual.candidate.sha256);
        }
        let source_path = folder.join(&source.image_path);
        assert_eq!(fs::read(&source_path).unwrap(), bytes);
        preserved.push((source_path, bytes.to_vec()));
        assert_eq!(fs::read(external).unwrap(), bytes);
    }
    for (path, bytes) in preserved {
        assert_eq!(fs::read(path).unwrap(), bytes);
    }
    assert!(jobs.list(&projects).unwrap().is_empty());
    projects.close();
    // A persisted v1 result remains readable with its measured settings and
    // original PNG; the updated detector must not invalidate old projects.
    let (path, mut record) = legacy_record.unwrap();
    record["local"]["algorithmVersion"] = serde_json::json!("1");
    fs::write(path, serde_json::to_vec(&record).unwrap()).unwrap();
    assert_eq!(projects.open(&folder).unwrap().generation_records.len(), 18);
    assert!(jobs.list(&projects).unwrap().is_empty());
}

#[test]
fn a_low_coverage_tip_stays_transparent_with_either_sampling_mode() {
    use editing::{GridSampling, PixelGrid};
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("tip.png");
    let mut pixels = RgbaImage::new(128, 128);
    pixels.put_pixel(0, 0, Rgba([255, 0, 0, 255]));
    for x in 4..128 {
        for y in 4..128 {
            pixels.put_pixel(x, y, Rgba([0, 0, 255, 255]));
        }
    }
    pixels.save(&external).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Tip").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    for area in [false, true] {
        let input = ApplyPixelGridInput {
            sampling: area.then_some(GridSampling::Area),
            guide_revision_id: None,
            project_id: project.id,
            result_id: source.result_id,
            target_size: TargetSize {
                width: 32,
                height: 32,
            },
            manual_grid: (!area).then_some(PixelGrid {
                pitch_x: 4.0,
                pitch_y: 4.0,
                phase_x: 0.0,
                phase_y: 0.0,
            }),
            fit: GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
        };
        let result = editing::apply_pixel_grid(&projects, input).unwrap();
        let actual = image::open(folder.join(result.candidate.image_path))
            .unwrap()
            .into_rgba8();
        assert_eq!(actual.get_pixel(0, 0), &Rgba([0; 4]));
        assert_eq!(actual.get_pixel(1, 1), &Rgba([0, 0, 255, 255]));
    }
    assert_eq!(
        fs::read(folder.join(source.image_path)).unwrap(),
        fs::read(external).unwrap()
    );
}

fn prepare_64(
    projects: &Projects,
    project_id: uuid::Uuid,
    result_id: uuid::Uuid,
    manual_grid: Option<editing::PixelGrid>,
) -> RgbaImage {
    let preview = editing::preview_pixel_grid(
        projects,
        ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
            project_id,
            result_id,
            target_size: TargetSize {
                width: 64,
                height: 64,
            },
            manual_grid,
            fit: GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
        },
    )
    .unwrap();
    image::load_from_memory(&preview.target_png)
        .unwrap()
        .into_rgba8()
}

#[test]
fn prepared_real_ai_sources_have_only_binary_alpha() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Binary alpha").unwrap();
    for (name, bytes) in [
        (
            "unguided-gem",
            include_bytes!("fixtures/real-grid/unguided-gem.png").as_slice(),
        ),
        (
            "character-b",
            include_bytes!("fixtures/real-grid/character-b.png").as_slice(),
        ),
    ] {
        let external = root.path().join(format!("{name}.png"));
        fs::write(&external, bytes).unwrap();
        let source = assets::import_png(
            &projects,
            ProjectAssetsInput {
                project_id: project.id,
            },
            &external,
        )
        .unwrap();
        let prepared = prepare_64(&projects, project.id, source.result_id, None);
        let partial = prepared
            .pixels()
            .filter(|pixel| pixel[3] != 0 && pixel[3] != 255)
            .count();
        assert_eq!(partial, 0, "{name}: partial alpha pixels");
        assert!(
            prepared.pixels().any(|pixel| pixel[3] == 255),
            "{name}: no fully opaque pixels"
        );
    }
}

#[test]
fn phase_only_manual_grid_keeps_the_source_aspect_ratio() {
    use editing::PixelGrid;
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("wide.png");
    RgbaImage::from_pixel(1312, 1199, Rgba([200, 30, 60, 255]))
        .save(&external)
        .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Aspect").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let expected_height = 64.0 * 1199.0 / 1312.0;
    // Square estimate (long side / target long side) and the previous
    // per-axis estimate, each with only the phase moved.
    for (pitch_x, pitch_y) in [(20.5, 20.5), (20.5, 18.75)] {
        for (phase_x, phase_y) in [(0.0, 0.0), (5.0, 0.0), (0.0, 7.0)] {
            let grid = PixelGrid {
                pitch_x,
                pitch_y,
                phase_x,
                phase_y,
            };
            let prepared = prepare_64(&projects, project.id, source.result_id, Some(grid));
            let opaque = |x: u32, y: u32| prepared.get_pixel(x, y)[3] != 0;
            let width = (0..64).filter(|&x| (0..64).any(|y| opaque(x, y))).count();
            let height = (0..64).filter(|&y| (0..64).any(|x| opaque(x, y))).count();
            assert_eq!(width, 64, "{grid:?}: width");
            assert!(
                (height as f64 - expected_height).abs() <= 1.0,
                "{grid:?}: height {height}, expected {expected_height:.2}"
            );
        }
    }
}

#[test]
fn grid_save_rejects_a_changed_palette_before_publishing() {
    use gameartcraft_core::{
        editing::SavePixelGridInput,
        styles::{self, SavePaletteInput},
    };

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    fs::write(&external, include_bytes!("fixtures/pixel-grid-soft.png")).unwrap();
    let mut projects = Projects::default();
    let project_id = projects.create(&folder, "Grid palette").unwrap().id;
    let source =
        assets::import_png(&projects, ProjectAssetsInput { project_id }, &external).unwrap();
    let save_palette = |editing_id, color: &str| {
        styles::save_palette(
            &projects,
            SavePaletteInput {
                project_id,
                editing_id,
                name: "Grid ink".into(),
                colors: vec![color.into()],
            },
        )
        .unwrap()
    };
    let palette = save_palette(None, "#FF0000");
    let grid = ApplyPixelGridInput {
        project_id,
        result_id: source.result_id,
        target_size: TargetSize {
            width: 32,
            height: 32,
        },
        manual_grid: None,
        fit: GridFit::Pad,
        palette_id: Some(palette.id),
        alpha_threshold: None,
        sampling: None,
        guide_revision_id: None,
    };
    let preview = editing::preview_pixel_grid(&projects, grid).unwrap();
    assert_eq!(preview.metadata.settings.palette, Some(palette.clone()));
    let changed = save_palette(Some(palette.id), "#0000FF");
    assert_eq!(palette.id, changed.id);
    let asset_dirs = || {
        fs::read_dir(folder.join("assets"))
            .unwrap()
            .map(|entry| entry.unwrap().file_name())
            .collect::<Vec<_>>()
    };
    let before = asset_dirs();
    let source_record = fs::read(folder.join(&source.record_path)).unwrap();
    assert!(matches!(
        editing::save_pixel_grid(
            &projects,
            SavePixelGridInput {
                grid,
                expected_palette: preview.metadata.settings.palette,
            }
        ),
        Err(PixelGridError::StalePreview)
    ));
    assert_eq!(asset_dirs(), before);
    assert_eq!(
        fs::read(folder.join(&source.record_path)).unwrap(),
        source_record
    );

    let refreshed = editing::preview_pixel_grid(&projects, grid).unwrap();
    assert_eq!(refreshed.metadata.settings.palette, Some(changed));
    assert_ne!(
        refreshed.metadata.target_sha256,
        preview.metadata.target_sha256
    );
    let saved = editing::save_pixel_grid(
        &projects,
        SavePixelGridInput {
            grid,
            expected_palette: refreshed.metadata.settings.palette,
        },
    )
    .unwrap();
    assert_eq!(saved.candidate.sha256, refreshed.metadata.target_sha256);
    assert_eq!(
        fs::read(folder.join(saved.candidate.image_path)).unwrap(),
        refreshed.target_png
    );
}
