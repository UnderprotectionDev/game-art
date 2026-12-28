#![cfg(any(unix, windows))]

use gameartcraft_core::{
    assets::{self, ApprovalInput, ProjectAssetsInput},
    editing::{
        self, ApplyIntegerScaleInput, ApplyPixelGridInput, CleanupInput, CleanupPoint, GridFit,
        SaveCleanupInput,
    },
    exports::{self, ExportDimensions, WritePngInput},
    generation::TargetSize,
    projects::Projects,
    styles::{self, SavePaletteInput},
};
use std::fs;

fn export_contract_fixture() -> serde_json::Value {
    serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/png-export.json"
    ))
    .unwrap()
}

#[cfg(target_os = "macos")]
#[test]
#[ignore = "requires a mounted exFAT sandbox in GAC_TEST_EXFAT_DIR"]
fn unsupported_new_exfat_export_leaves_no_destination_or_receipt() {
    let volume = std::env::var_os("GAC_TEST_EXFAT_DIR").expect("exFAT sandbox");
    let destination_root = tempfile::tempdir_in(volume).unwrap();
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    let images = folder.join("assets/knight");
    fs::create_dir_all(&images).unwrap();
    fs::write(
        images.join("revision.png"),
        include_bytes!("fixtures/approved-knight/assets/knight/revision.png"),
    )
    .unwrap();
    fs::write(
        images.join("revision.generation.json"),
        include_bytes!("fixtures/approved-knight/assets/knight/revision.generation.json"),
    )
    .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Export check").unwrap();
    let revision = project.generation_records[0]
        .approved_revision
        .as_ref()
        .unwrap();
    let destination = destination_root.path().join("knight.png");
    let export = exports::prepare_png_export(
        &projects,
        WritePngInput {
            project_id: project.id,
            revision_id: revision.revision_id,
        },
    )
    .unwrap();
    assert_eq!(
        export.run(&destination, None),
        Err(exports::PngExportError::UnsupportedDestination)
    );
    assert_eq!(fs::read_dir(destination_root.path()).unwrap().count(), 0);
    let history = exports::list_exports(
        &projects,
        exports::ListExportsInput {
            project_id: project.id,
            asset_id: revision.asset_id,
        },
    )
    .unwrap();
    assert!(history.entries.is_empty());
}

