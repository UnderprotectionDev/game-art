use gameartcraft_core::styles::{ListPalettesInput, PaletteError, SavePaletteInput};
#[cfg(unix)]
use gameartcraft_core::{projects::Projects, styles};
#[cfg(unix)]
use uuid::Uuid;

#[cfg(unix)]
#[test]
fn named_sixteen_color_palette_is_available_after_reopening_moved_project() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Forest").unwrap();
    let scope = ListPalettesInput {
        project_id: project.id,
    };
    assert!(
        styles::list_palettes(&projects, scope)
            .unwrap()
            .palettes
            .is_empty()
    );
    let colors = [
        "#1a1010", "#342020", "#563232", "#784343", "#9a5454", "#bc6565", "#de7676", "#ff8787",
        "#100f1a", "#202034", "#323256", "#434378", "#54549a", "#6565bc", "#7676de", "#8787ff",
    ]
    .map(str::to_owned)
    .to_vec();
    let saved = styles::save_palette(
        &projects,
        SavePaletteInput {
            editing_id: None,
            project_id: project.id,
            name: "Ember 16".into(),
            colors: colors.clone(),
        },
    )
    .unwrap();
    assert_eq!(saved.name, "Ember 16");
    assert_eq!(saved.colors, colors);
    let mut edit = SavePaletteInput {
        editing_id: Some(Uuid::new_v4()),
        project_id: project.id,
        name: "Ember Revised".into(),
        colors,
    };
    edit.colors[0] = "#aabbcc".into();
    assert_eq!(
        styles::save_palette(&projects, edit.clone()),
        Err(PaletteError::RecordNotFound)
    );
    assert_eq!(
        styles::list_palettes(&projects, scope).unwrap().palettes,
        vec![saved.clone()]
    );
    edit.editing_id = Some(saved.id);
    let updated = styles::save_palette(&projects, edit).unwrap();
    assert_eq!(updated.id, saved.id);
    assert_eq!(updated.name, "Ember Revised");
    assert_eq!(updated.colors[0], "#aabbcc");
    projects.close();
    assert_eq!(
        styles::list_palettes(&projects, scope),
        Err(PaletteError::ProjectRequired)
    );
    let moved = root.path().join("moved-art");
    std::fs::rename(folder, &moved).unwrap();
    let mut reopened = Projects::default();
    assert_eq!(reopened.open(&moved).unwrap().id, project.id);
    assert_eq!(
        styles::list_palettes(&reopened, scope).unwrap().palettes,
        vec![updated]
    );
    assert_eq!(
        styles::list_palettes(
            &reopened,
            ListPalettesInput {
                project_id: Uuid::new_v4()
            }
        ),
        Err(PaletteError::ProjectRequired)
    );
}

#[test]
fn shared_palette_contract_examples_round_trip() {
    use gameartcraft_core::styles::{Palette, PaletteList};
    use serde_json::{Value, json};
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/palettes.json"
    ))
    .unwrap();
    let list: ListPalettesInput = serde_json::from_value(fixture["listInput"].clone()).unwrap();
    assert_eq!(serde_json::to_value(list).unwrap(), fixture["listInput"]);
    let save: SavePaletteInput = serde_json::from_value(fixture["saveInput"].clone()).unwrap();
    assert_eq!(serde_json::to_value(save).unwrap(), fixture["saveInput"]);
    let palette: Palette = serde_json::from_value(fixture["palette"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(Ok::<_, PaletteError>(palette)).unwrap(),
        json!({"Ok": fixture["palette"]})
    );
    let listing: Result<PaletteList, PaletteError> =
        serde_json::from_value(fixture["listResult"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(listing).unwrap(),
        fixture["listResult"]
    );
    for code in fixture["errors"].as_array().unwrap() {
        let error: PaletteError = serde_json::from_value(code.clone()).unwrap();
        assert_eq!(
            serde_json::to_value(Err::<Palette, _>(error)).unwrap(),
            json!({"Err": code})
        );
    }
}

#[cfg(unix)]
#[test]
fn invalid_palette_inputs_are_rejected_without_creating_any_palette() {
    let fixture: serde_json::Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/palettes.json"
    ))
    .unwrap();
    let folder = tempfile::tempdir().unwrap();
    let mut projects = Projects::default();
    let project = projects.create(folder.path(), "Forest").unwrap();
    for invalid in fixture["invalidInputs"].as_array().unwrap() {
        let mut input: SavePaletteInput = serde_json::from_value(invalid.clone()).unwrap();
        input.project_id = project.id;
        let expected = if input.name.trim().is_empty() {
            PaletteError::InvalidName
        } else {
            PaletteError::InvalidColors
        };
        assert_eq!(styles::save_palette(&projects, input), Err(expected));
    }
    assert!(
        styles::list_palettes(
            &projects,
            ListPalettesInput {
                project_id: project.id
            }
        )
        .unwrap()
        .palettes
        .is_empty()
    );
}

