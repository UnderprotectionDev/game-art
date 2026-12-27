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

#[cfg(test)]
mod tests {
    use super::PRESETS;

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
