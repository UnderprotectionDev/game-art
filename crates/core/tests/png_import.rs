#![cfg(any(unix, windows))]

use gameartcraft_core::{
    assets::{
        self, ApprovalError, ApprovalInput, ImportError, ImportedSourceInput, ProjectAssetsInput,
    },
    editing::{self, ApplyPixelGridInput, CleanupInput, GridFit},
    generation::{ArtType, TargetSize},
    library::{GalleryFilter, GalleryListInput, GalleryPreviewInput, Library, PendingPreparation},
    projects::Projects,
};
use std::fs;

const PNG: &[u8] = include_bytes!("fixtures/populated-project/assets/knight/source.png");

#[test]
fn an_existing_hash_verified_source_with_a_truncated_iend_crc_still_reopens() {
    use sha2::{Digest, Sha256};

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Legacy").unwrap();
    let input = ProjectAssetsInput {
        project_id: project.id,
    };
    let external = root.path().join("original.png");
    fs::write(&external, PNG).unwrap();
    let source = assets::import_png(&projects, input, &external).unwrap();
    projects.close();

    // Model a pre-validation import, including the stored hash of its actual bytes.
    // The old decoder read the IEND header but accepted a short checksum.
    let old = &PNG[..PNG.len() - 1];
    let record = folder.join(&source.record_path);
    let hash = Sha256::digest(old)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<String>();
    let metadata = fs::read_to_string(&record)
        .unwrap()
        .replace(&source.sha256, &hash);
    fs::write(&record, &metadata).unwrap();
    fs::write(folder.join(&source.image_path), old).unwrap();
    projects.open(&folder).unwrap();
    let imports = assets::list_imports(&projects, input).unwrap();
    assert_eq!(imports.len(), 1);
    assert_eq!(imports[0].sha256, hash);
    assert_eq!(
        assets::approve(
            &projects,
            assets::ApprovalInput {
                project_id: project.id,
                result_id: source.result_id,
                expected_sha256: hash,
                prepared: None,
                correction_parent: None,
                name: Some("Legacy".into()),
                tags: vec![],
                operation_id: None,
            },
        ),
        Err(assets::ApprovalError::ArtifactUnavailable)
    );
    assert_eq!(fs::read_to_string(record).unwrap(), metadata);
    assert_eq!(fs::read(folder.join(source.image_path)).unwrap(), old);
}

#[test]
fn imports_a_png_without_a_provider_and_recovers_the_same_immutable_source() {
    let root = tempfile::tempdir().unwrap();
    let external = root.path().join("fern.PNG");
    fs::write(&external, PNG).unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Offline").unwrap();
    let input = ProjectAssetsInput {
        project_id: project.id,
    };
    let candidate = assets::import_png(&projects, input, &external).unwrap();
    assert_ne!(candidate.source_id, candidate.result_id);
    assert_eq!(
        (candidate.width, candidate.height, candidate.has_alpha),
        (2, 2, true)
    );
    assert_eq!(
        candidate.sha256,
        "5e9b433537f5a04b4f4d2ee36abd7352ed796d226e68b93611ededc94642db03"
    );
    assert_eq!(fs::read(&external).unwrap(), PNG);
    assert_eq!(fs::read(folder.join(&candidate.image_path)).unwrap(), PNG);
    let record_bytes = fs::read(folder.join(&candidate.record_path)).unwrap();
    let record: serde_json::Value = serde_json::from_slice(&record_bytes).unwrap();
    assert_eq!(record["kind"], "import");
    assert_eq!(record["sourcePath"], record["imagePath"]);
    assert_eq!(record["sourceSha256"], record["sha256"]);
    assert!(record["assetId"].is_null());
    assert!(record["revisionId"].is_null());
    assert!(record["generation"].is_null());
    assert!(record["local"].is_null());
    assert!(record["targetSize"].is_null());
    assert_eq!(
        assets::list_imports(&projects, input).unwrap(),
        vec![candidate.clone()]
    );
    projects.close();
    fs::rename(&external, root.path().join("moved.png")).unwrap();
    let mut reopened = Projects::default();
    let project = reopened.open(&folder).unwrap();
    assert_eq!(project.generation_records.len(), 1);
    assert_eq!(project.generation_records[0].source_id, candidate.source_id);
    assert_eq!(project.generation_records[0].result_id, candidate.result_id);
    assert!(project.generation_records[0].approved_revision.is_none());
    assert_eq!(
        assets::list_imports(&reopened, input).unwrap(),
        vec![candidate.clone()]
    );
    let source_input = ImportedSourceInput {
        project_id: project.id,
        result_id: candidate.result_id,
    };
    assets::imported_source_preview(&reopened, source_input).unwrap();
    assert_eq!(fs::read(folder.join(&candidate.image_path)).unwrap(), PNG);
    assert_eq!(
        fs::read(folder.join(&candidate.record_path)).unwrap(),
        record_bytes
    );
}

