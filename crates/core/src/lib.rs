mod action_id;
pub use action_id::ActionId;

pub mod animations;
pub mod assets;
pub mod characters;
pub mod diagnostics;
pub mod editing;
pub mod exports;
pub mod generation;
pub mod jobs;
pub mod library;
pub mod projects;
pub mod references;
mod storage;
pub mod styles;
pub mod tilesets;
pub mod ui_kits;
pub mod vfx;

/// Version of the compiled, provider-independent core.
pub const fn version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}