#[cfg(unix)]
#[test]
fn failed_palette_save_preserves_existing_files_and_can_be_retried() {
    let folder = tempfile::tempdir().unwrap();
    let mut projects = Projects::default();
    let project = projects.create(folder.path(), "Forest").unwrap();
    let manifest_path = folder.path().join("gameartcraft.json");
    let manifest = std::fs::read(&manifest_path).unwrap();
    let reserved = folder.path().join("palettes");
    std::fs::write(&reserved, "user file").unwrap();
    let input = SavePaletteInput {
        editing_id: None,
        project_id: project.id,
        name: "Ember".into(),
        colors: vec!["#123ABC".into()],
    };
    assert_eq!(
        styles::save_palette(&projects, input.clone()),
        Err(PaletteError::WriteFailed)
    );
    assert_eq!(std::fs::read(&reserved).unwrap(), b"user file");
    assert_eq!(
        styles::list_palettes(
            &projects,
            ListPalettesInput {
                project_id: project.id
            }
        ),
        Err(PaletteError::ReadFailed)
    );
    std::fs::remove_file(&reserved).unwrap();
    let palette = styles::save_palette(&projects, input).unwrap();
    assert_eq!(std::fs::read(&manifest_path).unwrap(), manifest);
    assert_eq!(
        styles::list_palettes(
            &projects,
            ListPalettesInput {
                project_id: project.id
            }
        )
        .unwrap()
        .palettes,
        vec![palette]
    );
}

/// Write a palette file that this build cannot use and return its bytes.
#[cfg(unix)]
fn write_unusable_palette(folder: &std::path::Path, id: Uuid, body: &str) -> Vec<u8> {
    std::fs::write(folder.join(format!("palettes/{id}.json")), body).unwrap();
    body.as_bytes().to_vec()
}

#[cfg(unix)]
#[test]
fn a_damaged_palette_does_not_block_using_a_healthy_one() {
    use gameartcraft_core::{
        generation::ArtType,
        styles::{SaveStyleProfileInput, StyleProfileError},
    };
    let folder = tempfile::tempdir().unwrap();
    let mut projects = Projects::default();
    let project = projects.create(folder.path(), "Forest").unwrap();
    let input = SavePaletteInput {
        editing_id: None,
        project_id: project.id,
        name: "Ember".into(),
        colors: vec!["#123ABC".into()],
    };
    let healthy = styles::save_palette(&projects, input.clone()).unwrap();
    let broken = Uuid::new_v4();
    let bytes = write_unusable_palette(folder.path(), broken, "{");

    let edit = |editing_id| SavePaletteInput {
        editing_id: Some(editing_id),
        name: "Ember Revised".into(),
        ..input.clone()
    };
    assert_eq!(
        styles::save_palette(&projects, edit(healthy.id)).map(|palette| palette.name),
        Ok("Ember Revised".into())
    );
    let profile = |palette_id| SaveStyleProfileInput {
        editing_id: None,
        project_id: project.id,
        name: "Warm".into(),
        rules: String::new(),
        art_type: ArtType::PixelArt,
        palette_id: Some(palette_id),
        palette_lock: true,
        reference_revision_id: None,
        reference_names: None,
    };
    // Choosing the damaged palette stops instead of using the healthy one.
    assert_eq!(
        styles::save_palette(&projects, edit(broken)),
        Err(PaletteError::ReadFailed)
    );
    assert_eq!(
        styles::save_style_profile(&projects, profile(broken)),
        Err(StyleProfileError::InvalidPalette)
    );
    assert_eq!(
        styles::save_style_profile(&projects, profile(healthy.id))
            .map(|profile| profile.palette_id),
        Ok(Some(healthy.id))
    );
    assert_eq!(
        std::fs::read(folder.path().join(format!("palettes/{broken}.json"))).unwrap(),
        bytes
    );
}

