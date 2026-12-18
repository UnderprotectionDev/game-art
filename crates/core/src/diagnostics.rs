//! Local operational logging. Only core-owned structured events reach the sink.
use std::path::Path;

/// Install once per utility process. Daily rotation retains at most seven log
/// files; synchronous writes avoid buffering events in a process that can crash.
pub fn initialize(directory: &Path) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    std::fs::create_dir_all(directory)?;
    let appender = tracing_appender::rolling::Builder::new()
        .rotation(tracing_appender::rolling::Rotation::DAILY)
        .filename_prefix("core")
        .filename_suffix("jsonl")
        .max_log_files(7)
        .build(directory)?;
    let subscriber = tracing_subscriber::fmt()
        .with_env_filter("gameartcraft_core=info")
        .with_ansi(false)
        .json()
        .with_writer(appender)
        .finish();
    tracing::subscriber::set_global_default(subscriber)?;
    Ok(())
}