#[test]
fn invalid_or_missing_png_does_not_publish_a_candidate_and_project_scope_is_required() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Offline").unwrap();
    let input = ProjectAssetsInput {
        project_id: project.id,
    };
    let external = root.path().join("not-png.png");
    assert_eq!(
        assets::import_png(&projects, input, &external),
        Err(ImportError::FileUnreadable)
    );
    fs::write(&external, b"not a PNG").unwrap();
    assert_eq!(
        assets::import_png(&projects, input, &external),
        Err(ImportError::InvalidPng)
    );
    for length in [30, PNG.len() - 12, PNG.len() - 1] {
        fs::write(&external, &PNG[..length]).unwrap();
        assert_eq!(
            assets::import_png(&projects, input, &external),
            Err(ImportError::InvalidPng),
            "accepted truncated PNG of length {length}"
        );
    }
    let mut damaged = PNG.to_vec();
    *damaged.last_mut().unwrap() ^= 1;
    damaged.extend_from_slice(&PNG[PNG.len() - 12..]);
    fs::write(&external, damaged).unwrap();
    assert_eq!(
        assets::import_png(&projects, input, &external),
        Err(ImportError::InvalidPng)
    );
    assert!(assets::list_imports(&projects, input).unwrap().is_empty());
    fs::write(&external, PNG).unwrap();
    let other = ProjectAssetsInput {
        project_id: uuid::Uuid::new_v4(),
    };
    assert_eq!(
        assets::import_png(&projects, other, &external),
        Err(ImportError::ProjectRequired)
    );
    // The occupied assets path cannot be replaced.
    fs::write(folder.join("assets"), b"keep").unwrap();
    assert_eq!(
        assets::import_png(&projects, input, &external),
        Err(ImportError::CopyFailed)
    );
    assert_eq!(fs::read(folder.join("assets")).unwrap(), b"keep");
    assert_eq!(fs::read(&external).unwrap(), PNG);
    projects.close();
    assert_eq!(
        assets::import_png(&projects, input, &external),
        Err(ImportError::ProjectRequired)
    );
}

#[test]
fn preview_is_bounded_without_modifying_the_original_source() {
    let root = tempfile::tempdir().unwrap();
    let external = root.path().join("large.png");
    image::RgbaImage::from_pixel(1024, 512, image::Rgba([64, 128, 192, 255]))
        .save(&external)
        .unwrap();
    let original = fs::read(&external).unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Preview").unwrap();
    let candidate = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let preview = assets::imported_source_preview(
        &projects,
        ImportedSourceInput {
            project_id: project.id,
            result_id: candidate.result_id,
        },
    )
    .unwrap();
    let preview = image::load_from_memory_with_format(&preview, image::ImageFormat::Png)
        .unwrap()
        .into_rgba8();
    assert_eq!(preview.dimensions(), (256, 128));
    assert!(preview.pixels().all(|pixel| pixel.0 == [64, 128, 192, 255]));
    assert_eq!(fs::read(&external).unwrap(), original);
    assert_eq!(
        fs::read(folder.join(&candidate.image_path)).unwrap(),
        original
    );
}

#[test]
fn a_damaged_record_or_missing_source_does_not_hide_other_imports() {
    let root = tempfile::tempdir().unwrap();
    let external = root.path().join("fern.png");
    fs::write(&external, PNG).unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Damaged").unwrap();
    let input = ProjectAssetsInput {
        project_id: project.id,
    };
    let kept = assets::import_png(&projects, input, &external).unwrap();
    let missing = assets::import_png(&projects, input, &external).unwrap();
    fs::remove_file(folder.join(&missing.image_path)).unwrap();
    let damaged = folder.join("assets/damaged");
    fs::create_dir(&damaged).unwrap();
    fs::write(damaged.join("source.generation.json"), b"{").unwrap();

    let listed = assets::list_imports(&projects, input).unwrap();
    assert_eq!(listed.len(), 2);
    assert!(listed.contains(&kept) && listed.contains(&missing));
    let preview = |result_id| {
        assets::imported_source_preview(
            &projects,
            ImportedSourceInput {
                project_id: project.id,
                result_id,
            },
        )
    };
    assert!(preview(kept.result_id).is_ok());
    assert_eq!(
        preview(missing.result_id),
        Err(ImportError::ArtifactUnavailable)
    );
}

