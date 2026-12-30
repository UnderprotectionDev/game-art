use super::{NineSliceCentre, NineSliceError, NineSliceFill, NineSliceSettings};
use crate::storage::project_files::{MAX_PNG_BYTES, MAX_PNG_OUTPUT_BYTES, bounded_png_decoder};
use image::{ColorType, ImageDecoder};
use std::io::{self, Write};
use tokio_util::sync::CancellationToken;

pub(super) struct Pixels {
    width: u32,
    height: u32,
    color: ColorType,
    bytes: Vec<u8>,
}

fn zeroed(size: u64) -> Result<Vec<u8>, NineSliceError> {
    if size > MAX_PNG_OUTPUT_BYTES {
        return Err(NineSliceError::WriteFailed);
    }
    let mut bytes = Vec::new();
    bytes
        .try_reserve_exact(size as usize)
        .map_err(|_| NineSliceError::WriteFailed)?;
    bytes.resize(size as usize, 0);
    Ok(bytes)
}

impl Pixels {
    pub(super) fn decode(png: &[u8]) -> Result<Self, NineSliceError> {
        let decoder = bounded_png_decoder(png).map_err(|_| NineSliceError::RevisionUnavailable)?;
        let (width, height) = decoder.dimensions();
        let color = decoder.color_type();
        let mut bytes = zeroed(decoder.total_bytes())?;
        decoder
            .read_image(&mut bytes)
            .map_err(|_| NineSliceError::RevisionUnavailable)?;
        Ok(Self {
            width,
            height,
            color,
            bytes,
        })
    }

    fn sixteen_bit(&self) -> bool {
        self.color.bytes_per_pixel() > self.color.channel_count()
    }

    fn pixel(&self, x: u32, y: u32) -> [u16; 4] {
        let offset = (y * self.width + x) as usize * usize::from(self.color.bytes_per_pixel());
        let sample = |channel: usize| {
            if self.sixteen_bit() {
                let at = offset + channel * 2;
                u16::from_ne_bytes([self.bytes[at], self.bytes[at + 1]])
            } else {
                u16::from(self.bytes[offset + channel]) * 257
            }
        };
        match self.color.channel_count() {
            1 => [sample(0), sample(0), sample(0), u16::MAX],
            2 => [sample(0), sample(0), sample(0), sample(1)],
            3 => [sample(0), sample(1), sample(2), u16::MAX],
            _ => [sample(0), sample(1), sample(2), sample(3)],
        }
    }

    pub(super) fn guess(&self, max_x: u32, max_y: u32) -> NineSliceSettings {
        let fallback = (self.width.min(self.height) + 3) / 6;
        let left = self
            .guess_axis(self.width, self.height, |i, j| self.pixel(i, j), fallback)
            .min(max_x);
        let top = self
            .guess_axis(self.height, self.width, |i, j| self.pixel(j, i), fallback)
            .min(max_y);
        NineSliceSettings {
            left,
            top,
            right: left,
            bottom: top,
            across: NineSliceFill::Stretch,
            down: NineSliceFill::Stretch,
            centre: NineSliceCentre::Draw,
        }
    }

    fn guess_axis(
        &self,
        length: u32,
        cross_length: u32,
        pixel: impl Fn(u32, u32) -> [u16; 4],
        fallback: u32,
    ) -> u32 {
        let centre = length / 2;
        let repeats = |i| {
            // Mean maximum channel difference along the line, in quarter
            // 8-bit levels. Small texture variations need not end a run.
            let tolerance = cross_length * 43 * 257 / 4;
            let mut distance = 0;
            for j in 0..cross_length {
                let a = pixel(i, j);
                let b = pixel(centre, j);
                if a[3] != 0 || b[3] != 0 {
                    distance += u32::from(
                        a.into_iter()
                            .zip(b)
                            .map(|(a, b)| a.abs_diff(b))
                            .max()
                            .unwrap_or(0),
                    );
                    if distance > tolerance {
                        return false;
                    }
                }
            }
            true
        };
        let first = (0..centre)
            .rev()
            .take_while(|&i| repeats(i))
            .last()
            .unwrap_or(centre);
        let last = ((centre + 1)..length)
            .take_while(|&i| repeats(i))
            .last()
            .unwrap_or(centre);
        if first == last {
            fallback
        } else {
            first.max(length - 1 - last)
        }
    }

