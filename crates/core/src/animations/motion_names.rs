/// The label and description of each motion preset the app offers.
const PRESETS: [(&str, &str); 10] = [
    (
        "Idle",
        "Breathe gently in the ready stance. Keep both feet planted and return to the starting pose.",
    ),
    (
        "Walk",
        "Side-view walk cycle that loops. Keep the feet on one baseline.",
    ),
    (
        "Run",
        "Run in place with alternating strides, a slight forward lean and a smooth return to the first pose.",
    ),
    (
        "Jump",
        "Crouch, take off, tuck the legs and land back on the original ground line.",
    ),
    (
        "Fall",
        "Fall a short distance feet-first in a controlled descent, then recover the original stance.",
    ),
    (
        "Attack",
        "Wind up, swing the equipped weapon once, follow through, then recover to guard.",
    ),
    (
        "Block",
        "Raise the guard, absorb an impact and return to the ready position.",
    ),
    (
        "Cast",
        "Gather a small glow in one hand, release it with a gesture and return to the ready pose.",
    ),
    (
        "Hurt",
        "Recoil from a small impact, brace briefly and recover to the original pose.",
    ),
    (
        "Death",
        "Stagger, lose balance and collapse to the ground; keep the final pose still.",
    ),
];

/// A clip from before clips had names is called after its whole description.
/// When that is a preset's, the app shows the preset's name instead.
pub(crate) fn clip_display_name(name: &str) -> &str {
    PRESETS
        .iter()
        .find(|(_, description)| *description == name)
        .map_or(name, |(label, _)| label)
}

/// The clip's own name where its character is named next to it: "walk" of
/// "Goblin walk", "east walk" of "Goblin, east walk".
pub(crate) fn clip_own_name<'a>(name: &'a str, character: Option<&str>) -> &'a str {
    let name = clip_display_name(name);
    character
        .filter(|character| !character.is_empty())
        .and_then(|character| name.strip_prefix(character))
        .and_then(|rest| rest.strip_prefix(", ").or_else(|| rest.strip_prefix(' ')))
        .map(str::trim)
        .filter(|rest| !rest.is_empty())
        .unwrap_or(name)
}

#[cfg(test)]
mod tests {
    use super::{PRESETS, clip_own_name};

    #[test]
    fn a_clip_does_not_repeat_the_name_of_its_character() {
        let own = |name| clip_own_name(name, Some("Goblin"));
        assert_eq!(own("Goblin walk"), "walk");
        assert_eq!(own("Goblin, east walk"), "east walk");
        assert_eq!(own("Goblins march"), "Goblins march");
        assert_eq!(own("Goblin"), "Goblin");
        assert_eq!(clip_own_name("Goblin walk", None), "Goblin walk");
    }

    #[derive(serde::Deserialize)]
    struct Preset {
        label: String,
        prompt: String,
    }

    #[test]
    fn the_presets_match_the_ones_the_app_offers() {
        let offered: Vec<Preset> = serde_json::from_str(include_str!(
            "../../../../packages/contracts/tests/fixtures/motion-names.json"
        ))
        .unwrap();
        let offered: Vec<_> = offered
            .iter()
            .map(|preset| (preset.label.as_str(), preset.prompt.as_str()))
            .collect();
        assert_eq!(offered, PRESETS);
    }
}
