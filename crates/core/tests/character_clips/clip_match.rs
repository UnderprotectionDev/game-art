//! Matching the colors of one direction to the approved ones.

use super::*;
use gameartcraft_core::{
    assets::ProjectAssetsInput,
    characters::{ClipMatchPreview, ClipMaterialName},
    editing::ColorFamily,
    styles::ListPalettesInput,
};
use image::{Rgba, RgbaImage};

const TEAL: [u8; 3] = [31, 138, 153];
const DARK_TEAL: [u8; 3] = [20, 95, 108];
const BLUE: [u8; 3] = [36, 71, 200];
const DARK_BLUE: [u8; 3] = [22, 44, 130];
const RED: [u8; 3] = [217, 67, 45];

/// Four poses of a red body under a cloak, whose last rows are its dark shade.
fn cloaked([light, dark]: [[u8; 3]; 2]) -> Vec<u8> {
    let mut image = RgbaImage::new(128, 128);
    for pose in 0..4 {
        for (row, y) in (30..54).enumerate() {
            let color = match row {
                0..8 => RED,
                8..20 => light,
                _ => dark,
            };
            for x in 26..38 + pose * 2 {
                let place = (pose % 2 * 64 + x, pose / 2 * 64 + y);
                image.put_pixel(place.0, place.1, Rgba([color[0], color[1], color[2], 255]));
            }
        }
    }
    encode(&image)
}

fn colors(png: &[u8]) -> Vec<[u8; 3]> {
    let mut found: Vec<_> = decode(png)
        .pixels()
        .filter(|pixel| pixel[3] != 0)
        .map(|pixel| [pixel[0], pixel[1], pixel[2]])
        .collect();
    found.sort_unstable();
    found.dedup();
    found
}

impl Set {
    fn draw_cloaked(&self, facing: Facing, cloak: [[u8; 3]; 2]) -> Drawn {
        let mut input = self.walk(facing);
        let project_id = self.studio.project_id;
        let list = styles::list_palettes(&self.studio.projects, ListPalettesInput { project_id });
        input.palette_id = Some(list.unwrap().palettes[0].id);
        self.draw_sheet(input, cloaked(cloak))
    }

    /// Every clip is limited to the colors of its palette, so both cloaks are in it.
    fn cloaked() -> Self {
        let mut set = Self::new(&[]);
        let (knight, palette) = recolored(&set, &[TEAL, DARK_TEAL, BLUE, DARK_BLUE, RED]);
        for facing in [Facing::N, Facing::E, Facing::Nw] {
            set.approve_view(facing, knight, Some(palette));
        }
        set
    }

    /// North and east are approved in blue, north-west waits in teal.
    fn with_teal_north_west() -> (Self, Drawn) {
        let set = Self::cloaked();
        for facing in [Facing::N, Facing::E] {
            set.approve(set.draw_cloaked(facing, [BLUE, DARK_BLUE]));
        }
        let teal = set.draw_cloaked(Facing::Nw, [TEAL, DARK_TEAL]);
        (set, teal)
    }

    fn match_input(&self) -> ClipMatchInput {
        ClipMatchInput {
            project_id: self.studio.project_id,
            character_asset_id: KNIGHT_ASSET,
            action: "Walk".into(),
            facing: Facing::Nw,
            seed: "41".into(),
            families: None,
        }
    }

    fn preview(&self, input: &ClipMatchInput) -> Result<ClipMatchPreview, ClipDirectionError> {
        prepare_characters(&self.studio.projects, self.studio.project_id)
            .unwrap()
            .preview_clip_match(input, &self.studio.jobs)
    }

    fn save(&self, input: &SaveClipMatchInput) -> Result<SavedClipMatch, ClipDirectionError> {
        prepare_characters(&self.studio.projects, self.studio.project_id)
            .unwrap()
            .save_clip_match(input, &self.studio.jobs)
    }

    fn saving(&self) -> SaveClipMatchInput {
        let input = self.match_input();
        SaveClipMatchInput {
            expected_sha256: self.preview(&input).unwrap().clip_match.sha256,
            input,
            names: Vec::new(),
            operation_id: Uuid::new_v4(),
        }
    }

    fn save_match(&self) -> Drawn {
        drawn(self.save(&self.saving()).unwrap())
    }

