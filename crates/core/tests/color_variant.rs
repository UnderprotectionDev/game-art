#![cfg(any(unix, windows))]

use gameartcraft_core::{
    assets::{self, ApprovalInput, ProjectAssetsInput},
    editing::{self, ColorVariantInput, MaterialVariation},
    jobs::Jobs,
    library::{GalleryPreviewInput, Library},
    projects::Projects,
};
use image::{Rgba, RgbaImage};
use serde_json::json;
use sha2::{Digest, Sha256};
use std::fs;

fn sha256(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

#[test]
fn a_potion_variant_previews_every_match_then_approves_a_masked_separate_asset() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("potion.png");
    // Top row includes a cork sharing the first red; bottom row holds the liquid.
    let original = [
        [128, 0, 0, 255],
        [9, 8, 7, 255],
        [128, 0, 0, 0],
        [128, 0, 0, 255],
        [192, 0, 0, 128],
        [255, 0, 0, 255],
    ];
    RgbaImage::from_fn(3, 2, |x, y| Rgba(original[(y * 3 + x) as usize]))
        .save(&external)
        .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Potion").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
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
        .unwrap()
    };
    let red = approve(&source);
    let red_png = fs::read(folder.join(&red.revision.image_path)).unwrap();
    let red_record = fs::read(folder.join(&red.revision.record_path)).unwrap();
    let request = json!({
        "projectId": project.id, "resultId": red.revision.result_id,
        "mappings": [
          {"source":[128,0,0],"target":[0,0,128]},
          {"source":[192,0,0],"target":[0,0,192]},
          {"source":[255,0,0],"target":[0,0,255]}
        ], "mask": null, "material": null
    });
    let input = |value| serde_json::from_value::<ColorVariantInput>(value).unwrap();
    let preview = editing::preview_color_variant(&projects, input(request.clone())).unwrap();
    let decode = |bytes: &[u8]| {
        image::load_from_memory(bytes)
            .unwrap()
            .into_rgba8()
            .into_raw()
    };
    assert_eq!(
        decode(&preview.png),
        [
            0, 0, 128, 255, 9, 8, 7, 255, 128, 0, 0, 0, 0, 0, 128, 255, 0, 0, 192, 128, 0, 0, 255,
            255
        ]
    );
    assert_eq!(preview.metadata.matched_pixels, 4);
    assert_eq!(fs::read_dir(folder.join("assets")).unwrap().count(), 2);
    let mut changed = request;
    changed["mask"] = json!({"x":0,"y":1,"width":3,"height":1});
    changed["mappings"][2]["target"] = json!([0, 32, 255]);
    let preview = editing::preview_color_variant(&projects, input(changed.clone())).unwrap();
    let expected = [
        128, 0, 0, 255, 9, 8, 7, 255, 128, 0, 0, 0, 0, 0, 128, 255, 0, 0, 192, 128, 0, 32, 255, 255,
    ];
    assert_eq!(decode(&preview.png), expected);
    assert_eq!(preview.metadata.matched_pixels, 3);
    let saved =
        editing::apply_color_variant(&projects, input(changed), &preview.metadata.sha256).unwrap();
    assert_eq!(saved.sha256, preview.metadata.sha256);
    assert_eq!(
        decode(&fs::read(folder.join(&saved.image_path)).unwrap()),
        expected
    );
    let record: serde_json::Value =
        serde_json::from_slice(&fs::read(folder.join(&saved.record_path)).unwrap()).unwrap();
    assert_eq!(record["lineage"], json!([red.revision.result_id]));
    assert_eq!(record["generation"], json!(null));
    assert_eq!(record["local"]["localSeed"], json!(null));
    assert!(record["local"]["selectionId"].is_string());
    assert_eq!(
        record["local"]["selectionSha256"].as_str().unwrap().len(),
        64
    );
    let blue = approve(&saved);
    assert_ne!(red.asset_id, blue.asset_id);
    assert_eq!(
        fs::read(folder.join(&red.revision.image_path)).unwrap(),
        red_png
    );
    assert_eq!(
        fs::read(folder.join(&red.revision.record_path)).unwrap(),
        red_record
    );
    projects.close();
    let reopened = projects.open(&folder).unwrap();
    assert_eq!(reopened.generation_records.len(), 4);
    assert_eq!(
        reopened
            .generation_records
            .iter()
            .filter(|r| r.active_revision == Some(true))
            .count(),
        2
    );
}