#[test]
fn confirms_only_the_exact_previewed_png_without_publishing_from_inspection() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("fern.png");
    fs::write(&external, PNG).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Confirm import").unwrap();
    let input = ProjectAssetsInput {
        project_id: project.id,
    };
    let inspection = assets::inspect_import_png(&projects, input, &external).unwrap();
    assert_eq!(
        (inspection.metadata.width, inspection.metadata.height),
        (2, 2)
    );
    assert_eq!(inspection.metadata.byte_length, PNG.len() as u64);
    assert!(assets::list_imports(&projects, input).unwrap().is_empty());
    assert!(!folder.join("assets").exists());
    let confirmed = assets::ConfirmImportInput {
        project_id: input.project_id,
        art_type: None,
        target_size: None,
    };
    fs::write(&external, b"changed after preview").unwrap();
    assert_eq!(
        assets::import_confirmed_png(&projects, confirmed, &external, &inspection.metadata.sha256),
        Err(ImportError::FileChanged)
    );
    assert!(!folder.join("assets").exists());
    image::RgbaImage::from_pixel(4, 3, image::Rgba([22, 33, 44, 255]))
        .save(&external)
        .unwrap();
    assert_eq!(
        assets::import_confirmed_png(&projects, confirmed, &external, &inspection.metadata.sha256),
        Err(ImportError::FileChanged)
    );
    assert!(assets::list_imports(&projects, input).unwrap().is_empty());

    let inspection = assets::inspect_import_png(&projects, input, &external).unwrap();
    let bytes = fs::read(&external).unwrap();
    let candidate =
        assets::import_confirmed_png(&projects, confirmed, &external, &inspection.metadata.sha256)
            .unwrap();
    assert_eq!((candidate.width, candidate.height), (4, 3));
    assert_eq!(candidate.sha256, inspection.metadata.sha256);
    assert_eq!(fs::read(folder.join(candidate.image_path)).unwrap(), bytes);
    assert_eq!(fs::read(&external).unwrap(), bytes);
}

fn png_of(path: &std::path::Path, edge: u32) {
    image::RgbaImage::from_fn(edge, edge, |x, y| {
        image::Rgba([(x / 8 * 8) as u8, (y / 8 * 8) as u8, 90, 255])
    })
    .save(path)
    .unwrap();
}

#[test]
fn inspection_reports_only_reliable_grids_with_whole_sprite_cells() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project_id = projects.create(&folder, "Import").unwrap().id;
    let input = ProjectAssetsInput { project_id };
    let external = root.path().join("grid.png");
    let blocks = image::RgbaImage::from_fn(512, 512, |x, y| {
        let (x, y) = (x / 16, y / 16);
        image::Rgba([(x * 8) as u8, (y * 8) as u8, 50, 255])
    });
    blocks.save(&external).unwrap();
    let inspected = assets::inspect_import_png(&projects, input, &external).unwrap();
    assert_eq!(
        (inspected.metadata.width, inspected.metadata.height),
        (512, 512)
    );
    assert_eq!(
        serde_json::to_value(inspected.metadata).unwrap()["spriteSize"],
        serde_json::json!({ "width": 32, "height": 32 }),
    );

    let partial = image::imageops::crop_imm(&blocks, 1, 0, 511, 512);
    partial.to_image().save(&external).unwrap();
    let inspected = assets::inspect_import_png(&projects, input, &external).unwrap();
    assert!(
        serde_json::to_value(inspected.metadata)
            .unwrap()
            .get("spriteSize")
            .is_none()
    );

    image::RgbaImage::from_pixel(64, 64, image::Rgba([30, 40, 50, 255]))
        .save(&external)
        .unwrap();
    assert!(
        assets::inspect_import_png(&projects, input, &external)
            .unwrap()
            .metadata
            .sprite_size
            .is_none()
    );
    assert!(assets::list_imports(&projects, input).unwrap().is_empty());
}