    fn pictures(&self, target: ClipTarget) -> Vec<Vec<u8>> {
        let studio = &self.studio;
        studio
            .jobs
            .clip_editor(&studio.projects, studio.project_id)
            .unwrap()
            .open(target)
            .unwrap()
            .pictures
            .into_values()
            .collect()
    }
}

fn drawn(saved: SavedClipMatch) -> Drawn {
    Drawn {
        job_id: saved.job_id,
        result_id: saved.result_id,
    }
}

#[test]
fn a_saved_match_is_the_previewed_clip_and_waits_for_review() {
    let (set, teal) = Set::with_teal_north_west();
    let requests = set.requests();
    let jobs = set.studio.jobs.list(&set.studio.projects).unwrap().len();
    let before = files(&set.studio.folder());

    let input = set.match_input();
    let ClipMatchPreview { clip_match, pngs } = set.preview(&input).unwrap();
    assert_eq!(files(&set.studio.folder()), before, "a preview writes");
    assert_eq!(clip_match.source, teal.target());
    let [cloak] = clip_match.groups.as_slice() else {
        panic!("{clip_match:?}")
    };
    assert_eq!(
        (cloak.family, cloak.to),
        (ColorFamily::Teal, ColorFamily::Blue)
    );
    let mappings: Vec<_> = cloak
        .mappings
        .iter()
        .map(|m| (m.source, m.target))
        .collect();
    assert_eq!(mappings, [(TEAL, BLUE), (DARK_TEAL, DARK_BLUE)]);
    assert_eq!(cloak.pictures, clip_match.pictures);
    assert_eq!(clip_match.matching, [ColorFamily::Red]);
    assert_eq!(
        clip_match
            .references
            .iter()
            .map(|r| r.facing)
            .collect::<Vec<_>>(),
        [Facing::N, Facing::E]
    );
    assert!(clip_match.checks.shape && clip_match.checks.transparency);
    let (now, after) = pngs.split_at(clip_match.pictures.len());
    for (now, after) in now.iter().zip(after) {
        assert_eq!(colors(now), [DARK_TEAL, TEAL, RED]);
        assert_eq!(colors(after), [DARK_BLUE, BLUE, RED]);
        for (now, after) in decode(now).pixels().zip(decode(after).pixels()) {
            assert_eq!(now[3], after[3]);
            assert!(now == after || now.0[..3] != RED);
        }
    }

    let mut save = set.saving();
    save.names = vec![ClipMaterialName {
        family: ColorFamily::Teal,
        name: " Cloak ".into(),
    }];
    let saved = drawn(set.save(&save).unwrap());
    assert_eq!(saved.job_id, teal.job_id);
    assert_ne!(saved.result_id, teal.result_id);
    let shown: BTreeMap<_, _> = after
        .iter()
        .map(|png| (tileset_support::sha(png), png.clone()))
        .collect();
    assert_eq!(
        set.pictures(saved.target()),
        shown.into_values().collect::<Vec<_>>()
    );
    let pending = set.at(Facing::Nw).pending.unwrap();
    assert!(
        matches!(pending, PendingClip::InReview { result_id, .. } if result_id == saved.result_id),
        "{pending:?}"
    );

    // Everything that was there is still there, byte for byte.
    let now = files(&set.studio.folder());
    for (path, bytes) in &before {
        assert_eq!(now.get(path), Some(bytes), "{path:?}");
    }
    assert_eq!(set.requests(), requests);
    assert_eq!(
        set.studio.jobs.list(&set.studio.projects).unwrap().len(),
        jobs
    );
    let (_, record) = now
        .iter()
        .find(|(path, _)| path.ends_with("match.json"))
        .unwrap();
    let record: Value = serde_json::from_slice(record).unwrap();
    assert_eq!(
        record["recipe"]["sourceResultId"],
        teal.result_id.to_string()
    );
    assert_eq!(record["recipe"]["localSeed"], "41");
    assert_eq!(record["recipe"]["materials"][0]["name"], "Cloak");
}

