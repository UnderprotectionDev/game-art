// Project-backed tests require the Unix directory lock.

use gameartcraft_core::editing::{ApplyHdResizeInput, HdFit, HdResizeError, HdResizeResult};

#[test]
fn transport_agrees_on_source_cover_and_rejects_stretch() {
    let fixture: serde_json::Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/hd-resize.json"
    ))
    .unwrap();
    let source: ApplyHdResizeInput = serde_json::from_value(fixture["sourceSize"].clone()).unwrap();
    assert_eq!(source.target_size, None);
    let cover: ApplyHdResizeInput = serde_json::from_value(fixture["cover4K"].clone()).unwrap();
    assert_eq!(
        cover.target_size.map(|size| (size.width, size.height)),
        Some((3840, 2160))
    );
    assert_eq!(cover.fit, HdFit::Cover);
    assert!(serde_json::from_value::<ApplyHdResizeInput>(fixture["invalidFit"].clone()).is_err());
    let mut missing = fixture["sourceSize"].as_object().unwrap().clone();
    missing.remove("targetSize");
    assert!(serde_json::from_value::<ApplyHdResizeInput>(missing.into()).is_err());
    let prepared: Result<HdResizeResult, HdResizeError> =
        serde_json::from_value(fixture["prepared4K"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(prepared).unwrap(),
        fixture["prepared4K"]
    );
    assert_eq!(
        serde_json::to_value(Err::<(), _>(HdResizeError::ProcessingLimit)).unwrap(),
        fixture["processingLimit"]
    );
}

#[cfg(unix)]
use gameartcraft_core::{
    assets::{self, ApprovalInput},
    editing::{
        self, AlphaProfile, ApplyBackgroundInput, BackgroundMethod, CleanupInput, CleanupPoint,
        SaveCleanupInput,
    },
    exports::{self, ExportDimensions, ExportReceiptInput, WritePngInput},
    generation::{ArtType, GenerationSettings, Grid, TargetSize},
    jobs::{AttemptRequest, GenerationProvider, Jobs, ProviderEvent, StartJob, TerminalOutcome},
    projects::Projects,
};
#[cfg(unix)]
use image::{Rgba, RgbaImage};
#[cfg(unix)]
use std::{
    fs,
    path::PathBuf,
    sync::{
        Arc,
        atomic::{AtomicUsize, Ordering},
    },
    time::Duration,
};
#[cfg(unix)]
use uuid::Uuid;

#[cfg(unix)]
struct FixtureProvider {
    folder: PathBuf,
    calls: AtomicUsize,
}

#[cfg(unix)]
impl GenerationProvider for FixtureProvider {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        if !observe(ProviderEvent::BeforeSubmission) {
            return TerminalOutcome::UsageLimit;
        }
        self.calls.fetch_add(1, Ordering::SeqCst);
        let turn_id = request.attempt_id.to_string();
        let thread_id = format!("thread-{turn_id}");
        observe(ProviderEvent::Bound {
            thread_id: thread_id.clone(),
            turn_id: turn_id.clone(),
            artifact_root: self.folder.clone(),
            binary_version: "0.174.0".into(),
        });
        observe(ProviderEvent::ImageStarted {
            thread_id: thread_id.clone(),
            turn_id: turn_id.clone(),
            tool_id: "image".into(),
        });
        assert!(observe(ProviderEvent::ImageCompleted {
            thread_id,
            turn_id,
            tool_id: "image".into(),
            path: self.folder.join("source.png"),
            observed_input_images: Some(vec![]),
        }));
        TerminalOutcome::Completed
    }
}

