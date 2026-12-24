mod action_id;
pub use action_id::ActionId;

pub mod assets;
pub mod diagnostics;
pub mod editing;
pub mod exports;
pub mod generation;
pub mod jobs;
pub mod library;
pub mod projects;
mod storage;
pub mod styles;

/// Version of the compiled, provider-independent core.
pub const fn version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

#[cfg(test)]
mod tests {
    #[test]
    fn version_is_the_compiled_package_version() {
        assert_eq!(super::version(), env!("CARGO_PKG_VERSION"));
    }
}