#[test]
fn another_direction_takes_the_colors_of_the_approved_match() {
    let (set, _) = Set::with_teal_north_west();
    set.approve(set.save_match());
    // East is drawn again, mostly in the dark shade of the cloak.
    set.draw_cloaked(Facing::E, [DARK_TEAL, TEAL]);
    let mut input = set.match_input();
    input.facing = Facing::E;
    let found = set.preview(&input).unwrap().clip_match;
    let mappings: BTreeMap<_, _> = found
        .groups
        .iter()
        .flat_map(|group| &group.mappings)
        .map(|mapping| (mapping.source, mapping.target))
        .collect();
    assert_eq!(
        mappings,
        BTreeMap::from([(TEAL, BLUE), (DARK_TEAL, DARK_BLUE)])
    );
}

#[test]
fn a_match_keeps_the_edits_and_recolors_hidden_frames() {
    let (set, teal) = Set::with_teal_north_west();
    set.edit(teal.target(), ClipAction::Move { frame: 1, to: 2 });
    set.edit(
        teal.target(),
        ClipAction::SetDuration {
            frame: 2,
            duration_ms: 240,
        },
    );
    let edited = set.edit(
        teal.target(),
        ClipAction::SetHidden {
            frame: 3,
            hidden: true,
        },
    );
    let saved = set.save_match();
    let document = set.open(saved.target());
    let shape = |document: &ClipDocument| {
        document
            .edit
            .frames
            .iter()
            .map(|f| (f.id, f.duration_ms, f.hidden, f.pivot, f.root_offset))
            .collect::<Vec<_>>()
    };
    assert_eq!(shape(&document), shape(&edited));
    let poses = set.pictures(saved.target());
    assert_eq!(poses.len(), 4);
    assert!(
        poses
            .iter()
            .all(|png| colors(png) == [DARK_BLUE, BLUE, RED])
    );
    // The clip it came from is as it was.
    assert_eq!(set.open(teal.target()).edit, edited.edit);
}

#[test]
fn an_approved_match_is_the_next_revision_of_the_same_asset() {
    let (mut set, teal) = Set::with_teal_north_west();
    let first = asset_id(&set.approve(teal));
    let source = set.preview(&set.match_input()).unwrap().clip_match.source;
    assert_eq!(source, ClipTarget::Asset { asset_id: first });
    let before = files(&set.studio.folder().join("clips"));

    let saved = set.save_match();
    assert_eq!(files(&set.studio.folder().join("clips")), before);
    set.studio.reopen();
    set.studio.lose_journal();
    assert!(
        matches!(set.at(Facing::Nw).pending, Some(PendingClip::InReview { result_id, .. }) if result_id == saved.result_id)
    );
    assert_eq!(asset_id(&set.approve(saved)), first);
    let row = set.at(Facing::Nw);
    assert_eq!(row.pending, None);
    assert_eq!(row.approved.unwrap().asset_id, first);
    let now = files(&set.studio.folder().join("clips"));
    for (path, bytes) in &before {
        assert_eq!(now.get(path), Some(bytes), "{path:?}");
    }
    assert_eq!(colors(&set.sheet_of(first, None).1), [DARK_BLUE, BLUE, RED]);
    assert!(
        set.preview(&set.match_input())
            .unwrap()
            .clip_match
            .groups
            .is_empty()
    );
}

#[test]
fn an_approved_match_gives_its_step_to_another_direction() {
    let (set, teal) = Set::with_teal_north_west();
    set.approve(teal);
    // The second match is made from the first.
    set.approve(set.save_match());
    let first = set.at(Facing::Nw).approved.unwrap();
    let mut input = set.walk(Facing::N);
    let project_id = set.studio.project_id;
    let list = styles::list_palettes(&set.studio.projects, ListPalettesInput { project_id });
    input.palette_id = Some(list.unwrap().palettes[0].id);
    set.draw_sheet(with_step(input, &first, 3), cloaked([BLUE, DARK_BLUE]));

    let sent = set.seen.lock().unwrap().clone();
    assert_eq!(sent.len(), 2);
    assert_eq!(colors(&sent[1]), [DARK_BLUE, BLUE, RED]);
}

#[test]
fn a_rejected_match_gives_the_direction_back_to_its_source() {
    let (set, teal) = Set::with_teal_north_west();
    let saved = set.save_match();
    set.reject(saved, wrong_camera()).unwrap();
    let pending = set.at(Facing::Nw).pending.unwrap();
    assert!(
        matches!(pending, PendingClip::InReview { result_id, .. } if result_id == teal.result_id),
        "{pending:?}"
    );
    assert_ne!(set.save_match(), saved);
}