#[test]
fn material_seed_contract_and_deterministic_masked_rgba() {
    let fixture: serde_json::Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/color-variant.json"
    ))
    .unwrap();
    let contract = &fixture["input"];
    let input: ColorVariantInput = serde_json::from_value(contract.clone()).unwrap();
    assert_eq!(serde_json::to_value(&input).unwrap(), *contract);
    for seed in fixture["invalidSeeds"].as_array().unwrap() {
        let mut invalid = contract.clone();
        invalid["material"]["seed"] = seed.clone();
        assert!(serde_json::from_value::<ColorVariantInput>(invalid).is_err());
    }
    let apply: editing::SaveColorVariantInput =
        serde_json::from_value(fixture["applyInput"].clone()).unwrap();
    assert_eq!(serde_json::to_value(&apply).unwrap(), fixture["applyInput"]);
    assert_eq!(apply.input, input);
    for key in ["listInput", "savedPreviewInput"] {
        let read: assets::ImportedSourceInput =
            serde_json::from_value(fixture[key].clone()).unwrap();
        assert_eq!(serde_json::to_value(read).unwrap(), fixture[key]);
    }
    let result: assets::Candidate = serde_json::from_value(fixture["result"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(Ok::<_, editing::ColorVariantError>(result.clone())).unwrap(),
        json!({"Ok": fixture["result"]})
    );
    assert_eq!(
        serde_json::to_value(Ok::<_, editing::ColorVariantError>(vec![result])).unwrap(),
        json!({"Ok": [fixture["result"]]})
    );
    let metadata: editing::ColorVariantPreviewMetadata =
        serde_json::from_value(fixture["metadata"].clone()).unwrap();
    assert_eq!(serde_json::to_value(metadata).unwrap(), fixture["metadata"]);
    for code in fixture["errors"].as_array().unwrap() {
        let error: editing::ColorVariantError = serde_json::from_value(code.clone()).unwrap();
        assert_eq!(serde_json::to_value(error).unwrap(), *code);
        assert_eq!(
            serde_json::to_value(Err::<editing::ColorVariantPreviewMetadata, _>(error)).unwrap(),
            json!({"Err": code})
        );
        assert_eq!(
            serde_json::to_value(Err::<assets::Candidate, _>(error)).unwrap(),
            json!({"Err": code})
        );
        assert_eq!(
            serde_json::to_value(Err::<Vec<assets::Candidate>, _>(error)).unwrap(),
            json!({"Err": code})
        );
    }
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("potion.png");
    let original = [
        [128, 0, 0, 255],
        [9, 8, 7, 255],
        [128, 0, 0, 0],
        [128, 0, 0, 255],
        [192, 0, 0, 128],
        [255, 0, 0, 255],
    ];
    RgbaImage::from_fn(3, 2, |x, y| Rgba(original[(y * 3 + x) as usize]))
        .save(&external)
        .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Potion").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let input = ColorVariantInput {
        project_id: project.id,
        result_id: source.result_id,
        ..input
    };
    let preview = editing::preview_color_variant(&projects, input.clone()).unwrap();
    assert_eq!(json!(preview.metadata.width), fixture["metadata"]["width"]);
    assert_eq!(
        json!(preview.metadata.height),
        fixture["metadata"]["height"]
    );
    assert_eq!(
        json!(preview.metadata.matched_pixels),
        fixture["metadata"]["matchedPixels"]
    );
    let decode = |bytes: &[u8]| {
        image::load_from_memory(bytes)
            .unwrap()
            .into_rgba8()
            .into_raw()
    };
    let shared_png: Vec<u8> = serde_json::from_value(fixture["pngBytes"].clone()).unwrap();
    let shared_overlay: Vec<u8> =
        serde_json::from_value(fixture["matchesPngBytes"].clone()).unwrap();
    assert_eq!(
        sha256(&shared_png),
        fixture["metadata"]["sha256"].as_str().unwrap()
    );
    assert_eq!(decode(&preview.png), decode(&shared_png));
    assert_eq!(decode(&preview.matches_png), decode(&shared_overlay));
    // SHA256 v1 offset = 1, selected target tones are rotated independently of traversal.
    assert_eq!(
        decode(&preview.png),
        [
            128, 0, 0, 255, 9, 8, 7, 255, 128, 0, 0, 0, 0, 0, 192, 255, 0, 0, 255, 128, 0, 0, 128,
            255
        ]
    );
    assert_eq!(
        decode(&preview.matches_png),
        [
            42, 42, 42, 255, 8, 8, 8, 255, 42, 42, 42, 0, 255, 0, 255, 255, 255, 0, 255, 255, 255,
            0, 255, 255
        ]
    );
    let first =
        editing::apply_color_variant(&projects, input.clone(), &preview.metadata.sha256).unwrap();
    let mut reversed = input.clone();
    reversed.mappings.reverse();
    let second =
        editing::apply_color_variant(&projects, reversed, &preview.metadata.sha256).unwrap();
    assert_eq!(first.sha256, second.sha256);
    let record = |candidate: &assets::Candidate| {
        serde_json::from_slice::<serde_json::Value>(
            &fs::read(folder.join(&candidate.record_path)).unwrap(),
        )
        .unwrap()
    };
    let a = record(&first);
    let b = record(&second);
    assert_eq!(a["local"], b["local"]);
    assert_eq!(a["local"]["localSeed"], "18446744073709551615");
    assert_eq!(a["local"]["algorithmVersion"], "1");
    assert_eq!(a["local"]["parameters"]["materialId"], "potion-glass");
    assert_eq!(a["local"]["parameters"]["mask"], contract["mask"]);
    assert!(a["local"]["selectionId"].is_string());
    assert_eq!(a["local"]["selectionSha256"].as_str().unwrap().len(), 64);
    assert_eq!(a["local"]["parameters"]["inputSha256"], source.sha256);
    let mut different = input;
    different.material.as_mut().unwrap().seed = "0".into();
    let preview2 = editing::preview_color_variant(&projects, different.clone()).unwrap();
    assert_eq!(
        decode(&preview2.png),
        [
            128, 0, 0, 255, 9, 8, 7, 255, 128, 0, 0, 0, 0, 0, 128, 255, 0, 0, 192, 128, 0, 0, 255,
            255
        ]
    );
    assert_eq!(
        editing::apply_color_variant(&projects, different.clone(), &preview.metadata.sha256),
        Err(editing::ColorVariantError::StalePreview)
    );
    let third =
        editing::apply_color_variant(&projects, different, &preview2.metadata.sha256).unwrap();
    assert_ne!(third.result_id, first.result_id);
    assert_ne!(third.sha256, first.sha256);
    let c = record(&third);
    assert_eq!(c["local"]["localSeed"], "0");
    assert_eq!(c["local"]["selectionId"], a["local"]["selectionId"]);
    assert_eq!(c["local"]["selectionSha256"], a["local"]["selectionSha256"]);
    assert_eq!(
        c["local"]["parameters"]["mask"],
        a["local"]["parameters"]["mask"]
    );
    let saved = editing::prepare_color_variant_read(
        &projects,
        assets::ImportedSourceInput {
            project_id: project.id,
            result_id: first.result_id,
        },
    )
    .unwrap()
    .preview()
    .unwrap();
    assert_eq!(saved, fs::read(folder.join(&first.image_path)).unwrap());
    assert_eq!(
        fs::read(folder.join(&source.image_path)).unwrap(),
        fs::read(external).unwrap()
    );
}