#[test]
fn inspection_and_import_refuse_large_and_invisible_pngs_with_distinct_errors() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project_id = projects.create(&folder, "Import").unwrap().id;
    let input = ProjectAssetsInput { project_id };
    let external = root.path().join("source.png");
    let assert_rejected = |expected| {
        assert_eq!(
            assets::inspect_import_png(&projects, input, &external).unwrap_err(),
            expected
        );
        assert_eq!(
            assets::import_png(&projects, input, &external),
            Err(expected)
        );
        assert!(assets::list_imports(&projects, input).unwrap().is_empty());
    };

    for (width, height) in [(6_000, 6_000), (16_385, 1)] {
        // Write valid RGBA PNGs without a full-sized source allocation.
        let mut encoder = png::Encoder::new(fs::File::create(&external).unwrap(), width, height);
        encoder.set_color(png::ColorType::Rgba);
        encoder.set_compression(png::Compression::Fastest);
        let mut writer = encoder.write_header().unwrap();
        let mut stream = writer.stream_writer().unwrap();
        let row = vec![255; (width * 4) as usize];
        for _ in 0..height {
            std::io::Write::write_all(&mut stream, &row).unwrap();
        }
        stream.finish().unwrap();
        writer.finish().unwrap();
        assert_rejected(ImportError::PngTooLarge);
    }

    image::RgbaImage::from_pixel(8, 8, image::Rgba([80, 20, 50, 0]))
        .save(&external)
        .unwrap();
    assert_rejected(ImportError::PngNoVisiblePixels);

    let mut faint = image::ImageBuffer::from_pixel(8, 8, image::Rgba([80_u16, 20, 50, 0]));
    faint.get_pixel_mut(0, 0)[3] = 1;
    faint.save(&external).unwrap();
    assets::inspect_import_png(&projects, input, &external).unwrap();
    assets::import_png(&projects, input, &external).unwrap();
}

#[test]
fn a_preexisting_fully_transparent_import_still_opens() {
    use sha2::{Digest, Sha256};

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project_id = projects.create(&folder, "Import").unwrap().id;
    let input = ProjectAssetsInput { project_id };
    let external = root.path().join("source.png");
    image::RgbaImage::from_pixel(8, 8, image::Rgba([80, 20, 50, 255]))
        .save(&external)
        .unwrap();
    let candidate = assets::import_png(&projects, input, &external).unwrap();
    projects.close();

    let stored = folder.join(candidate.image_path);
    image::RgbaImage::from_pixel(8, 8, image::Rgba([80, 20, 50, 0]))
        .save(&stored)
        .unwrap();
    let sha256: String = Sha256::digest(fs::read(&stored).unwrap())
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect();
    let sidecar = folder.join(candidate.record_path);
    let mut record: serde_json::Value =
        serde_json::from_slice(&fs::read(&sidecar).unwrap()).unwrap();
    record["sha256"] = serde_json::json!(sha256);
    record["sourceSha256"] = serde_json::json!(sha256);
    fs::write(sidecar, serde_json::to_vec(&record).unwrap()).unwrap();

    projects.open(&folder).unwrap();
    let imports = assets::list_imports(&projects, input).unwrap();
    assert_eq!(imports.len(), 1);
    assert_eq!(imports[0].result_id, candidate.result_id);
    let preview = assets::imported_source_preview(
        &projects,
        ImportedSourceInput {
            project_id,
            result_id: candidate.result_id,
        },
    )
    .unwrap();
    let preview = image::load_from_memory(&preview).unwrap().into_rgba8();
    assert!(preview.pixels().all(|pixel| pixel[3] == 0));
}