#[test]
fn a_repeated_save_returns_the_clip_it_made() {
    let (mut set, _) = Set::with_teal_north_west();
    let save = set.saving();
    let first = set.save(&save).unwrap();
    set.studio.reopen();
    assert_eq!(set.save(&save).unwrap(), first);
    let mut other = save.clone();
    other.input.facing = Facing::N;
    assert_eq!(set.save(&other), Err(ClipDirectionError::ActionConflict));
    assert_eq!(
        files(&set.studio.folder())
            .keys()
            .filter(|path| path.ends_with("match.json"))
            .count(),
        1
    );
}

#[test]
fn a_save_needs_the_clip_the_user_saw() {
    let (set, teal) = Set::with_teal_north_west();
    let save = set.saving();
    set.edit(
        teal.target(),
        ClipAction::SetDuration {
            frame: 1,
            duration_ms: 300,
        },
    );
    assert_eq!(set.save(&save), Err(ClipDirectionError::ClipChanged));
    let nothing = SaveClipMatchInput {
        input: ClipMatchInput {
            families: Some(Vec::new()),
            ..save.input
        },
        ..save
    };
    let seen: ClipMatch = set.preview(&nothing.input).unwrap().clip_match;
    assert!(!seen.groups[0].selected);
    let nothing = SaveClipMatchInput {
        expected_sha256: seen.sha256,
        ..nothing
    };
    assert_eq!(set.save(&nothing), Err(ClipDirectionError::ClipChanged));
}

#[test]
fn a_match_needs_a_clip_and_an_approved_sibling() {
    let set = Set::cloaked();
    let input = set.match_input();
    assert_eq!(
        set.preview(&input).unwrap_err(),
        ClipDirectionError::ClipMissing
    );
    set.draw_cloaked(Facing::Nw, [TEAL, DARK_TEAL]);
    let alone = set.preview(&input).unwrap().clip_match;
    assert!(alone.references.is_empty() && alone.groups.is_empty());
    // A clip nobody approved yet sets no colors.
    set.draw_cloaked(Facing::N, [BLUE, DARK_BLUE]);
    assert!(
        set.preview(&input)
            .unwrap()
            .clip_match
            .references
            .is_empty()
    );
}

#[test]
fn the_jobs_review_opens_a_match_by_its_result() {
    let (set, _) = Set::with_teal_north_west();
    let saved = set.save_match();
    let studio = &set.studio;
    let [project, job, result] =
        [studio.project_id, saved.job_id, saved.result_id].map(|id| id.to_string());
    let clip = studio
        .jobs
        .prepare_preview(&studio.projects, &project, &job, &result)
        .unwrap()
        .clip()
        .unwrap();
    let mut poses: Vec<_> = clip
        .poses
        .into_iter()
        .flatten()
        .map(|pose| pose.png)
        .collect();
    poses.sort_by_key(|png| tileset_support::sha(png));
    assert_eq!(poses, set.pictures(saved.target()));
    assert_eq!(colors(&clip.sheet), [DARK_BLUE, BLUE, RED]);
}

const VIOLET: [u8; 3] = [110, 70, 180];
const PAPER_BLUE: [u8; 3] = [39, 71, 200];
const PLUME: [u8; 3] = [214, 68, 47];

fn paper_knight(name: &str) -> RgbaImage {
    let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/direction-views");
    decode(&fs::read(folder.join(format!("{name}.png"))).unwrap())
}

fn painted(picture: &RgbaImage, changes: &[([u8; 3], [u8; 3])]) -> RgbaImage {
    let mut picture = picture.clone();
    for pixel in picture.pixels_mut().filter(|pixel| pixel[3] != 0) {
        if let Some((_, to)) = changes.iter().find(|(from, _)| pixel.0[..3] == *from) {
            pixel.0[..3].copy_from_slice(to);
        }
    }
    picture
}

/// a teal and a violet stone on the coat, which puts both in the character's colors.
fn with_stones(picture: &RgbaImage) -> RgbaImage {
    with_stone(&with_stone(picture, TEAL, 4), VIOLET, 9)
}

fn with_stone(picture: &RgbaImage, [r, g, b]: [u8; 3], place: usize) -> RgbaImage {
    let mut picture = picture.clone();
    let (x, y, _) = picture
        .enumerate_pixels()
        .filter(|(.., pixel)| pixel.0[..3] == PAPER_BLUE)
        .nth(place)
        .unwrap();
    picture.put_pixel(x, y, Rgba([r, g, b, 255]));
    picture
}

