/// Repairs "mojibake" tags/names whose original bytes were misread as Latin-1:
/// tries UTF-8 first, then Windows-1251. Only touches all-single-byte strings,
/// so genuine text (any char > U+00FF) is left untouched.
pub(crate) fn repair_mojibake(value: &str) -> String {
    let mut bytes = Vec::with_capacity(value.len());
    for c in value.chars() {
        let code = c as u32;
        if code > 0xFF {
            // A char above the latin-1 range means this is real text already.
            return value.to_owned();
        }
        bytes.push(code as u8);
    }

    // Case 1: original was UTF-8, mangled through Latin-1.
    if let Ok(repaired) = std::str::from_utf8(&bytes) {
        if repaired != value {
            return repaired.to_owned();
        }
    }

    // Case 2: original was Windows-1251, mangled through Latin-1.
    // Only accept this when the result is mostly Cyrillic — otherwise Latin-1
    // symbols like ² (U+00B2) are wrongly remapped (² → І, ° → Ў, ß → я, …).
    let (repaired, _, had_errors) = encoding_rs::WINDOWS_1251.decode(&bytes);
    if !had_errors && repaired.as_ref() != value && looks_like_cyrillic_repair(repaired.as_ref()) {
        return repaired.into_owned();
    }

    value.to_owned()
}

pub(crate) fn repair_opt(value: Option<String>) -> Option<String> {
    value.map(|v| repair_mojibake(&v))
}

fn looks_like_cyrillic_repair(repaired: &str) -> bool {
    let mut cyrillic = 0usize;
    let mut letters = 0usize;
    for c in repaired.chars() {
        if c.is_alphabetic() {
            letters += 1;
            if is_cyrillic(c) {
                cyrillic += 1;
            }
        }
    }
    // Real CP1251 mojibake fixes yield several Cyrillic letters; a lone
    // remapped symbol (Title² → TitleІ) must not count as a repair.
    cyrillic >= 2 && cyrillic * 2 >= letters
}

fn is_cyrillic(c: char) -> bool {
    matches!(c,
        '\u{0400}'..='\u{04FF}' // Cyrillic
        | '\u{0500}'..='\u{052F}' // Cyrillic Supplement
    )
}

#[cfg(test)]
mod tests {
    use super::repair_mojibake;

    #[test]
    fn keeps_latin1_symbols() {
        assert_eq!(repair_mojibake("E=mc²"), "E=mc²");
        assert_eq!(repair_mojibake("20°C"), "20°C");
        assert_eq!(repair_mojibake("±1"), "±1");
        assert_eq!(repair_mojibake("Straße"), "Straße");
        assert_eq!(repair_mojibake("café"), "café");
    }

    #[test]
    fn keeps_real_unicode() {
        assert_eq!(repair_mojibake("H₂O"), "H₂O");
        assert_eq!(repair_mojibake("Привет"), "Привет");
    }

    #[test]
    fn repairs_utf8_mojibake() {
        // UTF-8 bytes of "²" shown as Latin-1.
        let mangled: String = "²".as_bytes().iter().map(|&b| b as char).collect();
        assert_eq!(mangled, "Â²");
        assert_eq!(repair_mojibake(&mangled), "²");

        let privet_utf8 = "Привет".as_bytes().iter().map(|&b| b as char).collect::<String>();
        assert_eq!(repair_mojibake(&privet_utf8), "Привет");
    }

    #[test]
    fn repairs_cp1251_mojibake() {
        // "Привет" in Windows-1251, each byte shown as U+00xx.
        let bytes: &[u8] = &[0xCF, 0xF0, 0xE8, 0xE2, 0xE5, 0xF2];
        let mangled: String = bytes.iter().map(|&b| b as char).collect();
        assert_eq!(repair_mojibake(&mangled), "Привет");
    }
}