#[cfg(unix)]
#[test]
fn generated_hd_cleanup_exports_source_size_2k_contain_and_4k_cover() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    let provider_folder = root.path().join("provider");
    fs::create_dir(&folder).unwrap();
    fs::create_dir(&provider_folder).unwrap();
    let original = RgbaImage::from_fn(4, 2, |x, _| {
        if x == 0 {
            Rgba([0, 0, 255, 0])
        } else {
            Rgba([230, 40, 20, 128])
        }
    });
    original.save(provider_folder.join("source.png")).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "HD artwork").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let provider = Arc::new(FixtureProvider {
        folder: provider_folder,
        calls: AtomicUsize::new(0),
    });
    let target = TargetSize {
        width: 2048,
        height: 2048,
    };
    jobs.start(
        &projects,
        StartJob {
            project_id: project.id,
            request_id: Uuid::new_v4(),
            prompt: "A character with a translucent red cape".into(),
            candidate_count: 1,
            settings: Some(GenerationSettings {
                art_type: ArtType::Hd,
                target_size: Some(target),
                grid: Grid::None,
                transparent_background: true,
            }),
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
        provider.clone(),
    )
    .unwrap();
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(30)));
    let source = jobs.list(&projects).unwrap()[0].slots[0].attempts[0]
        .candidate
        .clone()
        .unwrap();
    let source_path = folder.join(&source.image_path);
    let original_bytes = fs::read(&source_path).unwrap();
    let background = editing::apply_background(
        &projects,
        ApplyBackgroundInput {
            project_id: project.id,
            result_id: source.result_id,
            method: BackgroundMethod::Auto,
            profile: AlphaProfile::PreserveGradients,
        },
    )
    .unwrap();
    let input = CleanupInput {
        project_id: project.id,
        result_id: background.candidate.result_id,
        strokes: vec![vec![vec![CleanupPoint { x: 3, y: 0 }]].into()],
    };
    let preview = editing::preview_cleanup(&projects, input.clone()).unwrap();
    let cleaned = editing::apply_cleanup(
        &projects,
        SaveCleanupInput {
            input,
            expected_sha256: preview.metadata.sha256,
        },
    )
    .unwrap();
    let approve = |candidate: &assets::Candidate| {
        assets::approve(
            &projects,
            ApprovalInput {
                project_id: project.id,
                result_id: candidate.result_id,
                expected_sha256: candidate.sha256.clone(),
                prepared: None,
                correction_parent: None,
                name: Some("Test Asset".into()),
                tags: vec![],
                operation_id: None,
            },
        )
    };
    assert_eq!(
        approve(&cleaned),
        Err(assets::ApprovalError::PreparationRequired)
    );

    let resized = editing::apply_hd_resize(
        &projects,
        ApplyHdResizeInput {
            project_id: project.id,
            result_id: cleaned.result_id,
            target_size: Some(target),
            fit: HdFit::Contain,
        },
    )
    .unwrap();
    let approved = approve(&resized.candidate).unwrap();
    let library = gameartcraft_core::library::Library::new(root.path());
    let record = library
        .record(
            &projects,
            gameartcraft_core::library::GalleryPreviewInput {
                project_id: project.id,
                result_id: approved.revision.result_id,
            },
        )
        .unwrap();
    assert_eq!(
        record
            .steps
            .iter()
            .map(|step| step.result.result_id)
            .collect::<Vec<_>>(),
        [
            approved.revision.result_id,
            resized.candidate.result_id,
            cleaned.result_id,
            background.candidate.result_id,
            source.result_id,
        ]
    );
    assert_eq!(record.source.sha256, source.sha256);
    let generation = record.generation.unwrap();
    assert!(
        generation
            .actual_settings
            .values()
            .all(serde_json::Value::is_null)
    );
    assert_eq!(
        generation.requested_settings["targetSize"],
        serde_json::json!(target)
    );
    let path = root.path().join("2k.png");
    let receipt = exports::prepare_png_export(
        &projects,
        WritePngInput {
            project_id: project.id,
            revision_id: approved.revision_id,
        },
    )
    .unwrap()
    .run(&path, None)
    .unwrap();

    assert_eq!(
        receipt.source_size,
        ExportDimensions {
            width: 4,
            height: 2
        }
    );
    assert_eq!(
        receipt.target_size,
        Some(ExportDimensions {
            width: 2048,
            height: 2048
        })
    );
    assert_eq!(receipt.actual_size, receipt.target_size.unwrap());
    assert!(receipt.validation.alpha.has_transparent_pixels);
    assert!(receipt.validation.alpha.has_partial_alpha);
    assert_eq!(receipt.validation.palette_id, None);
    assert_eq!(receipt.validation.block_factor, None);
    let delivered = image::open(&path).unwrap().into_rgba8();
    assert_eq!(delivered.dimensions(), (2048, 2048));
    for (x, y) in [(1100, 511), (1100, 1536), (1900, 600)] {
        assert_eq!(delivered.get_pixel(x, y).0, [0, 0, 0, 0]);
    }
    assert_eq!(delivered.get_pixel(1100, 600).0, [230, 40, 20, 128]);
    assert_eq!(delivered.get_pixel(1900, 1450).0, [230, 40, 20, 128]);
    let resize = receipt.validation.hd_resize.unwrap();
    assert_eq!(resize.fit, HdFit::Contain);
    assert_eq!(
        resize.fitted_size,
        TargetSize {
            width: 2048,
            height: 1024
        }
    );
    let edge = delivered.get_pixel(512, 850).0;
    assert_eq!(edge[..3], [230, 40, 20]);
    assert!((1..128).contains(&edge[3]));
    for (requested, fit, dimensions, fitted_size) in [
        (None, HdFit::Contain, (4, 2), (4, 2)),
        (
            Some(TargetSize {
                width: 3840,
                height: 2160,
            }),
            HdFit::Cover,
            (3840, 2160),
            (4320, 2160),
        ),
    ] {
        let prepared = editing::apply_hd_resize(
            &projects,
            ApplyHdResizeInput {
                project_id: project.id,
                result_id: cleaned.result_id,
                target_size: requested,
                fit,
            },
        )
        .unwrap();
        let approved = approve(&prepared.candidate).unwrap();
        let path = root.path().join(format!("delivery-{}.png", dimensions.0));
        let receipt = exports::prepare_png_export(
            &projects,
            WritePngInput {
                project_id: project.id,
                revision_id: approved.revision_id,
            },
        )
        .unwrap()
        .run(&path, None)
        .unwrap();
        assert_eq!(
            receipt.source_size,
            ExportDimensions {
                width: 4,
                height: 2
            }
        );
        assert_eq!(
            receipt.actual_size,
            ExportDimensions {
                width: dimensions.0,
                height: dimensions.1
            }
        );
        assert_eq!(receipt.target_size, Some(receipt.actual_size));
        let recipe = receipt.validation.hd_resize.unwrap();
        assert_eq!(recipe.fit, fit);
        assert_eq!(
            (recipe.fitted_size.width, recipe.fitted_size.height),
            fitted_size
        );
        assert!(receipt.validation.alpha.has_transparent_pixels);
        assert!(receipt.validation.alpha.has_partial_alpha);
        let (reopened, matches) = exports::open_written_png(
            &projects,
            ExportReceiptInput {
                project_id: project.id,
                export_id: receipt.export_id,
            },
        )
        .unwrap();
        assert!(matches);
        let delivered = image::load_from_memory(&reopened.png).unwrap().into_rgba8();
        assert_eq!(delivered.dimensions(), dimensions);
        if requested.is_none() {
            let mut expected = original.clone();
            expected.get_pixel_mut(3, 0)[3] = 0;
            assert_eq!(delivered, expected);
        } else {
            // 4K covers the target with a centered 240px horizontal crop.
            // Red reaches the top/bottom in the middle and the cleaned corner
            // remains transparent with no padding on either horizontal edge.
            assert_eq!(delivered.get_pixel(1920, 0).0, [230, 40, 20, 128]);
            assert_eq!(delivered.get_pixel(1920, 2159).0, [230, 40, 20, 128]);
            assert_eq!(delivered.get_pixel(3839, 0)[3], 0);
            assert_eq!(delivered.get_pixel(3839, 2159).0, [230, 40, 20, 128]);
        }
    }
    assert_eq!(fs::read(&source_path).unwrap(), original_bytes);
    assert_eq!(provider.calls.load(Ordering::SeqCst), 1);
}

