#[cfg(unix)]
use gameartcraft_core::{
    generation::ArtType,
    projects::Projects,
    styles::{
        self, GetStyleProfileInput, SavePaletteInput, SaveStyleProfileInput, StyleProfileError,
    },
};
#[cfg(unix)]
use std::fs;
#[cfg(unix)]
use uuid::Uuid;

#[cfg(unix)]
#[test]
fn named_style_profile_with_locked_palette_and_reference_survives_reopening() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    let knight = folder.join("assets/knight");
    fs::create_dir_all(&knight).unwrap();
    let png = include_bytes!("fixtures/approved-knight/assets/knight/revision.png");
    let record = include_bytes!("fixtures/approved-knight/assets/knight/revision.generation.json");
    fs::write(knight.join("revision.png"), png).unwrap();
    fs::write(knight.join("revision.generation.json"), record).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Forest").unwrap();
    let manifest = fs::read(folder.join("gameartcraft.json")).unwrap();
    let scope = GetStyleProfileInput {
        project_id: project.id,
    };
    assert_eq!(styles::get_style_profile(&projects, scope).unwrap(), None);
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
    let revision_id = "ad5076db-896d-45ba-aa7d-8cf6c54c1f83".parse().unwrap();
    let input = SaveStyleProfileInput {
        reference_names: None,
        editing_id: None,
        project_id: project.id,
        name: "Alevli".into(),
        rules: "Warm outlines\nStrong silhouettes".into(),
        art_type: ArtType::PixelArt,
        palette_id: Some(palette.id),
        palette_lock: true,
        reference_revision_id: Some(revision_id),
    };
    let saved = styles::save_style_profile(&projects, input.clone()).unwrap();
    assert_eq!(saved.name, "Alevli");
    assert_eq!(saved.rules, "Warm outlines\nStrong silhouettes");
    assert_eq!(saved.art_type, ArtType::PixelArt);
    assert_eq!(saved.palette_id, Some(palette.id));
    assert!(saved.palette_lock);
    let reference = saved.reference.as_ref().unwrap();
    assert_eq!(reference.revision_id, revision_id);
    assert_eq!(
        reference.sha256,
        "df3c2d652594b5c0cc3756a99cd20c101a859483fd5881abf5ea04ebcc515d46"
    );
    assert_eq!(
        styles::save_style_profile(&projects, input.clone()),
        Err(StyleProfileError::AlreadyExists)
    );
    let mut edit = SaveStyleProfileInput {
        reference_names: None,
        editing_id: Some(Uuid::new_v4()),
        rules: "Warm outlines; silhouettes at 1×".into(),
        ..input
    };
    assert_eq!(
        styles::save_style_profile(&projects, edit.clone()),
        Err(StyleProfileError::RecordNotFound)
    );
    assert_eq!(
        styles::get_style_profile(&projects, scope).unwrap(),
        Some(saved.clone())
    );
    edit.editing_id = Some(saved.id);
    edit.reference_names = Some([(Uuid::new_v4(), "Unknown".into())].into());
    assert_eq!(
        styles::save_style_profile(&projects, edit.clone()),
        Err(StyleProfileError::InvalidReferenceName)
    );
    edit.reference_names = Some([(revision_id, "  Woodland knight  ".into())].into());
    let updated = styles::save_style_profile(&projects, edit).unwrap();
    assert_eq!(updated.id, saved.id);
    assert_eq!(updated.rules, "Warm outlines; silhouettes at 1×");
    assert_eq!(updated.reference, saved.reference);
    assert_eq!(
        updated
            .reference_names
            .get(&revision_id)
            .map(String::as_str),
        Some("Woodland knight")
    );
    assert_eq!(
        fs::read(folder.join("gameartcraft.json")).unwrap(),
        manifest
    );
    assert_eq!(fs::read(knight.join("revision.png")).unwrap(), png);
    assert_eq!(
        fs::read(knight.join("revision.generation.json")).unwrap(),
        record
    );
    projects.close();
    assert_eq!(
        styles::get_style_profile(&projects, scope),
        Err(StyleProfileError::ProjectRequired)
    );
    let moved = root.path().join("moved");
    fs::rename(folder, &moved).unwrap();
    projects.open(&moved).unwrap();
    assert_eq!(
        styles::get_style_profile(&projects, scope).unwrap(),
        Some(updated)
    );
    assert_eq!(
        styles::get_style_profile(
            &projects,
            GetStyleProfileInput {
                project_id: Uuid::new_v4()
            }
        ),
        Err(StyleProfileError::ProjectRequired)
    );
}