/// Four poses: the legs change sides and the body bobs by one pixel.
fn walking(picture: &RgbaImage) -> Vec<u8> {
    let mut sheet = RgbaImage::new(128, 128);
    let hip = 52;
    let legs = imageops::crop_imm(picture, 0, hip, 64, 64 - hip).to_image();
    let left = legs
        .enumerate_pixels()
        .filter(|(.., p)| p[3] != 0)
        .map(|(x, ..)| x);
    let middle = left.clone().min().unwrap() + left.max().unwrap();
    let swapped = RgbaImage::from_fn(64, 64 - hip, |x, y| {
        middle
            .checked_sub(x)
            .filter(|x| *x < 64)
            .map_or(Rgba([0; 4]), |x| *legs.get_pixel(x, y))
    });
    let body = imageops::crop_imm(picture, 0, 0, 64, hip).to_image();
    for pose in 0..4_u32 {
        let (x, y) = (i64::from(pose % 2 * 64), i64::from(pose / 2 * 64));
        let legs = if pose < 2 { &legs } else { &swapped };
        imageops::overlay(&mut sheet, legs, x, y + i64::from(hip));
        imageops::overlay(&mut sheet, &body, x, y + i64::from(pose % 2));
    }
    encode(&sheet)
}

/// Writes the Project of the desktop journey: seven approved walks in blue and
/// a north-west walk in teal, a run with two wrong colors and a lonely idle.
#[test]
#[ignore = "Writes GAC_MATCH_PROJECT for the color match journey"]
fn write_the_teal_walk_project() {
    let target = PathBuf::from(std::env::var_os("GAC_MATCH_PROJECT").unwrap());
    let mut set = Set::new(&[]);
    let project_id = set.studio.project_id;
    let file = set.studio.root.path().join("knight.png");
    fs::write(&file, encode(&with_stones(&paper_knight("character")))).unwrap();
    let projects = &set.studio.projects;
    let picture = assets::import_png(projects, ProjectAssetsInput { project_id }, &file).unwrap();
    let approval = assets::approve(
        projects,
        ApprovalInput {
            project_id,
            result_id: picture.result_id,
            expected_sha256: picture.sha256,
            prepared: None,
            correction_parent: None,
            name: Some("Knight".into()),
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap();
    set.character = approval.asset_id;
    let names = ["n", "ne", "e", "se", "s", "sw", "w", "nw"];
    for (facing, name) in RING.into_iter().zip(names) {
        let picture = with_stones(&paper_knight(name));
        set.approve_picture(facing, approval.revision_id, None, &picture);
    }
    let draw = |facing, action, preset, picture: &RgbaImage| {
        let mut input = set.action(facing, action, preset, ClipPlays::Loop);
        let (width, height) = picture.dimensions();
        input.settings.as_mut().unwrap().target_size = Some(TargetSize { width, height });
        if let Some(Motion::Clip(options)) = &mut input.motion {
            options.frames = 6;
        }
        set.draw_sheet(input, walking(picture))
    };
    for (facing, name) in RING.into_iter().zip(names) {
        let picture = paper_knight(name);
        let teal = painted(&picture, &[(PAPER_BLUE, TEAL)]);
        if facing == Facing::Nw {
            draw(facing, "Walk", ClipPreset::Walk, &teal);
            let wrong = painted(&teal, &[(PLUME, VIOLET)]);
            draw(facing, "Run", ClipPreset::Custom, &wrong);
            draw(facing, "Idle", ClipPreset::Custom, &picture);
            continue;
        }
        set.approve(draw(facing, "Walk", ClipPreset::Walk, &picture));
        if matches!(facing, Facing::N | Facing::E) {
            let run = draw(
                facing,
                "Run",
                ClipPreset::Custom,
                &with_stone(&picture, TEAL, 4),
            );
            set.approve(run);
        }
    }
    set.studio.reopen();
    let from = set.studio.folder();
    fs::remove_dir_all(from.join("assets/knight")).unwrap();
    for (path, bytes) in files(&from) {
        let path = target.join(path.strip_prefix(&from).unwrap());
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, bytes).unwrap();
    }
}