#[test]
fn keeps_the_chosen_sprite_size_mode_and_file_name_after_a_restart() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("01-fener-bekcisi.png");
    png_of(&external, 256);
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Targets").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let import = |projects: &Projects, art_type, target_size: Option<TargetSize>| {
        let hash = assets::inspect_import_png(projects, scope, &external)
            .unwrap()
            .metadata
            .sha256;
        assets::import_confirmed_png(
            projects,
            assets::ConfirmImportInput {
                project_id: project.id,
                art_type,
                target_size,
            },
            &external,
            &hash,
        )
    };
    let square = |edge| {
        Some(TargetSize {
            width: edge,
            height: edge,
        })
    };
    for (art_type, target) in [
        (Some(ArtType::PixelArt), square(129)),
        (Some(ArtType::PixelArt), square(0)),
        (Some(ArtType::Hd), square(64)),
        (None, square(64)),
    ] {
        assert_eq!(
            import(&projects, art_type, target),
            Err(ImportError::InvalidTarget)
        );
    }
    assert!(!folder.join("assets").exists());

    let sized = import(&projects, Some(ArtType::PixelArt), square(64)).unwrap();
    let source_size = import(&projects, Some(ArtType::PixelArt), None).unwrap();
    let hd = import(&projects, Some(ArtType::Hd), None).unwrap();
    projects.close();
    projects.open(&folder).unwrap();

    let library = Library::new(&root.path().join("device"));
    let gallery = library.list(&projects, scope).unwrap();
    let saved = |id| {
        let import = gallery
            .imports
            .iter()
            .find(|import| import.result.result_id == id)
            .unwrap();
        assert_eq!(import.file_name.as_deref(), Some("01-fener-bekcisi.png"));
        (import.art_type, import.target_size)
    };
    assert_eq!(gallery.imports.len(), 3);
    assert_eq!(
        saved(sized.result_id),
        (Some(ArtType::PixelArt), square(64))
    );
    assert_eq!(
        saved(source_size.result_id),
        (Some(ArtType::PixelArt), None)
    );
    assert_eq!(saved(hd.result_id), (Some(ArtType::Hd), None));

    // The record keeps the name only, never where the file was.
    let record = fs::read_to_string(folder.join(&sized.record_path)).unwrap();
    assert!(!record.contains(root.path().to_str().unwrap()));

    // Search finds an import by the name the interface shows.
    let found = library
        .browse(
            &projects,
            GalleryListInput {
                project_id: project.id,
                filter: Some(GalleryFilter {
                    text: Some("Fener".into()),
                    tag: None,
                }),
            },
        )
        .unwrap()
        .matched_results
        .unwrap();
    assert_eq!(found.len(), 3);
}

#[test]
fn a_chosen_sprite_size_must_be_applied_before_approval_and_source_size_needs_nothing() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("tile.png");
    png_of(&external, 256);
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Gate").unwrap();
    let library = Library::new(&root.path().join("device"));
    let import = |target_size| {
        assets::prepare_import(
            &projects,
            assets::ConfirmImportInput {
                project_id: project.id,
                art_type: Some(ArtType::PixelArt),
                target_size,
            },
            external.clone(),
            None,
        )
        .unwrap()
        .run(Default::default())
        .unwrap()
    };
    let pending = |id| {
        library
            .record(
                &projects,
                GalleryPreviewInput {
                    project_id: project.id,
                    result_id: id,
                },
            )
            .unwrap()
            .pending_preparation
    };
    let approve = |result: &assets::Candidate| {
        assets::approve(
            &projects,
            ApprovalInput {
                project_id: project.id,
                result_id: result.result_id,
                expected_sha256: result.sha256.clone(),
                correction_parent: None,
                name: Some("Tile".into()),
                tags: vec![],
                operation_id: None,
                prepared: None,
            },
        )
    };
    let target = TargetSize {
        width: 64,
        height: 64,
    };
    let source_size = import(None);
    assert_eq!(pending(source_size.result_id), None);
    approve(&source_size).unwrap();

    let sized = import(Some(target));
    let wanted = Some(PendingPreparation {
        target_size: Some(target),
        hd: false,
    });
    assert_eq!(pending(sized.result_id), wanted);
    assert_eq!(approve(&sized), Err(ApprovalError::PreparationRequired));
    // The size gates approval only: the full-size image stays editable.
    let raw = editing::preview_cleanup(
        &projects,
        CleanupInput {
            project_id: project.id,
            result_id: sized.result_id,
            strokes: vec![],
        },
    );
    assert!(raw.is_ok(), "{:?}", raw.err());

    let request = ApplyPixelGridInput {
        project_id: project.id,
        result_id: sized.result_id,
        target_size: target,
        sampling: None,
        guide_revision_id: None,
        colors: None,
        trim: false,
        manual_grid: None,
        fit: GridFit::Pad,
        palette_id: None,
        alpha_threshold: None,
    };
    let wrong_request = ApplyPixelGridInput {
        target_size: TargetSize {
            width: 32,
            height: 32,
        },
        ..request
    };
    let preview = editing::preview_pixel_grid(&projects, wrong_request).unwrap();
    let premature = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: sized.result_id,
            expected_sha256: sized.sha256.clone(),
            correction_parent: None,
            name: Some("Tile".into()),
            tags: vec![],
            operation_id: None,
            prepared: Some(assets::PreparedApproval {
                request: wrong_request,
                metadata: preview.metadata,
            }),
        },
    );
    assert_eq!(premature, Err(ApprovalError::PreparationRequired));

    let wrong_grid = editing::apply_pixel_grid(&projects, wrong_request)
        .unwrap()
        .candidate;
    assert_eq!(pending(wrong_grid.result_id), wanted);
    assert_eq!(
        approve(&wrong_grid),
        Err(ApprovalError::PreparationRequired)
    );

    let grid = editing::apply_pixel_grid(&projects, request)
        .unwrap()
        .candidate;
    assert_eq!(pending(grid.result_id), None);
    let approval = approve(&grid).unwrap();
    assert_eq!(pending(approval.revision.result_id), None);
    // The import itself still waits for its size.
    assert_eq!(pending(sized.result_id), wanted);
}