#[cfg(unix)]
#[test]
fn optional_palette_and_reference_are_valid_but_invalid_selections_leave_no_profile() {
    let folder = tempfile::tempdir().unwrap();
    let mut projects = Projects::default();
    let project = projects.create(folder.path(), "Forest").unwrap();
    let scope = GetStyleProfileInput {
        project_id: project.id,
    };
    let mut input = SaveStyleProfileInput {
        reference_names: None,
        editing_id: None,
        project_id: project.id,
        name: "Alevli".into(),
        rules: "".into(),
        art_type: ArtType::Hd,
        palette_id: None,
        palette_lock: true,
        reference_revision_id: None,
    };
    assert_eq!(
        styles::save_style_profile(&projects, input.clone()),
        Err(StyleProfileError::InvalidPalette)
    );
    input.palette_lock = false;
    input.palette_id = Some(Uuid::new_v4());
    assert_eq!(
        styles::save_style_profile(&projects, input.clone()),
        Err(StyleProfileError::InvalidPalette)
    );
    input.palette_id = None;
    input.reference_revision_id = Some(Uuid::new_v4());
    assert_eq!(
        styles::save_style_profile(&projects, input.clone()),
        Err(StyleProfileError::InvalidReference)
    );
    input.reference_revision_id = None;
    input.name = "  ".into();
    assert_eq!(
        styles::save_style_profile(&projects, input.clone()),
        Err(StyleProfileError::InvalidName)
    );
    input.name = "Alevli".into();
    input.rules = "🎨".repeat(1001);
    assert_eq!(
        styles::save_style_profile(&projects, input.clone()),
        Err(StyleProfileError::RulesTooLong)
    );
    input.rules.clear();
    // Escaping counts against the shared record budget, not just raw text bytes.
    input.name = "\u{0001}".repeat(600_000);
    assert_eq!(
        styles::save_style_profile(&projects, input.clone()),
        Err(StyleProfileError::InputTooLarge)
    );
    assert!(!folder.path().join("style-profile.json").exists());
    input.name = "Alevli".into();
    assert_eq!(styles::get_style_profile(&projects, scope).unwrap(), None);
    let reserved = folder.path().join("style-profile.json");
    fs::write(&reserved, "user file").unwrap();
    assert_eq!(
        styles::get_style_profile(&projects, scope),
        Err(StyleProfileError::ReadFailed)
    );
    assert_eq!(
        styles::save_style_profile(&projects, input.clone()),
        Err(StyleProfileError::ReadFailed)
    );
    assert_eq!(fs::read(&reserved).unwrap(), b"user file");
    fs::remove_file(reserved).unwrap();
    let saved = styles::save_style_profile(&projects, input).unwrap();
    assert_eq!(saved.palette_id, None);
    assert!(!saved.palette_lock);
    assert_eq!(saved.reference, None);
    assert_eq!(
        styles::get_style_profile(&projects, scope).unwrap(),
        Some(saved)
    );
}

#[cfg(unix)]
#[test]
fn rules_limit_allows_an_unchanged_legacy_profile_and_accepts_exactly_2000_units() {
    let folder = tempfile::tempdir().unwrap();
    let mut projects = Projects::default();
    let project = projects.create(folder.path(), "Forest").unwrap();
    let id = Uuid::new_v4();
    let long_rules = "🎨".repeat(1001);
    fs::write(
        folder.path().join("style-profile.json"),
        serde_json::to_vec(&serde_json::json!({
            "schemaVersion": 1,
            "styleProfile": {
                "id": id,
                "name": "Alevli",
                "rules": long_rules,
                "artType": "pixelArt",
                "paletteId": null,
                "paletteLock": false,
                "reference": null,
            }
        }))
        .unwrap(),
    )
    .unwrap();
    let mut edit = SaveStyleProfileInput {
        reference_names: None,
        editing_id: Some(id),
        project_id: project.id,
        name: "Alevli revised".into(),
        rules: long_rules,
        art_type: ArtType::PixelArt,
        palette_id: None,
        palette_lock: false,
        reference_revision_id: None,
    };
    let saved = styles::save_style_profile(&projects, edit.clone()).unwrap();
    assert_eq!(saved.id, id);
    assert_eq!(saved.rules, edit.rules);
    edit.rules.push('x');
    assert_eq!(
        styles::save_style_profile(&projects, edit.clone()),
        Err(StyleProfileError::RulesTooLong)
    );
    edit.rules = "🎨".repeat(1000);
    let shortened = styles::save_style_profile(&projects, edit).unwrap();
    assert_eq!(shortened.id, id);
    assert_eq!(shortened.rules.encode_utf16().count(), 2000);
}

#[test]
fn shared_style_profile_contract_examples_round_trip() {
    use gameartcraft_core::styles::{
        GetStyleProfileInput, SaveStyleProfileInput, StyleProfile, StyleProfileError,
    };
    use serde_json::{Value, json};
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/style-profile.json"
    ))
    .unwrap();
    let get: GetStyleProfileInput = serde_json::from_value(fixture["getInput"].clone()).unwrap();
    assert_eq!(serde_json::to_value(get).unwrap(), fixture["getInput"]);
    let save: SaveStyleProfileInput = serde_json::from_value(fixture["saveInput"].clone()).unwrap();
    assert_eq!(serde_json::to_value(save).unwrap(), fixture["saveInput"]);
    let profile: StyleProfile = serde_json::from_value(fixture["styleProfile"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(Ok::<_, StyleProfileError>(profile.clone())).unwrap(),
        json!({"Ok": fixture["styleProfile"]})
    );
    assert_eq!(
        serde_json::to_value(Ok::<_, StyleProfileError>(Some(profile))).unwrap(),
        json!({"Ok": fixture["styleProfile"]})
    );
    assert_eq!(
        serde_json::to_value(Ok::<Option<StyleProfile>, StyleProfileError>(None)).unwrap(),
        json!({"Ok": null})
    );
    for code in fixture["errors"].as_array().unwrap() {
        let error: StyleProfileError = serde_json::from_value(code.clone()).unwrap();
        assert_eq!(
            serde_json::to_value(Err::<StyleProfile, _>(error)).unwrap(),
            json!({"Err": code})
        );
    }
}