    pub(super) fn draw(
        &self,
        width: u32,
        height: u32,
        settings: NineSliceSettings,
        cancellation: &CancellationToken,
    ) -> Result<Vec<u8>, NineSliceError> {
        let bytes_per_pixel = if self.sixteen_bit() { 8 } else { 4 };
        let mut rgba = zeroed(u64::from(width) * u64::from(height) * bytes_per_pixel as u64)?;
        let x = Axis::new(
            self.width,
            width,
            settings.left,
            settings.right,
            settings.across,
        );
        let y = Axis::new(
            self.height,
            height,
            settings.top,
            settings.bottom,
            settings.down,
        );
        for row in 0..height {
            if cancellation.is_cancelled() {
                return Err(NineSliceError::ProjectRequired);
            }
            let (source_y, middle_y) = y.sample(row);
            for column in 0..width {
                let (source_x, middle_x) = x.sample(column);
                if middle_x && middle_y && settings.centre == NineSliceCentre::Empty {
                    continue;
                }
                let offset = (row * width + column) as usize * bytes_per_pixel;
                let pixel = self.pixel(source_x, source_y);
                let target = &mut rgba[offset..offset + bytes_per_pixel];
                if self.sixteen_bit() {
                    for (output, sample) in target.as_chunks_mut::<2>().0.iter_mut().zip(pixel) {
                        output.copy_from_slice(&sample.to_be_bytes());
                    }
                } else {
                    for (output, sample) in target.iter_mut().zip(pixel) {
                        *output = (sample >> 8) as u8;
                    }
                }
            }
        }
        let mut output = PngBuffer(Vec::new());
        let mut encoder = png::Encoder::new(&mut output, width, height);
        encoder.set_color(png::ColorType::Rgba);
        encoder.set_depth(if self.sixteen_bit() {
            png::BitDepth::Sixteen
        } else {
            png::BitDepth::Eight
        });
        let mut writer = encoder
            .write_header()
            .map_err(|_| NineSliceError::WriteFailed)?;
        // Encode incrementally so the encoder does not allocate a second full picture.
        let mut stream = writer
            .stream_writer()
            .map_err(|_| NineSliceError::WriteFailed)?;
        stream
            .write_all(&rgba)
            .map_err(|_| NineSliceError::WriteFailed)?;
        stream.finish().map_err(|_| NineSliceError::WriteFailed)?;
        writer.finish().map_err(|_| NineSliceError::WriteFailed)?;
        Ok(output.0)
    }
}

struct Axis {
    leading: u32,
    source_end: u32,
    draw_end: u32,
    tiles: u32,
    fill: NineSliceFill,
}

impl Axis {
    fn new(source: u32, draw: u32, leading: u32, trailing: u32, fill: NineSliceFill) -> Self {
        let source_end = source - trailing;
        let draw_end = draw - trailing;
        let source_middle = source_end - leading;
        let draw_middle = draw_end - leading;
        let tiles = ((draw_middle + source_middle / 2) / source_middle).max(1);
        Self {
            leading,
            source_end,
            draw_end,
            tiles,
            fill,
        }
    }

    fn sample(&self, position: u32) -> (u32, bool) {
        if position < self.leading {
            return (position, false);
        }
        if position >= self.draw_end {
            return (self.source_end + (position - self.draw_end), false);
        }
        let i = position - self.leading;
        let src = self.source_end - self.leading;
        let dst = self.draw_end - self.leading;
        let nearest = |i, dst| (2 * i + 1) * src / (2 * dst);
        let sample = match self.fill {
            NineSliceFill::Stretch => nearest(i, dst),
            NineSliceFill::Tile => i % src,
            NineSliceFill::TileFit => {
                let tile = ((i + 1) * self.tiles - 1) / dst;
                let start = tile * dst / self.tiles;
                let end = (tile + 1) * dst / self.tiles;
                nearest(i - start, end - start)
            }
        };
        (self.leading + sample, true)
    }
}

struct PngBuffer(Vec<u8>);

impl Write for PngBuffer {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        if (self.0.len() + bytes.len()) as u64 > MAX_PNG_BYTES {
            return Err(io::Error::other("PNG exceeds the file size limit"));
        }
        self.0.try_reserve(bytes.len()).map_err(io::Error::other)?;
        self.0.extend_from_slice(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}
