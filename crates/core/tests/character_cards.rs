#[cfg(any(unix, windows))]
mod terrain_support;
#[cfg(any(unix, windows))]
mod tileset_support;

use gameartcraft_core::{
    assets::{self, Approval, ApprovalInput, ProjectAssetsInput},
    characters::{
        self, CharacterCard, CharacterCards, CharacterError, CharacterLink, CharacterLinkKind,
        LinkCharacterAssetInput, UnlinkCharacterAssetInput,
    },
    projects::Projects,
};
use serde::{Serialize, de::DeserializeOwned};
use serde_json::{Value, json};
use std::{fs, path::PathBuf, sync::Barrier, thread};
use uuid::Uuid;

struct Project {
    _root: tempfile::TempDir,
    folder: PathBuf,
    png: PathBuf,
    projects: Projects,
    input: ProjectAssetsInput,
}

impl Project {
    fn new() -> Self {
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join("art");
        let png = root.path().join("source.png");
        fs::create_dir(&folder).unwrap();
        fs::write(
            &png,
            include_bytes!("fixtures/populated-project/assets/knight/source.png"),
        )
        .unwrap();
        let mut projects = Projects::default();
        let project_id = projects.create(&folder, "Character Cards").unwrap().id;
        Self {
            _root: root,
            folder,
            png,
            projects,
            input: ProjectAssetsInput { project_id },
        }
    }

    fn approve(&self) -> Approval {
        let candidate = assets::import_png(&self.projects, self.input, &self.png).unwrap();
        assets::approve(
            &self.projects,
            ApprovalInput {
                project_id: self.input.project_id,
                result_id: candidate.result_id,
                expected_sha256: candidate.sha256,
                correction_parent: None,
                name: Some("Knight".into()),
                tags: vec![],
                operation_id: None,
                prepared: None,
            },
        )
        .unwrap()
    }

    fn link(&self, asset_id: Uuid, link: CharacterLink) -> Result<CharacterCard, CharacterError> {
        characters::link(
            &self.projects,
            LinkCharacterAssetInput {
                project_id: self.input.project_id,
                asset_id,
                link,
            },
        )
    }

    fn unlink(
        &self,
        asset_id: Uuid,
        linked_asset_id: Uuid,
    ) -> Result<CharacterCard, CharacterError> {
        characters::unlink(
            &self.projects,
            UnlinkCharacterAssetInput {
                project_id: self.input.project_id,
                asset_id,
                linked_asset_id,
            },
        )
    }

    fn list(&self) -> CharacterCards {
        characters::list(&self.projects, self.input).unwrap()
    }

    fn card_path(&self, asset_id: Uuid) -> PathBuf {
        self.folder
            .join("characters")
            .join(format!("{asset_id}.json"))
    }
}

fn pose(asset_id: Uuid) -> CharacterLink {
    CharacterLink {
        asset_id,
        kind: CharacterLinkKind::Pose,
        note: None,
    }
}

#[test]
fn links_survive_reopen_without_changing_asset_identity() {
    let mut project = Project::new();
    let character = project.approve();
    let linked = project.approve();
    let other = project.approve();
    let original = [&character, &linked, &other]
        .into_iter()
        .flat_map(|approved| {
            [
                &approved.revision.record_path,
                &approved.revision.image_path,
            ]
            .map(|path| {
                let path = project.folder.join(path);
                let bytes = fs::read(&path).unwrap();
                (path, bytes)
            })
        })
        .collect::<Vec<_>>();
    assert!(project.list().cards.is_empty());
    assert!(!project.card_path(character.asset_id).exists());
    project
        .link(character.asset_id, pose(linked.asset_id))
        .unwrap();
    project
        .link(character.asset_id, pose(other.asset_id))
        .unwrap();
    let portrait = CharacterLink {
        asset_id: linked.asset_id,
        kind: CharacterLinkKind::Portrait,
        note: Some(" Portrait ".into()),
    };
    let upserted = project.link(character.asset_id, portrait.clone()).unwrap();
    assert_eq!(upserted.links[0].note.as_deref(), Some("Portrait"));
    assert_eq!(upserted.links[0].kind, CharacterLinkKind::Portrait);
    assert_eq!(upserted.links[1], pose(other.asset_id));
    assert_eq!(
        upserted.animation_source_asset_ids,
        [character.asset_id, other.asset_id]
    );
    assert_eq!(
        project.link(character.asset_id, portrait).unwrap(),
        upserted
    );
    let stage = project
        .folder
        .join("characters")
        .join(format!(".{}.tmp", Uuid::new_v4()));
    fs::write(
        &stage,
        fs::read(project.card_path(character.asset_id)).unwrap(),
    )
    .unwrap();
    project.projects.close();
    assert_eq!(
        project.projects.open(&project.folder).unwrap().id,
        project.input.project_id
    );
    assert!(!stage.exists());
    assert_eq!(
        project.list().cards.as_slice(),
        std::slice::from_ref(&upserted)
    );
    for (path, bytes) in original {
        assert_eq!(fs::read(path).unwrap(), bytes);
    }
    fs::remove_file(project.folder.join(linked.revision.record_path)).unwrap();
    assert_eq!(project.list().cards, [upserted]);
}

