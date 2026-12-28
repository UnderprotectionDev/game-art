//! Peak memory and wall time of the local tools on large accepted images (#170).
//! `cargo run --release --locked -p gameartcraft-core --example large_image_memory`
//! runs every case in its own process under `/usr/bin/time -l` (macOS). Add
//! part of a case name to run only the matching cases.
#[cfg(unix)]
use gameartcraft_core::{
    assets::{ProjectAssetsInput, import_png},
    editing::{
        AlphaProfile, ApplyBackgroundInput, ApplyHdResizeInput, BackgroundMethod, HdFit,
        apply_background, apply_hd_resize,
    },
    generation::TargetSize,
    projects::Projects,
};
#[cfg(unix)]
use image::{DynamicImage, ImageBuffer, Rgba, RgbaImage};
#[cfg(unix)]
use std::{error::Error, fs, path::Path, process::Command, time::Instant};

#[cfg(unix)]
#[derive(Clone, Copy)]
enum Work {
    /// Decode the input and exit: the floor every other case starts from.
    Decode,
    PreserveAlpha,
    ChromaKey,
    Resize(u32, u32, HdFit),
}

#[cfg(unix)]
struct Case {
    name: &'static str,
    size: (u32, u32),
    sixteen_bit: bool,
    work: Work,
}

#[cfg(unix)]
const fn case(name: &'static str, size: (u32, u32), sixteen_bit: bool, work: Work) -> Case {
    Case {
        name,
        size,
        sixteen_bit,
        work,
    }
}

#[cfg(unix)]
const CASES: [Case; 13] = [
    case("decode-uhd", (3840, 2160), false, Work::Decode),
    case("decode-4096x2304", (4096, 2304), false, Work::Decode),
    case("decode-4096x4096", (4096, 4096), false, Work::Decode),
    case("decode-4096x4096-16bit", (4096, 4096), true, Work::Decode),
    case(
        "contain-uhd-to-1920x1080",
        (3840, 2160),
        false,
        Work::Resize(1920, 1080, HdFit::Contain),
    ),
    case(
        "preserve-alpha-uhd",
        (3840, 2160),
        false,
        Work::PreserveAlpha,
    ),
    case("chroma-key-uhd", (3840, 2160), false, Work::ChromaKey),
    case(
        "preserve-alpha-4096x2304",
        (4096, 2304),
        false,
        Work::PreserveAlpha,
    ),
    case(
        "contain-4096x2304-to-uhd",
        (4096, 2304),
        false,
        Work::Resize(3840, 2160, HdFit::Contain),
    ),
    case(
        "contain-4096x4096-to-2048x2048",
        (4096, 4096),
        false,
        Work::Resize(2048, 2048, HdFit::Contain),
    ),
    // The vertical pass and the output are both almost 4096x4096, which fills
    // the whole processing budget.
    case(
        "worst-4096x4096-16bit-to-4095x4095",
        (4096, 4096),
        true,
        Work::Resize(4095, 4095, HdFit::Contain),
    ),
    case("chroma-key-4096x4096", (4096, 4096), false, Work::ChromaKey),
    case(
        "chroma-key-4096x4096-16bit",
        (4096, 4096),
        true,
        Work::ChromaKey,
    ),
];