#[test]
fn replays_saved_color_recipes_after_reopening_without_the_external_source_or_ai() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("potion.png");
    let original = [
        [128, 0, 0, 255], // Same red as the liquid, outside the selected row.
        [9, 8, 7, 255],
        [128, 0, 0, 0],
        [128, 0, 0, 255],
        [192, 0, 0, 128],
        [255, 0, 0, 255],
    ];
    RgbaImage::from_fn(3, 2, |x, y| Rgba(original[(y * 3 + x) as usize]))
        .save(&external)
        .unwrap();
    let source_png = fs::read(&external).unwrap();
    let source_sha256 = sha256(&source_png);
    let mut projects = Projects::default();
    let project_id = projects.create(&folder, "Potion recipes").unwrap().id;
    let source =
        assets::import_png(&projects, ProjectAssetsInput { project_id }, &external).unwrap();
    assert_eq!(source.sha256, source_sha256);
    let journal = root.path().join("jobs.sqlite3");
    let jobs = Jobs::new(&journal).unwrap();
    assert!(jobs.list_project(&projects, project_id).unwrap().is_empty());
    let input: ColorVariantInput = serde_json::from_value(json!({
        "projectId": project_id,
        "resultId": source.result_id,
        "mappings": [
            {"source":[128,0,0],"target":[0,0,128]},
            {"source":[192,0,0],"target":[0,0,192]},
            {"source":[255,0,0],"target":[0,0,255]}
        ],
        "mask": {"x":0,"y":1,"width":3,"height":1},
        "material": null
    }))
    .unwrap();
    let save = |input: ColorVariantInput| {
        let preview = editing::preview_color_variant(&projects, input.clone()).unwrap();
        editing::apply_color_variant(&projects, input, &preview.metadata.sha256).unwrap()
    };
    let seedless = save(input.clone());
    let seed = "18446744073709551615";
    let seeded = save(ColorVariantInput {
        material: Some(MaterialVariation {
            material_id: "potion-glass".into(),
            seed: seed.into(),
        }),
        ..input
    });

    fs::remove_file(external).unwrap();
    projects.close();
    drop(jobs);
    let mut reopened = Projects::default();
    assert_eq!(reopened.open(&folder).unwrap().id, project_id);
    let library = Library::new(root.path());
    let jobs = Jobs::new(&journal).unwrap();
    let cases = [
        (
            seedless,
            None,
            [[0, 0, 128, 255], [0, 0, 192, 128], [0, 0, 255, 255]],
        ),
        (
            seeded,
            Some(seed),
            [[0, 0, 192, 255], [0, 0, 255, 128], [0, 0, 128, 255]],
        ),
    ];
    for (saved, expected_seed, selected_pixels) in cases {
        let identity = GalleryPreviewInput {
            project_id,
            result_id: saved.result_id,
        };
        let record = library.record(&reopened, identity).unwrap();
        assert!(record.generation.is_none());
        assert_eq!(record.source.source_id, source.source_id);
        assert_eq!(record.source.sha256, source_sha256);
        assert_eq!(
            library.preview_source(&reopened, identity).unwrap(),
            source_png
        );
        let local = record.steps[0].local.as_ref().unwrap();
        assert_eq!(local.operation, "colorVariant");
        assert_eq!(local.algorithm_version, "1");
        assert_eq!(local.local_seed.as_deref(), expected_seed);
        assert_eq!(local.parameters["inputSha256"], source_sha256);
        assert_eq!(local.parameters["inputResultId"], json!(source.result_id));
        assert_eq!(
            local.parameters["mask"],
            json!({"x":0,"y":1,"width":3,"height":1})
        );
        assert!(local.selection_id.is_some());
        assert!(local.selection_sha256.is_some());

        // Rebuild the public apply input exclusively from the recovered recipe.
        let replay: ColorVariantInput = serde_json::from_value(json!({
            "projectId": project_id,
            "resultId": local.parameters["inputResultId"],
            "mappings": local.parameters["mappings"],
            "mask": local.parameters["mask"],
            "material": local.local_seed.as_ref().map(|seed| json!({
                "materialId": local.parameters["materialId"],
                "seed": seed,
            }))
        }))
        .unwrap();
        let preview = editing::preview_color_variant(&reopened, replay.clone()).unwrap();
        let replayed =
            editing::apply_color_variant(&reopened, replay, &preview.metadata.sha256).unwrap();
        assert_ne!(replayed.result_id, saved.result_id);
        assert_eq!(replayed.sha256, saved.sha256);
        let replay_identity = GalleryPreviewInput {
            project_id,
            result_id: replayed.result_id,
        };
        let replay_record = library.record(&reopened, replay_identity).unwrap();
        assert_eq!(replay_record.source, record.source);
        assert_eq!(replay_record.steps[0].local.as_ref(), Some(local));
        assert!(replay_record.generation.is_none());
        let saved_preview = |result_id| {
            editing::prepare_color_variant_read(
                &reopened,
                assets::ImportedSourceInput {
                    project_id,
                    result_id,
                },
            )
            .unwrap()
            .preview()
            .unwrap()
        };
        let saved_png = saved_preview(saved.result_id);
        assert_eq!(saved_preview(replayed.result_id), saved_png);
        let rgba = image::load_from_memory(&saved_png).unwrap().into_rgba8();
        assert_eq!(rgba.dimensions(), (3, 2));
        let expected: Vec<_> = original[..3]
            .iter()
            .chain(&selected_pixels)
            .flatten()
            .copied()
            .collect();
        assert_eq!(rgba.into_raw(), expected);
    }
    assert!(jobs.list_project(&reopened, project_id).unwrap().is_empty());
}