#[test]
fn racing_links_both_survive_and_unlink_is_idempotent() {
    let project = Project::new();
    let character = project.approve().asset_id;
    let one = project.approve().asset_id;
    let two = project.approve().asset_id;
    let start = Barrier::new(2);
    thread::scope(|scope| {
        for linked in [one, two] {
            let project = &project;
            let start = &start;
            scope.spawn(move || {
                start.wait();
                project.link(character, pose(linked)).unwrap();
            });
        }
    });
    let cards = project.list().cards;
    assert_eq!(cards[0].links.len(), 2);
    assert!(cards[0].links.contains(&pose(one)));
    assert!(cards[0].links.contains(&pose(two)));
    let remaining = project.unlink(character, one).unwrap();
    assert_eq!(remaining.links, [pose(two)]);
    assert_eq!(project.unlink(character, one).unwrap(), remaining);
    assert!(project.unlink(character, two).unwrap().links.is_empty());
    assert!(project.list().cards.is_empty());
}

#[test]
fn unlinks_an_asset_whose_record_was_damaged_before_opening() {
    let mut project = Project::new();
    let character = project.approve().asset_id;
    let damaged = project.approve();
    let kept = project.approve().asset_id;
    for linked in [damaged.asset_id, kept] {
        project.link(character, pose(linked)).unwrap();
    }
    project.projects.close();
    let record = project.folder.join(&damaged.revision.record_path);
    // It still names its Asset, so the other approvals stay trusted.
    let mut broken: Value = serde_json::from_slice(&fs::read(&record).unwrap()).unwrap();
    broken["width"] = json!("broken");
    let broken = serde_json::to_vec(&broken).unwrap();
    fs::write(&record, &broken).unwrap();
    let opened = project.projects.open(&project.folder).unwrap();
    assert_eq!(opened.damaged_records.len(), 1);
    assert_eq!(
        project.link(character, pose(damaged.asset_id)),
        Err(CharacterError::AssetRequired)
    );

    let card = project.unlink(character, damaged.asset_id).unwrap();

    assert_eq!(card.links, [pose(kept)]);
    assert_eq!(project.list().cards, [card]);
    assert_eq!(fs::read(record).unwrap(), broken);
}

#[test]
fn damaged_and_newer_cards_keep_their_bytes_and_do_not_hide_other_cards() {
    let project = Project::new();
    let character = project.approve().asset_id;
    let other = project.approve().asset_id;
    let newer = project.approve().asset_id;
    let readable = project.link(other, pose(character)).unwrap();
    let fourth = project.approve().asset_id;
    let mut cards = vec![project.link(fourth, pose(other)).unwrap(), readable];
    cards.sort_by_key(|card| card.asset_id);
    let invalid = [
        (character, b"broken".to_vec()),
        (
            newer,
            serde_json::to_vec(&json!({"schemaVersion": 2, "assetId": newer, "links": []}))
                .unwrap(),
        ),
    ];
    for (asset_id, bytes) in &invalid {
        fs::write(project.card_path(*asset_id), bytes).unwrap();
        assert_eq!(
            project.link(*asset_id, pose(other)),
            Err(CharacterError::CardUnreadable)
        );
        assert_eq!(
            project.unlink(*asset_id, other),
            Err(CharacterError::CardUnreadable)
        );
        assert_eq!(fs::read(project.card_path(*asset_id)).unwrap(), *bytes);
    }
    let mut damaged = [character, newer];
    damaged.sort();
    assert_eq!(
        project.list(),
        CharacterCards {
            cards,
            damaged: damaged.to_vec()
        }
    );
}

#[test]
fn validates_approved_assets_and_link_notes() {
    let project = Project::new();
    let character = project.approve().asset_id;
    let linked = project.approve().asset_id;
    let missing = Uuid::new_v4();
    assert_eq!(
        project.link(character, pose(missing)),
        Err(CharacterError::AssetRequired)
    );
    assert_eq!(
        project.link(missing, pose(linked)),
        Err(CharacterError::AssetRequired)
    );
    assert_eq!(
        project.link(character, pose(character)),
        Err(CharacterError::LinkInvalid)
    );
    for invalid in [" ".into(), "hi\0there".into(), "😀".repeat(25)] {
        assert_eq!(
            project.link(
                character,
                CharacterLink {
                    note: Some(invalid),
                    ..pose(linked)
                }
            ),
            Err(CharacterError::LinkInvalid)
        );
    }
    assert!(project.unlink(character, missing).unwrap().links.is_empty());
    assert!(!project.card_path(character).exists());
}