#[test]
fn exports_approved_grid_and_scaled_cleanup_with_the_recorded_palette_and_exact_rgba() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let source_path = root.path().join("source.png");
    let source = include_bytes!("fixtures/pixel-grid-soft.png");
    fs::write(&source_path, source).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Export").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let candidate = assets::import_png(&projects, scope, &source_path).unwrap();
    let palette = styles::save_palette(
        &projects,
        SavePaletteInput {
            project_id: project.id,
            editing_id: None,
            name: "Knight colors".into(),
            colors: vec!["#E6281E".into(), "#132B5B".into()],
        },
    )
    .unwrap();
    let grid = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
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
            palette_id: Some(palette.id),
            alpha_threshold: None,
        },
    )
    .unwrap()
    .candidate;
    let stroke = CleanupInput {
        project_id: project.id,
        result_id: grid.result_id,
        strokes: vec![vec![vec![CleanupPoint { x: 0, y: 0 }]].into()],
    };
    let preview = editing::preview_cleanup(&projects, stroke.clone()).unwrap();
    let cleaned = editing::apply_cleanup(
        &projects,
        SaveCleanupInput {
            input: stroke,
            expected_sha256: preview.metadata.sha256,
        },
    )
    .unwrap();
    let scaled = editing::apply_integer_scale(
        &projects,
        ApplyIntegerScaleInput {
            project_id: project.id,
            result_id: cleaned.result_id,
            factor: 2,
        },
    )
    .unwrap()
    .candidate;
    let grid_png = image::open(folder.join(&grid.image_path))
        .unwrap()
        .into_rgba8();
    let cleaned_png = image::open(folder.join(&cleaned.image_path))
        .unwrap()
        .into_rgba8();
    assert_ne!(grid_png.get_pixel(0, 0), cleaned_png.get_pixel(0, 0));
    assert_eq!(cleaned_png.get_pixel(0, 0)[3], 0);
    let approved = [grid, scaled].map(|candidate| {
        assets::approve(
            &projects,
            ApprovalInput {
                project_id: project.id,
                result_id: candidate.result_id,
                expected_sha256: candidate.sha256,
                correction_parent: None,
                name: Some("Test Asset".into()),
                tags: vec![],
                operation_id: None,
                prepared: None,
            },
        )
        .unwrap()
    });
    // Changing the live palette must not rewrite the historical lock snapshot.
    styles::save_palette(
        &projects,
        SavePaletteInput {
            project_id: project.id,
            editing_id: Some(palette.id),
            name: "Knight colors".into(),
            colors: vec!["#FFFFFF".into()],
        },
    )
    .unwrap();

    projects.close();
    projects.open(&folder).unwrap();
    for ((factor, approval), input_png) in (1..=2).zip(approved).zip([grid_png, cleaned_png]) {
        let size = 32 * factor;
        let path = root.path().join(format!("knight-{size}.png"));
        let input = WritePngInput {
            project_id: project.id,
            revision_id: approval.revision_id,
        };
        let receipt = exports::prepare_png_export(&projects, input)
            .unwrap()
            .run(&path, None)
            .unwrap();
        assert_eq!(receipt.revision.revision_id, approval.revision_id);
        assert_eq!(
            receipt.actual_size,
            ExportDimensions {
                width: size,
                height: size
            }
        );
        assert_eq!(
            receipt.validation.block_factor,
            (factor > 1).then_some(factor)
        );
        assert_eq!(receipt.validation.palette_id, Some(palette.id));
        assert!(receipt.validation.alpha.has_transparent_pixels);
        assert_eq!(receipt.revision.sha256, approval.revision.sha256);
        let reopened = exports::inspect_png(&projects, scope, &path).unwrap();
        let actual = image::load_from_memory(&reopened.png).unwrap().into_rgba8();
        assert_eq!(actual.dimensions(), (size, size));
        for (x, y, pixel) in actual.enumerate_pixels() {
            assert_eq!(pixel, input_png.get_pixel(x / factor, y / factor));
            if pixel[3] != 0 {
                assert!(matches!(pixel.0[..3], [230, 40, 30] | [19, 43, 91]));
            }
        }
        assert_eq!(
            fs::read(folder.join(&approval.revision.image_path)).unwrap(),
            reopened.png
        );
    }
    assert_eq!(fs::read(source_path).unwrap(), source);
}