#[cfg(unix)]
#[test]
fn hd_png_export_preserves_the_recorded_palette_lock_after_resampling() {
    use gameartcraft_core::{
        assets::ProjectAssetsInput,
        editing::ApplyPaletteLockInput,
        styles::{self, SavePaletteInput},
    };

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let path = root.path().join("two-colors.png");
    let red = [255, 0, 0, 255];
    let blue = [0, 0, 255, 128];
    RgbaImage::from_fn(2, 1, |x, _| Rgba(if x == 0 { red } else { blue }))
        .save(&path)
        .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "HD palette").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &path,
    )
    .unwrap();
    let palette_input = SavePaletteInput {
        editing_id: None,
        project_id: project.id,
        name: "Red and blue".into(),
        colors: vec!["#FF0000".into(), "#0000FF".into()],
    };
    let palette = styles::save_palette(&projects, palette_input.clone()).unwrap();
    let lock_input = ApplyPaletteLockInput {
        project_id: project.id,
        result_id: source.result_id,
        palette_id: Some(palette.id),
    };
    let locked = editing::apply_palette_lock(&projects, lock_input)
        .unwrap()
        .candidate;
    let unlocked = editing::apply_palette_lock(
        &projects,
        ApplyPaletteLockInput {
            palette_id: None,
            ..lock_input
        },
    )
    .unwrap()
    .candidate;
    styles::save_palette(
        &projects,
        SavePaletteInput {
            editing_id: Some(palette.id),
            colors: vec!["#000000".into(), "#FFFFFF".into()],
            ..palette_input
        },
    )
    .unwrap();
    projects.close();
    projects.open(&folder).unwrap();

    let resize = |candidate: &assets::Candidate, target_size| {
        editing::apply_hd_resize(
            &projects,
            ApplyHdResizeInput {
                project_id: project.id,
                result_id: candidate.result_id,
                target_size,
                fit: HdFit::Contain,
            },
        )
        .unwrap()
        .candidate
    };
    let locked_original_size = resize(&locked, None);
    assert_eq!(locked_original_size.sha256, locked.sha256);

    let target = Some(TargetSize {
        width: 8,
        height: 8,
    });
    let prepared = resize(&locked, target);
    let unconstrained = image::open(folder.join(resize(&unlocked, target).image_path))
        .unwrap()
        .into_rgba8();
    assert!(![&red[..3], &blue[..3]].contains(&&unconstrained.get_pixel(3, 3).0[..3]));

    let approved = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: prepared.result_id,
            expected_sha256: prepared.sha256.clone(),
            prepared: None,
            correction_parent: None,
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap();
    projects.close();
    projects.open(&folder).unwrap();
    let delivered_path = root.path().join("locked.png");
    let receipt = exports::prepare_png_export(
        &projects,
        WritePngInput {
            project_id: project.id,
            revision_id: approved.revision_id,
        },
    )
    .unwrap()
    .run(&delivered_path, None)
    .unwrap();
    assert_eq!(receipt.validation.palette_id, Some(palette.id));
    assert!(receipt.validation.alpha.has_transparent_pixels);
    assert!(receipt.validation.alpha.has_partial_alpha);
    assert_eq!(receipt.validation.block_factor, None);
    let delivered = image::open(&delivered_path).unwrap().into_rgba8();
    assert_eq!(delivered.dimensions(), (8, 8));
    assert_eq!(delivered.get_pixel(0, 3).0, red);
    assert_eq!(delivered.get_pixel(7, 3).0, blue);
    for (actual, control) in delivered.pixels().zip(unconstrained.pixels()) {
        assert_eq!(actual[3], control[3]);
        if actual[3] > 0 {
            assert!([&red[..3], &blue[..3]].contains(&&actual.0[..3]));
        }
    }
    assert_eq!(
        fs::read(&delivered_path).unwrap(),
        fs::read(folder.join(approved.revision.image_path)).unwrap()
    );
    assert_eq!(
        fs::read(folder.join(source.image_path)).unwrap(),
        fs::read(path).unwrap()
    );
}

