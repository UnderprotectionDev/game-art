pub(crate) fn ascii_stem(name: &str, separator: char, limit: usize) -> String {
    let mut stem = String::new();
    for character in name.chars().flat_map(fold_latin) {
        if character.is_ascii_alphanumeric() {
            stem.push(character.to_ascii_lowercase());
        } else if !('\u{300}'..='\u{36f}').contains(&character)
            && !stem.is_empty()
            && !stem.ends_with(separator)
        {
            stem.push(separator);
        }
    }
    stem.truncate(limit);
    stem.truncate(stem.trim_end_matches(separator).len());
    stem
}

pub(crate) fn reserved_stem(stem: &str) -> bool {
    matches!(stem, "con" | "prn" | "aux" | "nul")
        || (stem.len() == 4
            && (stem.starts_with("com") || stem.starts_with("lpt"))
            && stem.ends_with(|digit: char| digit.is_ascii_digit()))
}

fn fold_latin(character: char) -> impl Iterator<Item = char> {
    let plain = match character {
        'à'..='å' | 'À'..='Å' => "a",
        'æ' | 'Æ' => "ae",
        'ç' | 'Ç' => "c",
        'è'..='ë' | 'È'..='Ë' => "e",
        'ğ' | 'Ğ' => "g",
        'ì'..='ï' | 'Ì'..='Ï' | 'ı' | 'İ' => "i",
        'ñ' | 'Ñ' => "n",
        'ò'..='ö' | 'Ò'..='Ö' | 'ø' | 'Ø' => "o",
        'ş' | 'Ş' => "s",
        'ß' => "ss",
        'ù'..='ü' | 'Ù'..='Ü' => "u",
        'ý' | 'ÿ' | 'Ý' => "y",
        _ => "",
    };
    plain.chars().chain(plain.is_empty().then_some(character))
}