#[cfg(unix)]
#[test]
fn listing_reports_each_unusable_palette_and_leaves_its_entry_intact() {
    use std::{fs, os::unix::fs::symlink, path::PathBuf};

    use serde_json::json;
    use styles::PaletteDamageReason::{InvalidRecord, UnsupportedVersion};

    let folder = tempfile::tempdir().unwrap();
    let mut projects = Projects::default();
    let project = projects.create(folder.path(), "Forest").unwrap();
    let input = SavePaletteInput {
        editing_id: None,
        project_id: project.id,
        name: "Ember".into(),
        colors: vec!["#123ABC".into()],
    };
    let ember = styles::save_palette(&projects, input.clone()).unwrap();
    let ash = styles::save_palette(
        &projects,
        SavePaletteInput {
            name: "Ash".into(),
            ..input
        },
    )
    .unwrap();
    let [malformed, newer, colors, mismatched, directory, link] =
        std::array::from_fn(|_| Uuid::new_v4());
    let entries = [
        (malformed, "{".into(), InvalidRecord),
        (
            newer,
            json!({"schemaVersion": 2, "newField": true}).to_string(),
            UnsupportedVersion,
        ),
        (
            colors,
            json!({"schemaVersion": 1, "palette": {
                "id": colors, "name": "Invalid", "colors": ["#XYZXYZ"]
            }})
            .to_string(),
            InvalidRecord,
        ),
        (
            mismatched,
            json!({"schemaVersion": 1, "palette": &ember}).to_string(),
            InvalidRecord,
        ),
    ];
    let relative = |id| PathBuf::from(format!("palettes/{id}.json"));
    let path = |id| folder.path().join(relative(id));
    for (id, body, _) in &entries {
        write_unusable_palette(folder.path(), *id, body);
    }
    fs::create_dir(path(directory)).unwrap();
    let link_target = folder.path().join("palette-link-target.json");
    let link_bytes = json!({"schemaVersion": 1, "palette": {
        "id": link, "name": "Linked", "colors": ["#123ABC"]
    }})
    .to_string();
    fs::write(&link_target, &link_bytes).unwrap();
    symlink(&link_target, path(link)).unwrap();

    let listing = styles::list_palettes(
        &projects,
        ListPalettesInput {
            project_id: project.id,
        },
    )
    .unwrap();
    let mut damaged: Vec<_> = entries
        .iter()
        .map(|(id, _, reason)| (*id, *reason))
        .collect();
    damaged.extend([(directory, InvalidRecord), (link, InvalidRecord)]);
    damaged.sort_by_key(|(id, _)| *id);
    for (id, body, _) in entries {
        assert_eq!(fs::read(path(id)).unwrap(), body.as_bytes());
    }
    assert_eq!(fs::read_link(path(link)).unwrap(), link_target);
    assert_eq!(fs::read(link_target).unwrap(), link_bytes.as_bytes());
    assert!(path(directory).is_dir());
    assert_eq!(listing.palettes, vec![ash, ember]);
    assert_eq!(
        listing.damaged,
        damaged
            .into_iter()
            .map(|(id, reason)| styles::DamagedPalette {
                palette_id: id,
                record_path: relative(id),
                reason
            })
            .collect::<Vec<_>>()
    );
}