#[cfg(unix)]
#[test]
fn a_16_bit_portrait_covers_4k_without_allocating_the_off_canvas_artwork() {
    use gameartcraft_core::assets::{ImportedSourceInput, ProjectAssetsInput};
    use image::{ColorType, ImageBuffer};

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let source_path = root.path().join("portrait.png");
    let color = [60_001_u16, 34_567, 12_345, 777];
    ImageBuffer::from_fn(1024, 1536, |x, y| {
        if !(480..1056).contains(&y) {
            Rgba([0, 50_000, 0, 65_535])
        } else if x < 32 {
            Rgba([0, 0, 65_535, 0])
        } else {
            Rgba(color)
        }
    })
    .save(&source_path)
    .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Portrait").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &source_path,
    )
    .unwrap();
    let target = TargetSize {
        width: 3840,
        height: 2160,
    };
    let result = editing::apply_hd_resize(
        &projects,
        ApplyHdResizeInput {
            project_id: project.id,
            result_id: source.result_id,
            target_size: Some(target),
            fit: HdFit::Cover,
        },
    )
    .unwrap();
    assert_eq!(
        result.settings.fitted_size,
        TargetSize {
            width: 3840,
            height: 5760
        }
    );
    let saved_path = folder.join(&result.candidate.image_path);
    let saved = image::open(&saved_path).unwrap();
    assert_eq!(saved.color(), ColorType::Rgba16);
    let rgba = saved.into_rgba16();
    assert_eq!(rgba.dimensions(), (3840, 2160));
    assert_eq!(rgba.get_pixel(1920, 16).0, color);
    assert_eq!(rgba.get_pixel(1920, 2143).0, color);
    assert_eq!(rgba.get_pixel(0, 1080).0, [0, 0, 0, 0]);
    let png = editing::prepare_hd_resize_preview(
        &projects,
        ImportedSourceInput {
            project_id: project.id,
            result_id: result.candidate.result_id,
        },
    )
    .unwrap()
    .run()
    .unwrap();
    assert_eq!(png, fs::read(saved_path).unwrap());
    assert!(matches!(
        editing::prepare_hd_resize_preview(
            &projects,
            ImportedSourceInput {
                project_id: project.id,
                result_id: source.result_id,
            }
        )
        .unwrap()
        .run(),
        Err(HdResizeError::ArtifactUnavailable)
    ));
}