#[test]
fn sixteen_bit_variant_preserves_unselected_samples_and_rejects_invalid_masks() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("source.png");
    let source_pixels: [[u16; 4]; 4] = [
        [32896, 0, 0, 53210],
        [32897, 0, 0, 53210],
        [32896, 0, 0, 0],
        [32896, 0, 0, 1],
    ];
    image::ImageBuffer::<Rgba<u16>, Vec<u16>>::from_fn(2, 2, |x, y| {
        Rgba(source_pixels[(y * 2 + x) as usize])
    })
    .save(&external)
    .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Preserve RGBA16").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let mut input = ColorVariantInput {
        project_id: project.id,
        result_id: source.result_id,
        mappings: vec![editing::ColorMapping {
            source: [128, 0, 0],
            target: [0, 0, 255],
        }],
        mask: Some(editing::ColorMask {
            x: 0,
            y: 0,
            width: 2,
            height: 1,
        }),
        material: None,
    };
    let preview = editing::preview_color_variant(&projects, input.clone()).unwrap();
    let expected = [
        [0, 0, 65535, 53210],
        source_pixels[1],
        source_pixels[2],
        source_pixels[3],
    ];
    let saved =
        editing::apply_color_variant(&projects, input.clone(), &preview.metadata.sha256).unwrap();
    assert_eq!(
        image::open(folder.join(&saved.image_path))
            .unwrap()
            .into_rgba16()
            .into_raw(),
        expected.concat()
    );
    input.mask.as_mut().unwrap().width = 3;
    assert!(matches!(
        editing::preview_color_variant(&projects, input.clone()),
        Err(editing::ColorVariantError::InvalidSelection)
    ));
    input.mask = None;
    input.mappings.push(input.mappings[0]);
    assert!(matches!(
        editing::preview_color_variant(&projects, input),
        Err(editing::ColorVariantError::InvalidSelection)
    ));
    assert_eq!(fs::read_dir(folder.join("assets")).unwrap().count(), 2);
    let damaged_path = folder.join(&saved.image_path);
    let unmasked = ColorVariantInput {
        project_id: project.id,
        result_id: source.result_id,
        mappings: vec![editing::ColorMapping {
            source: [128, 0, 0],
            target: [0, 0, 255],
        }],
        mask: None,
        material: None,
    };
    let preview = editing::preview_color_variant(&projects, unmasked.clone()).unwrap();
    let saved =
        editing::apply_color_variant(&projects, unmasked, &preview.metadata.sha256).unwrap();
    fs::write(damaged_path, b"damaged").unwrap();
    let variants = editing::prepare_color_variant_read(
        &projects,
        assets::ImportedSourceInput {
            project_id: project.id,
            result_id: source.result_id,
        },
    )
    .unwrap()
    .list()
    .unwrap();
    assert_eq!(variants.len(), 1);
    assert_eq!(variants[0].result_id, saved.result_id);
    let record: serde_json::Value =
        serde_json::from_slice(&fs::read(folder.join(saved.record_path)).unwrap()).unwrap();
    assert!(record["local"]["selectionId"].is_string());
    assert_eq!(
        record["local"]["selectionSha256"].as_str().unwrap().len(),
        64
    );
}