#[cfg(unix)]
fn main() -> Result<(), Box<dyn Error>> {
    let arguments: Vec<_> = std::env::args().skip(1).collect();
    if let [mode, name, folder] = arguments.as_slice()
        && let Some(case) = CASES.iter().find(|case| case.name == name)
    {
        return match mode.as_str() {
            "prepare" => prepare(case, Path::new(folder)),
            _ => run(case, Path::new(folder)),
        };
    }
    let filter = arguments.first().map_or("", String::as_str);
    let program = std::env::current_exe()?;
    println!("| Case | Maximum RSS (MiB) | Peak footprint (MiB) | Work (s) |");
    println!("| --- | ---: | ---: | ---: |");
    for case in CASES.iter().filter(|case| case.name.contains(filter)) {
        let folder = std::env::temp_dir().join(format!("gac-memory-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&folder)?;
        let prepared = Command::new(&program)
            .args(["prepare", case.name])
            .arg(&folder)
            .status()?;
        let output = Command::new("/usr/bin/time")
            .arg("-l")
            .arg(&program)
            .args(["run", case.name])
            .arg(&folder)
            .output()?;
        fs::remove_dir_all(&folder)?;
        let report = String::from_utf8(output.stderr)?;
        if !prepared.success() || !output.status.success() {
            return Err(format!("{} failed:\n{report}", case.name).into());
        }
        let mebibytes = |label| {
            report
                .lines()
                .find_map(|line| line.trim().strip_suffix(label))
                .and_then(|value| value.trim().parse::<u64>().ok())
                .map(|bytes| bytes / 1024 / 1024)
                .ok_or(format!("/usr/bin/time did not report {label}"))
        };
        println!(
            "| {} | {} | {} | {} |",
            case.name,
            mebibytes("maximum resident set size")?,
            mebibytes("peak memory footprint")?,
            String::from_utf8(output.stdout)?.trim(),
        );
    }
    Ok(())
}

#[cfg(unix)]
fn prepare(case: &Case, folder: &Path) -> Result<(), Box<dyn Error>> {
    let (width, height) = case.size;
    let keyed = matches!(case.work, Work::ChromaKey);
    let pixel = |x: u32, y: u32| {
        let object = x > width / 8 && x < width * 7 / 8 && y > height / 8 && y < height * 7 / 8;
        let [r, g, b] = [x / 3 % 256, y / 5 % 256, (x ^ y) % 256].map(|value| value as u8);
        match (keyed, object) {
            (true, false) => Rgba([0, 255, 0, 255]),
            (true, true) => Rgba([r, g / 2, b, 255]),
            (false, _) => Rgba([r, g, b, ((x + y) % 256) as u8]),
        }
    };
    let path = folder.join("input.png");
    if case.sixteen_bit {
        ImageBuffer::from_fn(width, height, |x, y| {
            Rgba(pixel(x, y).0.map(|value| u16::from(value) * 257))
        })
        .save(path)?;
    } else {
        RgbaImage::from_fn(width, height, pixel).save(path)?;
    }
    Ok(())
}

#[cfg(unix)]
fn run(case: &Case, folder: &Path) -> Result<(), Box<dyn Error>> {
    let input = folder.join("input.png");
    if let Work::Decode = case.work {
        let started = Instant::now();
        let image: DynamicImage = image::open(input)?;
        assert_eq!((image.width(), image.height()), case.size);
        println!("{:.2}", started.elapsed().as_secs_f64());
        return Ok(());
    }
    let project_folder = folder.join("project");
    fs::create_dir(&project_folder)?;
    let mut projects = Projects::default();
    let project_id = projects.create(&project_folder, "Memory")?.id;
    let result_id = import_png(&projects, ProjectAssetsInput { project_id }, &input)?.result_id;
    let started = Instant::now();
    let candidate = match case.work {
        Work::Decode => unreachable!(),
        Work::Resize(width, height, fit) => {
            apply_hd_resize(
                &projects,
                ApplyHdResizeInput {
                    project_id,
                    result_id,
                    target_size: Some(TargetSize { width, height }),
                    fit,
                },
            )?
            .candidate
        }
        Work::PreserveAlpha | Work::ChromaKey => {
            let (method, profile) = if let Work::ChromaKey = case.work {
                (
                    BackgroundMethod::ChromaKey {
                        color: [0, 255, 0],
                        tolerance: 0,
                        remove_pieces: false,
                        remove_enclosed: false,
                    },
                    AlphaProfile::SingleObject,
                )
            } else {
                (
                    BackgroundMethod::NativeAlpha,
                    AlphaProfile::PreserveGradients,
                )
            };
            apply_background(
                &projects,
                ApplyBackgroundInput {
                    project_id,
                    result_id,
                    method,
                    profile,
                },
            )?
            .candidate
        }
    };
    let elapsed = started.elapsed();
    assert!(project_folder.join(candidate.image_path).exists());
    println!("{:.2}", elapsed.as_secs_f64());
    Ok(())
}

#[cfg(not(unix))]
fn main() {}
