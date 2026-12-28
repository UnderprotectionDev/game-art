const PNG_SIGNATURE: &[u8; 8] = b"\x89PNG\r\n\x1a\n";

const DISPLAY_CHUNKS: [&[u8; 4]; 8] = [
    b"gAMA", b"cHRM", b"sRGB", b"iCCP", b"cICP", b"mDCV", b"cLLI", b"eXIf",
];

/// Removes the chunks that make a viewer recolor or rotate the stored samples.
/// Everything from the first incomplete chunk on is copied as it is.
pub fn png_display_bytes(mut bytes: Vec<u8>) -> Vec<u8> {
    if !bytes.starts_with(PNG_SIGNATURE) {
        return bytes;
    }
    // Only move bytes after a removal. The write cursor never passes unread data.
    let mut read = PNG_SIGNATURE.len();
    let mut write = read;
    while let Some((length, [a, b, c, d, ..])) = bytes[read..].split_first_chunk::<4>() {
        let length = u32::from_be_bytes(*length) as usize;
        let Some(end) = read
            .checked_add(length)
            .and_then(|offset| offset.checked_add(12))
            .filter(|&end| end <= bytes.len())
        else {
            break;
        };
        let kind = &[*a, *b, *c, *d];
        if kind == b"IEND" {
            break;
        }
        if !DISPLAY_CHUNKS.contains(&kind) {
            if write != read {
                bytes.copy_within(read..end, write);
            }
            write += end - read;
        }
        read = end;
    }
    if write != read {
        bytes.copy_within(read.., write);
        bytes.truncate(write + (bytes.len() - read));
    }
    bytes
}

#[cfg(test)]
mod tests {
    use super::png_display_bytes;
    use png::{BitDepth, ColorType, Decoder, Encoder, chunk::ChunkType};
    use std::io::Cursor;

    fn indexed_png(before: &[[u8; 4]], after: &[[u8; 4]]) -> Vec<u8> {
        let mut bytes = Vec::new();
        let mut encoder = Encoder::new(&mut bytes, 2, 1);
        encoder.set_color(ColorType::Indexed);
        encoder.set_palette([0, 0, 0, 13, 127, 221].as_slice());
        encoder.set_trns([0, 3].as_slice());
        let mut writer = encoder.write_header().unwrap();
        writer.write_chunk(ChunkType(*b"pHYs"), &[0; 9]).unwrap();
        for &kind in before {
            writer.write_chunk(ChunkType(kind), &[1, 2, 3]).unwrap();
        }
        writer.write_image_data(&[0, 1]).unwrap();
        for &kind in after {
            writer.write_chunk(ChunkType(kind), &[1, 2, 3]).unwrap();
        }
        writer
            .write_chunk(ChunkType(*b"tEXt"), b"Comment\0Keep this text")
            .unwrap();
        writer.finish().unwrap();
        bytes
    }

    #[test]
    fn strips_display_chunks_and_copies_other_chunks_verbatim() {
        let expected = indexed_png(&[], &[]);
        let colors = [
            *b"gAMA", *b"cHRM", *b"sRGB", *b"iCCP", *b"cICP", *b"mDCV", *b"cLLI",
        ];
        let mut before = colors.to_vec();
        before.push(*b"eXIf");
        assert_eq!(png_display_bytes(indexed_png(&before, &[])), expected);
        assert_eq!(
            png_display_bytes(indexed_png(&colors, &[*b"eXIf"])),
            expected
        );
    }

    #[test]
    fn preserves_16_bit_samples() {
        let samples = [0x0d, 0x12, 0x7f, 0x34, 0xdd, 0x56, 0x03, 0x78];
        let mut original = Vec::new();
        let mut encoder = Encoder::new(&mut original, 1, 1);
        encoder.set_color(ColorType::Rgba);
        encoder.set_depth(BitDepth::Sixteen);
        encoder.set_source_gamma(png::ScaledFloat::new(1.0));
        let mut writer = encoder.write_header().unwrap();
        writer.write_image_data(&samples).unwrap();
        writer.finish().unwrap();

        let display = png_display_bytes(original.clone());
        for bytes in [original, display] {
            let mut reader = Decoder::new(Cursor::new(bytes)).read_info().unwrap();
            let mut decoded = [0; 8];
            let frame = reader.next_frame(&mut decoded).unwrap();
            assert_eq!(frame.bit_depth, BitDepth::Sixteen);
            assert_eq!(decoded, samples);
        }
    }

    #[test]
    fn reuses_the_input_allocation_and_preserves_incomplete_tails() {
        for tags in [vec![], vec![*b"gAMA", *b"eXIf"]] {
            let mut input = indexed_png(&tags, &[]);
            let mut expected = indexed_png(&[], &[]);
            for bytes in [&mut input, &mut expected] {
                bytes.truncate(bytes.len() - 12);
                bytes.extend_from_slice(b"\xff\xff\xff\xffiCCPpartial");
            }
            let allocation = input.as_ptr();
            let display = png_display_bytes(input);
            assert_eq!(display, expected);
            assert_eq!(display.as_ptr(), allocation);
        }
    }

    #[test]
    fn returns_untagged_png_unchanged() {
        let original = indexed_png(&[], &[]);
        assert_eq!(png_display_bytes(original.clone()), original);
    }

    #[test]
    fn strips_a_png_that_the_decoder_accepts_with_trailing_bytes() {
        let trailing = |kinds: &[[u8; 4]]| {
            let mut bytes = indexed_png(kinds, &[]);
            bytes.extend_from_slice(b"trailing");
            bytes
        };
        let tagged = trailing(&[*b"eXIf"]);
        assert!(crate::storage::project_files::bounded_png_decoder(&tagged).is_ok());
        assert_eq!(png_display_bytes(tagged), trailing(&[]));
    }

    #[test]
    fn copies_an_incomplete_png_without_panicking() {
        let original = indexed_png(&[], &[]);
        for end in 0..original.len() {
            assert_eq!(png_display_bytes(original[..end].to_vec()), original[..end]);
        }
    }
}