#[test]
fn export_wire_contract_matches_the_shared_examples() {
    use gameartcraft_core::exports::{
        ExportHistoryError, ExportHistoryList, ExportInspectionError, ExportReceiptInput,
        ListExportsInput, PngExportError, WrittenPng,
    };
    let fixture = export_contract_fixture();
    let input: WritePngInput = serde_json::from_value(fixture["input"].clone()).unwrap();
    assert_eq!(serde_json::to_value(input).unwrap(), fixture["input"]);
    let mut unsafe_input = fixture["input"].clone();
    unsafe_input["path"] = fixture["result"]["path"].clone();
    assert!(serde_json::from_value::<WritePngInput>(unsafe_input).is_err());

    let receipt: WrittenPng = serde_json::from_value(fixture["result"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(Ok::<_, PngExportError>(receipt)).unwrap(),
        serde_json::json!({"Ok": fixture["result"]})
    );
    let receipt_input: ExportReceiptInput =
        serde_json::from_value(fixture["receiptInput"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(receipt_input).unwrap(),
        fixture["receiptInput"]
    );
    let mut unsafe_receipt = fixture["receiptInput"].clone();
    unsafe_receipt["path"] = fixture["result"]["path"].clone();
    assert!(serde_json::from_value::<ExportReceiptInput>(unsafe_receipt).is_err());
    let history_input: ListExportsInput =
        serde_json::from_value(fixture["historyInput"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(history_input).unwrap(),
        fixture["historyInput"]
    );
    let history = serde_json::json!({
        "entries": [{
            "receipt": fixture["result"],
            "replacedByExportId": fixture["replacedByExportId"],
            "orderUnknown": fixture["orderUnknown"],
        }],
        "issues": fixture["historyIssues"],
    });
    let list: ExportHistoryList = serde_json::from_value(history.clone()).unwrap();
    let mut invalid_history = history.clone();
    invalid_history["issues"][0]["unexpected"] = true.into();
    assert!(serde_json::from_value::<ExportHistoryList>(invalid_history).is_err());
    assert!(serde_json::from_value::<ExportHistoryList>(history["entries"].clone()).is_err());
    assert_eq!(
        serde_json::to_value(Ok::<_, ExportHistoryError>(list)).unwrap(),
        serde_json::json!({"Ok": history})
    );
    for example in fixture["historyErrors"].as_array().unwrap() {
        let error: ExportHistoryError = serde_json::from_value(example.clone()).unwrap();
        assert_eq!(
            serde_json::to_value(Err::<ExportHistoryList, _>(error)).unwrap(),
            serde_json::json!({"Err": example})
        );
    }
    for example in fixture["reopenErrors"].as_array().unwrap() {
        let error: ExportInspectionError = serde_json::from_value(example.clone()).unwrap();
        assert_eq!(serde_json::to_value(error).unwrap(), *example);
    }

    for example in fixture["errors"].as_array().unwrap() {
        let error: PngExportError = serde_json::from_value(example.clone()).unwrap();
        assert_eq!(
            serde_json::to_value(Err::<WrittenPng, _>(error)).unwrap(),
            serde_json::json!({"Err": example})
        );
    }
}

#[test]
#[cfg(unix)]
fn leaves_existing_files_and_project_artifacts_intact_without_valid_authority() {
    use gameartcraft_core::exports::PngExportError;
    use std::os::unix::fs::{PermissionsExt, symlink};

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let source = root.path().join("original.png");
    // One partial 16-bit alpha sample and one fully transparent pixel with
    // nonzero RGB. Both must survive a direct, unscaled delivery.
    let rgba = image::ImageBuffer::from_fn(2, 1, |x, _| {
        if x == 0 {
            image::Rgba([1234_u16, 3456, 5678, 9012])
        } else {
            image::Rgba([4321_u16, 6543, 8765, 0])
        }
    });
    rgba.save(&source).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Preserve").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let candidate = assets::import_png(&projects, scope, &source).unwrap();
    let destination = root.path().join("delivery.png");
    let unapproved = WritePngInput {
        project_id: project.id,
        revision_id: candidate.result_id,
    };
    assert_eq!(
        exports::prepare_png_export(&projects, unapproved)
            .unwrap()
            .run(&destination, None),
        Err(PngExportError::RevisionUnavailable)
    );
    assert!(!destination.exists());

    let approval = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: candidate.result_id,
            expected_sha256: candidate.sha256,
            correction_parent: None,
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
            prepared: None,
        },
    )
    .unwrap();
    let input = WritePngInput {
        revision_id: approval.revision_id,
        ..unapproved
    };
    let export = |path: &std::path::Path, version: Option<&str>| {
        exports::prepare_png_export(&projects, input)
            .unwrap()
            .run(path, version)
    };
    let preserved = folder.join(&approval.revision.image_path);
    let before = fs::read(&preserved).unwrap();
    assert_eq!(
        serde_json::to_value(export(&preserved, None).unwrap_err()).unwrap(),
        serde_json::json!("DESTINATION_INSIDE_PROJECT")
    );
    assert_eq!(
        export(&destination.with_extension("jpg"), None),
        Err(PngExportError::InvalidDestinationExtension)
    );
    assert_eq!(
        export(&root.path().join("missing/knight.png"), None),
        Err(PngExportError::DestinationFolderMissing)
    );
    let read_only = tempfile::tempdir_in(root.path()).unwrap();
    let permissions = fs::metadata(read_only.path()).unwrap().permissions();
    fs::set_permissions(read_only.path(), fs::Permissions::from_mode(0o555)).unwrap();
    let denied = export(&read_only.path().join("knight.png"), None);
    fs::set_permissions(read_only.path(), permissions).unwrap();
    assert_eq!(denied, Err(PngExportError::DestinationPermissionDenied));
    assert_eq!(fs::read_dir(&read_only).unwrap().count(), 0);

    let alias = root.path().join("alias.png");
    symlink(&source, &alias).unwrap();
    assert_eq!(
        export(&alias, None),
        Err(PngExportError::InvalidDestination)
    );
    fs::write(&destination, b"previous delivery").unwrap();
    assert_eq!(
        export(&destination, None),
        Err(PngExportError::DestinationChanged)
    );
    assert_eq!(
        export(&destination, Some("stale version")),
        Err(PngExportError::DestinationChanged)
    );
    assert_eq!(fs::read(&destination).unwrap(), b"previous delivery");
    fs::remove_file(&destination).unwrap();

    let receipt = export(&destination, None).unwrap();
    assert_eq!(receipt.target_size, None);
    assert_eq!(receipt.validation.block_factor, None);
    assert_eq!(receipt.validation.palette_id, None);
    assert!(receipt.validation.alpha.has_partial_alpha);
    assert!(receipt.validation.alpha.has_transparent_pixels);
    assert_eq!(image::open(&destination).unwrap().into_rgba16(), rgba);
    assert_eq!(fs::read(&preserved).unwrap(), before);
    assert_eq!(fs::read(&source).unwrap(), before);
    assert!(fs::read_dir(root.path()).unwrap().all(|entry| {
        !entry
            .unwrap()
            .file_name()
            .to_string_lossy()
            .starts_with(".gac-export")
    }));

    let pending = exports::prepare_png_export(&projects, input).unwrap();
    projects.close();
    assert_eq!(
        pending.run(&destination, None),
        Err(PngExportError::ProjectRequired)
    );
}

#[test]
#[cfg(unix)]
fn save_folder_prefers_the_latest_receipt_and_skips_missing_or_project_folders() {
    use gameartcraft_core::exports::PngExportError;
    use std::os::unix::fs::symlink;

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("Desktop");
    let images = folder.join("assets/knight");
    fs::create_dir_all(&images).unwrap();
    fs::write(
        images.join("revision.png"),
        include_bytes!("fixtures/approved-knight/assets/knight/revision.png"),
    )
    .unwrap();
    fs::write(
        images.join("revision.generation.json"),
        include_bytes!("fixtures/approved-knight/assets/knight/revision.generation.json"),
    )
    .unwrap();
    let pictures = root.path().join("Pictures");
    let deliveries = root.path().join("Deliveries");
    fs::create_dir(&pictures).unwrap();
    fs::create_dir(&deliveries).unwrap();
    let desktop_alias = root.path().join("Desktop Alias");
    symlink(&folder, &desktop_alias).unwrap();

    let mut projects = Projects::default();
    let project = projects.create(&folder, "Export check").unwrap();
    let history = exports::prepare_export_history(&projects, project.id).unwrap();
    let fallbacks = [desktop_alias.clone(), pictures.clone()];
    let save_folder = || {
        let selection = history.save_folder(&fallbacks).unwrap().unwrap();
        assert_eq!(selection.project_folder, project.folder);
        selection.save_folder
    };
    assert_eq!(save_folder(), pictures.canonicalize().unwrap());
    let inside = desktop_alias.join("knight.png");
    assert_eq!(
        history.check_destination(&inside),
        Err(PngExportError::DestinationInsideProject)
    );
    assert!(!inside.exists());

    let revision = project.generation_records[0]
        .approved_revision
        .as_ref()
        .unwrap();
    let input = WritePngInput {
        project_id: project.id,
        revision_id: revision.revision_id,
    };
    for location in [&pictures, &deliveries] {
        exports::prepare_png_export(&projects, input)
            .unwrap()
            .run(&location.join("knight.png"), None)
            .unwrap();
    }
    assert_eq!(save_folder(), deliveries.canonicalize().unwrap());

    fs::remove_dir_all(&deliveries).unwrap();
    symlink(&folder, &deliveries).unwrap();
    assert_eq!(save_folder(), pictures.canonicalize().unwrap());
    fs::remove_file(&deliveries).unwrap();
    assert_eq!(save_folder(), pictures.canonicalize().unwrap());
    assert_eq!(
        history
            .save_folder(&[desktop_alias, deliveries])
            .unwrap()
            .unwrap()
            .save_folder,
        root.path().canonicalize().unwrap()
    );
}

#[test]
fn correction_approval_keeps_the_delivery_until_explicit_replacement_and_preserves_both_receipts() {
    use gameartcraft_core::exports::{ExportReceiptInput, ListExportsInput, PngExportError};
    use gameartcraft_core::generation::RevisionReference;
    #[cfg(unix)]
    use std::os::unix::fs::MetadataExt;

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let source = root.path().join("knight-source.png");
    fs::write(&source, include_bytes!("fixtures/pixel-grid-soft.png")).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Knight").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let candidate = assets::import_png(&projects, scope, &source).unwrap();
    let grid = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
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
        },
    )
    .unwrap()
    .candidate;
    let r1 = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: grid.result_id,
            expected_sha256: grid.sha256,
            correction_parent: None,
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
            prepared: None,
        },
    )
    .unwrap();

    let history = ListExportsInput {
        project_id: project.id,
        asset_id: r1.asset_id,
    };
    let path = root.path().join("knight.png");
    let export = |projects: &Projects, revision_id, path: &std::path::Path, version| {
        exports::prepare_png_export(
            projects,
            WritePngInput {
                project_id: project.id,
                revision_id,
            },
        )
        .unwrap()
        .run(path, version)
    };
    let first = export(&projects, r1.revision_id, &path, None).unwrap();
    let previous_bytes = fs::read(&path).unwrap();
    let correction = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
            colors: None,
            trim: false,
            project_id: project.id,
            result_id: r1.revision.result_id,
            target_size: TargetSize {
                width: 64,
                height: 64,
            },
            manual_grid: Some(editing::PixelGrid {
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
    .candidate;
    let r2 = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: correction.result_id,
            expected_sha256: correction.sha256,
            correction_parent: Some(RevisionReference {
                asset_id: r1.asset_id,
                revision_id: r1.revision_id,
                source_id: r1.revision.source_id,
                sha256: r1.revision.sha256,
            }),
            prepared: None,
            name: None,
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap();
    assert_eq!(fs::read(&path).unwrap(), previous_bytes);
    assert_eq!(
        exports::list_exports(&projects, history)
            .unwrap()
            .entries
            .len(),
        1
    );

    projects.close();
    projects.open(&folder).unwrap();
    let receipts = exports::list_exports(&projects, history).unwrap().entries;
    assert_eq!(receipts[0].receipt, first);
    assert_eq!(receipts[0].replaced_by_export_id, None);
    assert_eq!(
        export(&projects, r2.revision_id, &path, None),
        Err(PngExportError::DestinationChanged)
    );

    let metadata = fs::metadata(&path).unwrap();
    #[cfg(windows)]
    let version = format!(
        "{}:{}",
        metadata.len(),
        metadata
            .modified()
            .unwrap()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    );
    #[cfg(unix)]
    let version = format!(
        "{}:{}:{}:{}:{}",
        metadata.dev(),
        metadata.ino(),
        metadata.len(),
        i128::from(metadata.mtime()) * 1_000_000_000 + i128::from(metadata.mtime_nsec()),
        i128::from(metadata.ctime()) * 1_000_000_000 + i128::from(metadata.ctime_nsec()),
    );
    // Save dialogs can return another spelling of the same entry on
    // case-insensitive volumes. Such a replacement keeps one path history.
    let alternate_spelling = path.with_file_name("Knight.png");
    let replacement = if alternate_spelling.is_file() {
        &alternate_spelling
    } else {
        &path
    };
    let second = export(&projects, r2.revision_id, replacement, Some(&version)).unwrap();
    assert_eq!(second.path, first.path);
    assert_ne!(fs::read(&path).unwrap(), previous_bytes);
    assert_eq!(second.revision.revision_id, r2.revision_id);
    assert_eq!(
        second.actual_size,
        ExportDimensions {
            width: 64,
            height: 64
        }
    );

    let other_path = root.path().join("knight-first-revision.png");
    let separate = export(&projects, r1.revision_id, &other_path, None).unwrap();
    projects.close();
    projects.open(&folder).unwrap();
    let receipts = exports::list_exports(&projects, history).unwrap().entries;
    assert_eq!(receipts.len(), 3);
    assert_eq!(receipts[0].receipt, separate);
    assert_eq!(receipts[0].replaced_by_export_id, None);
    assert_eq!(receipts[1].receipt, second);
    assert_eq!(receipts[1].replaced_by_export_id, None);
    assert_eq!(receipts[2].receipt, first);
    assert_eq!(receipts[2].replaced_by_export_id, Some(second.export_id));

    let (current, matches) = exports::open_written_png(
        &projects,
        ExportReceiptInput {
            project_id: project.id,
            export_id: first.export_id,
        },
    )
    .unwrap();
    assert_eq!(
        serde_json::json!({
            "width": current.dimensions.width,
            "height": current.dimensions.height,
            "matchesWrittenPng": matches,
        }),
        export_contract_fixture()["reopened"]
    );
    let inspected = exports::inspect_png(&projects, scope, &path).unwrap();
    assert_eq!(inspected.dimensions, second.actual_size);
    let bound = inspected.receipt.unwrap();
    assert_eq!(bound.export_id, second.export_id);
    assert_eq!(bound.revision, second.revision);
    assert_eq!(bound.source_size, second.source_size);
    assert_eq!(bound.target_size, second.target_size);
    let copied = root.path().join("copied-delivery.png");
    fs::copy(&path, &copied).unwrap();
    assert!(
        exports::inspect_png(&projects, scope, &copied)
            .unwrap()
            .receipt
            .is_none()
    );

    let latest = image::load_from_memory(&current.png).unwrap().into_rgba8();
    let previous = image::load_from_memory(&previous_bytes)
        .unwrap()
        .into_rgba8();
    assert_eq!(latest.dimensions(), (64, 64));
    assert_eq!(previous.dimensions(), (32, 32));
    assert_eq!(
        latest,
        image::open(folder.join(&r2.revision.image_path))
            .unwrap()
            .into_rgba8()
    );
}

#[test]
#[cfg(unix)]
fn recovers_interrupted_receipt_only_for_the_published_file_and_never_rewrites_it() {
    use gameartcraft_core::exports::{ListExportsInput, PngExportError};
    use std::os::unix::fs::{MetadataExt, symlink};

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    let source = root.path().join("knight-source.png");
    let destination = root.path().join("knight.png");
    let original = include_bytes!("fixtures/export-inspection/32.png");
    fs::create_dir(&folder).unwrap();
    fs::write(&source, original).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Recover export").unwrap();
    let candidate = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &source,
    )
    .unwrap();
    let approval = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: candidate.result_id,
            expected_sha256: candidate.sha256,
            correction_parent: None,
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
            prepared: None,
        },
    )
    .unwrap();
    let input = WritePngInput {
        project_id: project.id,
        revision_id: approval.revision_id,
    };
    let history = ListExportsInput {
        project_id: project.id,
        asset_id: approval.asset_id,
    };

    // A Project unable to persist intent never publishes the external file.
    let receipt_folder = folder.join("png-exports");
    let external_records = root.path().join("other-records");
    fs::create_dir(&external_records).unwrap();
    symlink(&external_records, &receipt_folder).unwrap();
    assert_eq!(
        exports::prepare_png_export(&projects, input)
            .unwrap()
            .run(&destination, None),
        Err(PngExportError::ReceiptUnavailable)
    );
    assert!(!destination.exists());
    assert_eq!(fs::read_dir(&external_records).unwrap().count(), 0);
    fs::remove_file(&receipt_folder).unwrap();

    let receipt = exports::prepare_png_export(&projects, input)
        .unwrap()
        .run(&destination, None)
        .unwrap();
    let committed = receipt_folder.join(format!("{}.json", receipt.export_id));
    let pending = receipt_folder.join("pending.json");
    let published_inode = fs::metadata(&destination).unwrap().ino();

    // Recreate the durable files left by interruption after external publish
    // and before the Project receipt received its final name.
    projects.close();
    fs::rename(&committed, &pending).unwrap();
    projects.open(&folder).unwrap();
    let restored = exports::list_exports(&projects, history).unwrap().entries;
    assert_eq!(restored.len(), 1);
    assert_eq!(restored[0].receipt, receipt);
    assert_eq!(fs::metadata(&destination).unwrap().ino(), published_inode);
    assert_eq!(fs::read(&destination).unwrap(), original);

    // An unreachable destination keeps the intent while other exports continue.
    let drive = root.path().join("drive");
    let unmounted = root.path().join("unmounted");
    fs::create_dir(&drive).unwrap();
    let removable = exports::prepare_png_export(&projects, input)
        .unwrap()
        .run(&drive.join("knight.png"), None)
        .unwrap();
    let removable_record = receipt_folder.join(format!("{}.json", removable.export_id));
    projects.close();
    fs::rename(&removable_record, &pending).unwrap();
    fs::rename(&drive, &unmounted).unwrap();
    projects.open(&folder).unwrap();
    assert_eq!(
        exports::list_exports(&projects, history)
            .unwrap()
            .entries
            .len(),
        1
    );
    let later = exports::prepare_png_export(&projects, input)
        .unwrap()
        .run(&root.path().join("later.png"), None)
        .unwrap();
    fs::rename(&unmounted, &drive).unwrap();
    let restored = exports::list_exports(&projects, history).unwrap().entries;
    assert_eq!(
        restored
            .iter()
            .map(|entry| entry.receipt.export_id)
            .collect::<Vec<_>>(),
        [later.export_id, removable.export_id, receipt.export_id]
    );
    fs::remove_file(receipt_folder.join(format!("{}.json", later.export_id))).unwrap();
    fs::remove_file(&removable_record).unwrap();

    // A different file with the same bytes cannot prove the interrupted write.
    projects.close();
    fs::rename(&committed, &pending).unwrap();
    let substitute = root.path().join("substitute.png");
    fs::write(&substitute, original).unwrap();
    fs::rename(&substitute, &destination).unwrap();
    let substitute_inode = fs::metadata(&destination).unwrap().ino();
    assert_ne!(substitute_inode, published_inode);
    projects.open(&folder).unwrap();
    assert!(
        exports::list_exports(&projects, history)
            .unwrap()
            .entries
            .is_empty()
    );
    assert_eq!(fs::metadata(&destination).unwrap().ino(), substitute_inode);
    assert_eq!(fs::read(&destination).unwrap(), original);
    assert_eq!(
        exports::prepare_png_export(&projects, input)
            .unwrap()
            .run(&destination, None),
        Err(PngExportError::DestinationChanged)
    );
}