#[cfg(any(unix, windows))]
#[test]
fn rejects_tilesets_on_both_sides_of_a_link() {
    use gameartcraft_core::{generation::ArtType, library::Library};

    let studio = tileset_support::Studio::new();
    let gallery = Library::new(&studio.root.path().join("device"))
        .list(
            &studio.projects,
            ProjectAssetsInput {
                project_id: studio.project_id,
            },
        )
        .unwrap();
    let character = gallery.approved[0]
        .approved_revision
        .as_ref()
        .unwrap()
        .asset_id;
    let textures =
        ["grass", "dirt"].map(|name| studio.approved_texture(name, 16, ArtType::PixelArt));
    let terrain = studio
        .build(
            "Grass",
            terrain_support::sources(&textures[0], &textures[1]),
        )
        .unwrap();
    let tileset = studio.approve_as(terrain.result_id, "Grass").asset_id;
    for (asset_id, linked_id) in [(character, tileset), (tileset, character)] {
        assert_eq!(
            characters::link(
                &studio.projects,
                LinkCharacterAssetInput {
                    project_id: studio.project_id,
                    asset_id,
                    link: pose(linked_id),
                }
            ),
            Err(CharacterError::LinkInvalid)
        );
    }
}

#[test]
fn a_full_card_can_update_existing_links() {
    let project = Project::new();
    let character = project.approve().asset_id;
    let existing = project.approve().asset_id;
    let extra = project.approve().asset_id;
    let path = project.card_path(character);
    fs::create_dir(path.parent().unwrap()).unwrap();
    let links: Vec<_> = std::iter::once(existing)
        .chain((0..63).map(|_| Uuid::new_v4()))
        .map(pose)
        .collect();
    let bytes = serde_json::to_vec(&json!({
        "schemaVersion": 1, "assetId": character, "links": links,
    }))
    .unwrap();
    fs::write(&path, &bytes).unwrap();
    assert_eq!(
        project.link(character, pose(extra)),
        Err(CharacterError::CardFull)
    );
    assert_eq!(fs::read(path).unwrap(), bytes);
    let updated = CharacterLink {
        kind: CharacterLinkKind::View,
        ..pose(existing)
    };
    let card = project.link(character, updated.clone()).unwrap();
    assert_eq!(card.links[0], updated);
    assert_eq!(card.links[1..], links[1..]);
}

#[test]
fn refuses_a_blocked_card_directory_and_card_path() {
    let project = Project::new();
    let character = project.approve().asset_id;
    let linked = project.approve().asset_id;
    let path = project.card_path(character);
    let directory = path.parent().unwrap();
    fs::write(directory, b"keep").unwrap();
    assert_eq!(
        project.link(character, pose(linked)),
        Err(CharacterError::WriteFailed)
    );
    assert_eq!(fs::read(directory).unwrap(), b"keep");
    fs::remove_file(directory).unwrap();
    fs::create_dir(directory).unwrap();
    fs::create_dir(&path).unwrap();
    assert_eq!(
        project.link(character, pose(linked)),
        Err(CharacterError::CardUnreadable)
    );
    assert!(path.is_dir());
    assert_eq!(project.list().damaged, [character]);
}

#[cfg(unix)]
#[test]
fn refuses_to_follow_a_card_symlink() {
    let project = Project::new();
    let character = project.approve().asset_id;
    let linked = project.approve().asset_id;
    let path = project.card_path(character);
    fs::create_dir(path.parent().unwrap()).unwrap();
    let target = project.folder.with_file_name("outside.json");
    let bytes = serde_json::to_vec(&json!({
        "schemaVersion": 1, "assetId": character, "links": [],
    }))
    .unwrap();
    fs::write(&target, &bytes).unwrap();
    std::os::unix::fs::symlink(&target, &path).unwrap();
    assert_eq!(
        project.link(character, pose(linked)),
        Err(CharacterError::CardUnreadable)
    );
    assert!(fs::symlink_metadata(path).unwrap().is_symlink());
    assert_eq!(fs::read(target).unwrap(), bytes);
    assert_eq!(project.list().damaged, [character]);
}

#[test]
fn character_contract_round_trips_shared_fixtures() {
    fn round_trip<T: DeserializeOwned + Serialize>(value: &Value) {
        let decoded: T = serde_json::from_value(value.clone()).unwrap();
        assert_eq!(serde_json::to_value(decoded).unwrap(), *value);
    }

    let fixture: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/characters.json"
    ))
    .unwrap();
    round_trip::<ProjectAssetsInput>(&fixture["listInput"]);
    round_trip::<LinkCharacterAssetInput>(&fixture["linkInput"]);
    round_trip::<UnlinkCharacterAssetInput>(&fixture["unlinkInput"]);
    round_trip::<Result<CharacterCards, CharacterError>>(&fixture["listResult"]);
    round_trip::<Result<CharacterCard, CharacterError>>(&fixture["linkResult"]);
    round_trip::<Result<CharacterCard, CharacterError>>(&fixture["unlinkResult"]);
    for err in fixture["errors"].as_array().unwrap() {
        let result = json!({ "Err": err });
        round_trip::<Result<CharacterCards, CharacterError>>(&result);
        round_trip::<Result<CharacterCard, CharacterError>>(&result);
    }
}