#[cfg(unix)]
#[test]
fn imported_hd_artwork_keeps_its_identity_until_a_pixel_grid_is_chosen() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("portrait.png");
    RgbaImage::from_pixel(4, 2, Rgba([230, 40, 20, 128]))
        .save(&external)
        .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "HD import").unwrap();
    let inspected = assets::inspect_import_png(
        &projects,
        assets::ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let source = assets::import_confirmed_png(
        &projects,
        assets::ConfirmImportInput {
            project_id: project.id,
            art_type: Some(ArtType::Hd),
            target_size: None,
        },
        &external,
        &inspected.metadata.sha256,
    )
    .unwrap();
    let approved = assets::approve(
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
    let size = TargetSize {
        width: 4,
        height: 2,
    };
    let library = gameartcraft_core::library::Library::new(root.path());
    let hd_delivery = |result_id| {
        library
            .record(
                &projects,
                gameartcraft_core::library::GalleryPreviewInput {
                    project_id: project.id,
                    result_id,
                },
            )
            .unwrap()
            .hd_delivery
    };
    let delivery = hd_delivery(approved.revision.result_id).unwrap();
    assert_eq!((delivery.source_size, delivery.target_size), (size, size));

    // Revisions approved before the Target Size was applied to pixels keep a
    // framing-only value in their records.
    for result in [&source, &approved.revision] {
        let path = folder.join(&result.record_path);
        let mut record: serde_json::Value =
            serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
        record["targetSize"] = serde_json::json!({ "width": 2048, "height": 2048 });
        fs::write(path, serde_json::to_vec(&record).unwrap()).unwrap();
    }
    assert_eq!(
        hd_delivery(approved.revision.result_id)
            .unwrap()
            .target_size,
        size
    );
    let input = CleanupInput {
        project_id: project.id,
        result_id: approved.revision.result_id,
        strokes: vec![vec![vec![CleanupPoint { x: 0, y: 0 }]].into()],
    };
    let preview = editing::preview_cleanup(&projects, input.clone()).unwrap();
    let cleaned = editing::apply_cleanup(
        &projects,
        SaveCleanupInput {
            input,
            expected_sha256: preview.metadata.sha256,
        },
    )
    .unwrap();
    assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: cleaned.result_id,
            expected_sha256: cleaned.sha256.clone(),
            prepared: None,
            correction_parent: Some(gameartcraft_core::generation::RevisionReference {
                asset_id: approved.asset_id,
                revision_id: approved.revision_id,
                source_id: approved.revision.source_id,
                sha256: approved.revision.sha256.clone(),
            }),
            name: None,
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap();

    let grid = editing::apply_pixel_grid(
        &projects,
        editing::ApplyPixelGridInput {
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
            fit: editing::GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
        },
    )
    .unwrap();
    assert!(hd_delivery(grid.candidate.result_id).is_none());
}

/// The same samples in every PNG color type an import accepts.
#[cfg(unix)]
fn sample_images(width: u32, height: u32) -> [(&'static str, image::DynamicImage); 8] {
    use image::{DynamicImage, ImageBuffer};

    let samples = ImageBuffer::from_fn(width, height, |x, y| {
        let mix = (x * 7919 + y * 104_729 + x * y * 31).wrapping_mul(2_654_435_761);
        let alpha = match mix % 5 {
            0 => 0,
            1 => u16::MAX,
            _ => (mix >> 9) as u16,
        };
        Rgba([mix as u16, (mix >> 5) as u16, (mix >> 13) as u16, alpha])
    });
    let image = DynamicImage::ImageRgba16(samples);
    [
        ("rgba8", image.to_rgba8().into()),
        ("rgb8", image.to_rgb8().into()),
        ("gray8", image.to_luma8().into()),
        ("gray-alpha8", image.to_luma_alpha8().into()),
        ("rgb16", image.to_rgb16().into()),
        ("gray16", image.to_luma16().into()),
        ("gray-alpha16", image.to_luma_alpha16().into()),
        ("rgba16", image),
    ]
}

#[cfg(unix)]
struct HdProject {
    projects: Projects,
    folder: PathBuf,
    source: assets::Candidate,
    _root: tempfile::TempDir,
}

#[cfg(unix)]
impl HdProject {
    fn import(image: &image::DynamicImage) -> Self {
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join("project");
        fs::create_dir(&folder).unwrap();
        let path = root.path().join("source.png");
        image.save(&path).unwrap();
        let mut projects = Projects::default();
        let project = projects.create(&folder, "HD source").unwrap();
        let source = assets::import_png(
            &projects,
            assets::ProjectAssetsInput {
                project_id: project.id,
            },
            &path,
        )
        .unwrap();
        Self {
            projects,
            folder,
            source,
            _root: root,
        }
    }

    fn input(&self, (width, height): (u32, u32), fit: HdFit) -> ApplyHdResizeInput {
        ApplyHdResizeInput {
            project_id: self.projects.current().unwrap().id,
            result_id: self.source.result_id,
            target_size: Some(TargetSize { width, height }),
            fit,
        }
    }

    fn resize(&self, target: (u32, u32), fit: HdFit) -> image::DynamicImage {
        let result = editing::apply_hd_resize(&self.projects, self.input(target, fit)).unwrap();
        image::open(self.folder.join(result.candidate.image_path)).unwrap()
    }
}

/// Recorded from the implementation before the premultiplied input became a view.
#[cfg(unix)]
#[test]
fn delivery_pixels_match_the_recorded_version_1_outputs() {
    use sha2::{Digest, Sha256};

    let recorded = [
        (
            "rgba8",
            "7b93858b9ee9a1e24783016f420cc5c9fc57d6d4bc20189b4c5372fdac5a5edb",
        ),
        (
            "rgb8",
            "34c05c56657e6ccdb52a91a0d0fccda4b8558747d68942f36e180b80efa3f3b0",
        ),
        (
            "gray8",
            "e561ddb4b573fd60ff0de3f433c1d6c3ae7d1385fd6f1c7415690b022fdb1fff",
        ),
        (
            "gray-alpha8",
            "a042fcb4dd560c4727a279b2108395c1dbae432abc39962c1fc540c7784e0b6e",
        ),
        (
            "rgb16",
            "05e02dd316ff53604ca8836a9ea2d6086426c386a95605b6db32b03a330142ed",
        ),
        (
            "gray16",
            "6c14c4fd57d4fee5e7ccb4681819f800793f5c5a2cb6e5bc4c407d2982e64193",
        ),
        (
            "gray-alpha16",
            "99db11ce36b31b899639ffcbf44213b8d2868331a22006a976742bf8bee52597",
        ),
        (
            "rgba16",
            "cc149cc496318ca326953520c2cdd692ffaab34d8fd93df929fa6daebe4648c0",
        ),
    ];
    let actual = sample_images(37, 23).map(|(name, image)| {
        let project = HdProject::import(&image);
        let mut digest = Sha256::new();
        for (target, fit) in [
            ((16, 16), HdFit::Contain),
            ((90, 70), HdFit::Contain),
            ((37, 40), HdFit::Contain),
            ((20, 20), HdFit::Cover),
            ((74, 46), HdFit::Cover),
            ((64, 101), HdFit::Cover),
            ((20, 23), HdFit::Cover),
        ] {
            let output = project.resize(target, fit);
            digest.update(format!("{target:?}{fit:?}{:?}", output.color()));
            digest.update(output.as_bytes());
        }
        let hash: String = digest
            .finalize()
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect();
        (name, hash)
    });
    assert_eq!(actual, recorded.map(|(name, hash)| (name, hash.to_owned())));
}

/// Opaque red, half-transparent blue and transparent white columns.
#[cfg(unix)]
fn striped(width: u32, height: u32) -> image::DynamicImage {
    RgbaImage::from_fn(width, height, |x, _| match x * 4 / width {
        0 | 1 => Rgba([230, 40, 20, 255]),
        2 => Rgba([20, 40, 230, 128]),
        _ => Rgba([255, 255, 255, 0]),
    })
    .into()
}

#[cfg(unix)]
#[test]
fn large_sources_are_reduced_to_uhd_and_half_size() {
    for (source, target) in [((4096, 2304), (3840, 2160)), ((4096, 4096), (2048, 2048))] {
        let project = HdProject::import(&striped(source.0, source.1));
        let output = project.resize(target, HdFit::Contain).into_rgba8();
        assert_eq!(output.dimensions(), target);
        for y in [0, target.1 / 2, target.1 - 1] {
            for (eighth, expected) in [
                (1, [230, 40, 20, 255]),
                (3, [230, 40, 20, 255]),
                (5, [20, 40, 230, 128]),
                (7, [0, 0, 0, 0]),
            ] {
                assert_eq!(output.get_pixel(target.0 * eighth / 8, y).0, expected);
            }
        }
    }
}

#[cfg(unix)]
#[test]
fn closing_the_project_during_a_large_resize_saves_nothing() {
    let mut project = HdProject::import(&striped(4096, 4096));
    let saved = |folder: &PathBuf| fs::read_dir(folder.join("assets")).unwrap().count();
    let before = saved(&project.folder);
    let operation = editing::prepare_hd_resize(
        &project.projects,
        project.input((4095, 4095), HdFit::Contain),
    )
    .unwrap();
    let (started, running) = std::sync::mpsc::channel();
    let worker = std::thread::spawn(move || {
        started.send(()).unwrap();
        operation.run(gameartcraft_core::ActionId::new())
    });
    running.recv().unwrap();
    project.projects.close();
    assert_eq!(worker.join().unwrap(), Err(HdResizeError::ProjectRequired));
    assert_eq!(saved(&project.folder), before);
}