#[test]
fn an_old_revision_with_an_incomplete_png_checksum_cannot_be_delivered() {
    use sha2::{Digest, Sha256};
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    let images = folder.join("assets/knight");
    fs::create_dir_all(&images).unwrap();
    let png = include_bytes!("fixtures/approved-knight/assets/knight/revision.png");
    let hash = |bytes: &[u8]| {
        Sha256::digest(bytes)
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect::<String>()
    };
    let old = &png[..png.len() - 1];
    let record = include_str!("fixtures/approved-knight/assets/knight/revision.generation.json")
        .replace(&hash(png), &hash(old));
    fs::write(images.join("revision.png"), old).unwrap();
    fs::write(images.join("revision.generation.json"), record).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Legacy export").unwrap();
    let revision = project.generation_records[0]
        .approved_revision
        .as_ref()
        .unwrap();
    let destination = root.path().join("delivery.png");
    let export = exports::prepare_png_export(
        &projects,
        WritePngInput {
            project_id: project.id,
            revision_id: revision.revision_id,
        },
    )
    .unwrap();
    assert_eq!(
        export.run(&destination, None),
        Err(exports::PngExportError::InvalidRevisionPng)
    );
    assert!(!destination.exists());
    assert_eq!(fs::read(images.join("revision.png")).unwrap(), old);
}