#[test]
fn match_overlay_distinguishes_magenta_inside_and_outside_a_mask() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("magenta.png");
    RgbaImage::from_pixel(2, 1, Rgba([255, 0, 255, 255]))
        .save(&external)
        .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Magenta").unwrap();
    let source = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let input = ColorVariantInput {
        project_id: project.id,
        result_id: source.result_id,
        mappings: vec![editing::ColorMapping {
            source: [255, 0, 255],
            target: [0, 0, 255],
        }],
        mask: Some(editing::ColorMask {
            x: 0,
            y: 0,
            width: 1,
            height: 1,
        }),
        material: None,
    };
    let preview = editing::preview_color_variant(&projects, input).unwrap();
    assert_eq!(preview.metadata.matched_pixels, 1);
    let overlay = image::load_from_memory(&preview.matches_png)
        .unwrap()
        .into_rgba8();
    // Highlight is always magenta; inactive pixels are shown in grayscale
    // context, even when their original color was magenta too.
    assert_eq!(overlay.get_pixel(0, 0).0, [255, 0, 255, 255]);
    assert_eq!(overlay.get_pixel(1, 0).0, [170, 170, 170, 255]);
    assert_eq!(
        image::load_from_memory(&preview.png)
            .unwrap()
            .into_rgba8()
            .into_raw(),
        [0, 0, 255, 255, 255, 0, 255, 255]
    );
}