#[test]
fn imports_saved_before_names_and_sizes_were_kept_still_open_and_approve() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("old.png");
    png_of(&external, 256);
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Old").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let imported = assets::import_png(&projects, scope, &external).unwrap();
    projects.close();
    let path = folder.join(&imported.record_path);
    let mut record: serde_json::Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
    let fields = record.as_object_mut().unwrap();
    fields.remove("fileName").unwrap();
    assert!(!fields.contains_key("artType"));
    let old = serde_json::to_vec_pretty(&record).unwrap();
    fs::write(&path, &old).unwrap();

    let project = projects.open(&folder).unwrap();
    assert!(project.damaged_records.is_empty());
    let gallery = Library::new(&root.path().join("device"))
        .list(&projects, scope)
        .unwrap();
    assert_eq!(gallery.imports[0].file_name, None);
    assert_eq!(gallery.imports[0].target_size, None);
    assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: imported.result_id,
            expected_sha256: imported.sha256,
            correction_parent: None,
            name: Some("Old".into()),
            tags: vec![],
            operation_id: None,
            prepared: None,
        },
    )
    .unwrap();
    assert_eq!(fs::read(path).unwrap(), old);
}

#[test]
fn inspection_names_the_newest_import_of_the_same_bytes() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("crate.png");
    fs::write(&external, PNG).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Twice").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let existing = |projects: &Projects, path: &std::path::Path| {
        assets::inspect_import_png(projects, scope, path)
            .unwrap()
            .metadata
            .existing
            .map(|existing| (existing.result.result_id, existing.file_name))
    };
    assert_eq!(existing(&projects, &external), None);
    let first = assets::import_png(&projects, scope, &external).unwrap();
    let copy = root.path().join("copy.png");
    fs::copy(&external, &copy).unwrap();
    let named = Some((first.result_id, Some("crate.png".to_owned())));
    assert_eq!(existing(&projects, &copy), named);
    projects.close();
    projects.open(&folder).unwrap();
    assert_eq!(existing(&projects, &copy), named);
    // Importing it again stays possible and becomes the newest one.
    let second = assets::import_png(&projects, scope, &copy).unwrap();
    assert_eq!(
        existing(&projects, &external),
        Some((second.result_id, Some("copy.png".to_owned())))
    );
    png_of(&external, 4);
    assert_eq!(existing(&projects, &external), None);
}

#[test]
fn inspection_and_confirmation_use_the_same_grid_source_limit() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let project_id = Projects::default()
        .create(&folder, "Import limit")
        .unwrap()
        .id;
    let mut projects = Projects::default();
    projects.open(&folder).unwrap();
    let external = root.path().join("large.png");
    image::GrayImage::from_pixel(4097, 4097, image::Luma([200]))
        .save(&external)
        .unwrap();
    let inspection =
        assets::inspect_import_png(&projects, ProjectAssetsInput { project_id }, &external)
            .unwrap();
    assert!(!inspection.metadata.pixel_art_eligible);
    let input = assets::ConfirmImportInput {
        project_id,
        art_type: Some(gameartcraft_core::generation::ArtType::PixelArt),
        target_size: Some(gameartcraft_core::generation::TargetSize {
            width: 64,
            height: 64,
        }),
    };
    assert_eq!(
        assets::import_confirmed_png(&projects, input, &external, &inspection.metadata.sha256),
        Err(assets::ImportError::PixelArtSourceTooLarge)
    );
    assert!(
        assets::list_imports(&projects, ProjectAssetsInput { project_id })
            .unwrap()
            .is_empty()
    );
    let hd = assets::import_confirmed_png(
        &projects,
        assets::ConfirmImportInput {
            art_type: Some(gameartcraft_core::generation::ArtType::Hd),
            target_size: None,
            ..input
        },
        &external,
        &inspection.metadata.sha256,
    )
    .unwrap();
    assert_eq!((hd.width, hd.height), (4097, 4097));
}
