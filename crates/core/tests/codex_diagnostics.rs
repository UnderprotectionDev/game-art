#![cfg(unix)]

use gameartcraft_core::generation::providers::codex::{
    DiagnosisStatus, ImageToolStatus, ImageToolTurnOutcome, diagnose,
};
use std::path::Path;
use tempfile::tempdir;

#[tokio::test]
async fn missing_selected_executable_is_not_a_process_error() {
    let folder = tempdir().unwrap();
    let result = diagnose(Some(&folder.path().join("missing"))).await;
    assert_eq!(result.status, DiagnosisStatus::MissingExecutable);
}

fn executable(folder: &Path, body: &str) -> std::path::PathBuf {
    use std::{fs, os::unix::fs::symlink};
    let path = folder.join("codex");
    fs::write(path.with_extension("body"), body).unwrap();
    symlink(
        Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/codex-script"),
        &path,
    )
    .unwrap();
    path
}

#[tokio::test]
async fn supported_protocol_and_chatgpt_session_are_detected() {
    let folder = tempdir().unwrap();
    let binary = executable(
        folder.path(),
        r#"
if [ "$1" = "--version" ]; then echo 'codex-cli 0.174.0'; exit; fi
read -r line
echo '{"id":1,"result":{"codexHome":"/fixture","platformFamily":"unix","platformOs":"macos","userAgent":"gameartcraft/0.174.0"}}'
read -r line
read -r line
echo '{"method":"account/updated","params":{"authMode":"chatgpt","planType":"pro"}}'
echo '{"id":2,"result":{"account":{"type":"chatgpt","email":null,"planType":"pro"},"requiresOpenaiAuth":true}}'
read -r line
echo '{"id":3,"result":{"imageGeneration":true,"webSearch":true}}'
read -r line
"#,
    );
    let result = diagnose(Some(&binary)).await;
    assert_eq!(result.status, DiagnosisStatus::ChatgptSession);
    assert_eq!(result.executable.as_deref(), Some(binary.as_path()));
    assert_eq!(result.version.as_deref(), Some("0.174.0"));
    assert_eq!(result.image_generation_capability, Some(true));
    assert_eq!(result.image_tool_status, ImageToolStatus::Unknown);
}

#[tokio::test]
async fn unrecognized_version_output_does_not_decide_compatibility() {
    let folder = tempdir().unwrap();
    let binary = executable(
        folder.path(),
        r#"
if [ "$1" = "--version" ]; then echo 'codex 2.0 preview'; exit; fi
read -r line
echo '{"id":1,"result":{"codexHome":"/fixture","platformFamily":"unix","platformOs":"macos","userAgent":"gameartcraft/2.0"}}'
read -r line
read -r line
echo '{"id":2,"result":{"account":{"type":"chatgpt","email":null,"planType":"pro"},"requiresOpenaiAuth":true}}'
read -r line
echo '{"id":3,"result":{"imageGeneration":true,"webSearch":true}}'
read -r line
"#,
    );
    let result = diagnose(Some(&binary)).await;
    assert_eq!(result.status, DiagnosisStatus::ChatgptSession);
    assert_eq!(result.version, None);
}

fn fake_server(
    folder: &Path,
    initialize: &str,
    account: &str,
    capabilities: &str,
) -> std::path::PathBuf {
    executable(
        folder,
        &format!(
            r#"
if [ "$1" = "--version" ]; then echo 'codex-cli 0.174.0'; exit; fi
# An inherited credential or endpoint would have changed this session to API-key.
if [ -n "${{OPENAI_API_KEY:-}}${{CODEX_API_KEY:-}}${{OPENAI_BASE_URL:-}}${{CODEX_BASE_URL:-}}" ]; then
    exit 42
fi
echo "synthetic stderr credential" >&2
read -r line || exit
case "$line" in *'"method":"initialize"'*) ;; *) touch "$0.unexpected"; exit 43;; esac
printf '%s\n' '{initialize}'
read -r line || exit
case "$line" in *'"method":"initialized"'*) ;; *) touch "$0.unexpected"; exit 44;; esac
read -r line || exit
case "$line" in *'"method":"account/read"'*) ;; *) touch "$0.unexpected"; exit 45;; esac
printf '%s\n' '{account}'
read -r line || exit
case "$line" in *'"method":"modelProvider/capabilities/read"'*) ;; *) touch "$0.unexpected"; exit 46;; esac
printf '%s\n' '{capabilities}'
# A generation request would not belong to this diagnosis-only protocol.
if read -r line; then
  case "$line" in
    *'"method":"account/rateLimits/read"'*) echo '{{"id":4,"result":{{"rateLimits":{{"primary":{{"usedPercent":38,"windowDurationMins":300,"resetsAt":1900000000}},"secondary":{{"usedPercent":61,"windowDurationMins":10080}}}}}}}}';;
    *) touch "$0.unexpected"; exit 47;;
  esac
fi
"#
        ),
    )
}

const INIT: &str = r#"{"id":1,"result":{"codexHome":"/fixture","platformFamily":"unix","platformOs":"macos","userAgent":"codex-cli/0.174.0"}}"#;
const CHATGPT: &str = r#"{"id":2,"result":{"requiresOpenaiAuth":true,"account":{"type":"chatgpt","email":"fixture@example.invalid","planType":"pro"}}}"#;
const CAPABILITIES: &str = r#"{"id":3,"result":{"imageGeneration":true,"webSearch":true}}"#;

#[tokio::test]
async fn recognizes_healthcare_legal_and_financial_services_plans() {
    for plan in ["hc_consumption", "law", "finserv"] {
        let folder = tempdir().unwrap();
        let account = CHATGPT.replace("\"pro\"", &format!("\"{plan}\""));
        let binary = fake_server(folder.path(), INIT, &account, CAPABILITIES);
        let result = diagnose(Some(&binary)).await;
        assert_eq!(result.status, DiagnosisStatus::ChatgptSession, "{plan}");
        let snapshot = serde_json::to_value(result).unwrap();
        assert_eq!(snapshot["runtime"]["accountPlan"], plan);
    }
}

#[tokio::test]
async fn rejects_unknown_missing_and_non_string_plan_types() {
    for (case, account) in [
        ("unknown", CHATGPT.replace("\"pro\"", "\"future_plan\"")),
        ("missing", CHATGPT.replace(",\"planType\":\"pro\"", "")),
        ("non-string", CHATGPT.replace("\"pro\"", "42")),
    ] {
        let folder = tempdir().unwrap();
        let binary = fake_server(folder.path(), INIT, &account, CAPABILITIES);
        let result = diagnose(Some(&binary)).await;
        assert_eq!(
            result.status,
            DiagnosisStatus::IncompatibleProtocol,
            "{case}"
        );
    }
}

#[tokio::test]
async fn reports_only_provider_supplied_runtime_and_usage_metadata() {
    let folder = tempdir().unwrap();
    let binary = fake_server(folder.path(), INIT, CHATGPT, CAPABILITIES);
    let snapshot = serde_json::to_value(diagnose(Some(&binary)).await).unwrap();
    assert_eq!(snapshot["runtime"]["codexHome"], "/fixture");
    assert_eq!(
        snapshot["runtime"]["accountEmail"],
        "fixture@example.invalid"
    );
    assert_eq!(snapshot["runtime"]["accountPlan"], "pro");
    assert_eq!(snapshot["usage"]["primary"]["usedPercent"], 38);
    assert_eq!(snapshot["usage"]["primary"]["windowDurationMins"], 300);
    assert_eq!(snapshot["usage"]["primary"]["resetsAt"], 1900000000_i64);
    assert_eq!(snapshot["usage"]["secondary"]["usedPercent"], 61);
    assert!(snapshot["usage"]["secondary"]["resetsAt"].is_null());
    assert!(snapshot.get("imageToolObservedAt").is_none());
    assert!(!binary.with_extension("unexpected").exists());
}

#[test]
fn disabling_connection_blocks_new_work_and_requires_fresh_diagnosis() {
    use gameartcraft_core::generation::providers::codex::Connection;
    let folder = tempdir().unwrap();
    let binary = fake_server(folder.path(), INIT, CHATGPT, CAPABILITIES);
    let connection = Connection::default();
    assert!(connection.enabled());
    connection.diagnose(Some(&binary)).unwrap();
    assert!(connection.provider().is_ok());
    assert!(!connection.set_enabled(false));
    assert!(connection.current().is_none());
    assert!(connection.provider().is_err());
    assert!(connection.diagnose(Some(&binary)).is_err());
    assert!(connection.set_enabled(true));
    assert!(connection.current().is_none());
    assert!(connection.provider().is_err());
    connection.diagnose(Some(&binary)).unwrap();
    assert!(connection.provider().is_ok());
}

#[test]
fn diagnostic_exhaustion_pauses_submissions_but_does_not_reopen_the_gate() {
    use gameartcraft_core::{
        generation::providers::codex::Connection,
        jobs::{JobError, Jobs, UsageLimitStatus},
    };
    let folder = tempdir().unwrap();
    let binary = fake_server(folder.path(), INIT, CHATGPT, CAPABILITIES);
    let body = binary.with_extension("body");
    let source = std::fs::read_to_string(&body).unwrap();
    std::fs::write(
        &body,
        source.replace("\"usedPercent\":38", "\"usedPercent\":100"),
    )
    .unwrap();
    let jobs = Jobs::new(&folder.path().join("jobs.sqlite3")).unwrap();
    let connection = Connection::default();
    connection
        .diagnose_with_jobs(Some(&binary), Some(&jobs))
        .unwrap();
    assert_eq!(
        jobs.usage_limit().unwrap(),
        UsageLimitStatus::Blocked {
            resets_at: Some(1900000000)
        }
    );
    assert_eq!(
        jobs.ensure_submission_allowed(),
        Err(JobError::UsageLimitReached)
    );
    std::fs::write(&body, source).unwrap();
    connection
        .diagnose_with_jobs(Some(&binary), Some(&jobs))
        .unwrap();
    assert_eq!(
        jobs.ensure_submission_allowed(),
        Err(JobError::UsageLimitReached)
    );
}

#[test]
fn diagnosis_succeeds_and_still_pauses_submissions_when_the_journal_is_unreachable() {
    use gameartcraft_core::{
        generation::providers::codex::Connection,
        jobs::{JobError, Jobs, UsageLimitStatus},
    };
    let folder = tempdir().unwrap();
    let binary = fake_server(folder.path(), INIT, CHATGPT, CAPABILITIES);
    let body = binary.with_extension("body");
    let source = std::fs::read_to_string(&body).unwrap();
    std::fs::write(
        &body,
        source.replace("\"usedPercent\":38", "\"usedPercent\":100"),
    )
    .unwrap();
    let device = folder.path().join("device");
    let jobs = Jobs::new(&device.join("jobs.sqlite3")).unwrap();
    let connection = Connection::default();
    connection
        .diagnose_with_jobs(Some(&binary), Some(&jobs))
        .unwrap();
    assert!(connection.current().is_some());
    assert_eq!(jobs.usage_limit(), Err(JobError::JournalUnavailable));
    std::fs::create_dir(&device).unwrap();
    assert_eq!(
        jobs.usage_limit(),
        Ok(UsageLimitStatus::Blocked { resets_at: None })
    );
}

#[tokio::test]
async fn provider_without_image_generation_is_unavailable() {
    let folder = tempdir().unwrap();
    let binary = fake_server(
        folder.path(),
        INIT,
        CHATGPT,
        r#"{"id":3,"result":{"imageGeneration":false,"webSearch":true}}"#,
    );
    let result = diagnose(Some(&binary)).await;
    assert_eq!(result.status, DiagnosisStatus::ChatgptSession);
    let snapshot = serde_json::to_value(result).unwrap();
    assert_eq!(snapshot["imageGenerationCapability"], false);
    assert_eq!(snapshot["imageToolStatus"], "unavailable");
}

#[tokio::test]
async fn observed_turn_outcomes_update_the_connection_without_equating_tool_use_and_job_success() {
    let folder = tempdir().unwrap();
    let binary = fake_server(folder.path(), INIT, CHATGPT, CAPABILITIES);
    let mut result = diagnose(Some(&binary)).await;
    // The first job may fail for reasons that establish nothing about the tool.
    result.observe_image_tool_turn(ImageToolTurnOutcome::Inconclusive);
    assert_eq!(result.image_tool_status, ImageToolStatus::Unknown);
    // A verified image artifact is positive evidence even if the terminal turn
    // fails later. The job owner determines terminal success independently.
    result.observe_image_tool_turn(ImageToolTurnOutcome::VerifiedImageOutput);
    assert_eq!(result.image_tool_status, ImageToolStatus::Verified);
    result.observe_image_tool_turn(ImageToolTurnOutcome::Inconclusive);
    assert_eq!(result.image_tool_status, ImageToolStatus::Verified);
    // An explicit tool-disabled outcome overrides earlier evidence.
    result.observe_image_tool_turn(ImageToolTurnOutcome::ToolUnavailable);
    assert_eq!(result.image_tool_status, ImageToolStatus::Unavailable);
    assert_eq!(result.image_generation_capability, Some(true));
    assert_eq!(
        diagnose(Some(&binary)).await.image_tool_status,
        ImageToolStatus::Unknown,
        "a new diagnosis has no turn evidence from the new session"
    );
}

#[tokio::test]
async fn first_turn_tool_unavailability_overrides_general_capability() {
    let folder = tempdir().unwrap();
    let binary = fake_server(folder.path(), INIT, CHATGPT, CAPABILITIES);
    let mut result = diagnose(Some(&binary)).await;
    result.observe_image_tool_turn(ImageToolTurnOutcome::ToolUnavailable);
    assert_eq!(result.status, DiagnosisStatus::ChatgptSession);
    assert_eq!(result.image_generation_capability, Some(true));
    assert_eq!(result.image_tool_status, ImageToolStatus::Unavailable);
}

#[tokio::test]
async fn unsuccessful_session_check_cannot_be_promoted_by_turn_evidence() {
    let folder = tempdir().unwrap();
    let binary = fake_server(
        folder.path(),
        INIT,
        r#"{"id":2,"result":{"account":{"type":"apiKey"},"requiresOpenaiAuth":true}}"#,
        CAPABILITIES,
    );
    let mut result = diagnose(Some(&binary)).await;
    result.observe_image_tool_turn(ImageToolTurnOutcome::VerifiedImageOutput);
    assert_eq!(result.status, DiagnosisStatus::ApiKeySession);
    assert_eq!(result.image_tool_status, ImageToolStatus::Unknown);
}

#[tokio::test]
async fn distinguishes_authentication_and_protocol_failures() {
    for (init, account, caps, expected) in [
        (
            INIT,
            r#"{"id":2,"result":{"account":{"type":"apiKey"},"requiresOpenaiAuth":true}}"#,
            CAPABILITIES,
            DiagnosisStatus::ApiKeySession,
        ),
        (
            INIT,
            r#"{"id":2,"result":{"account":null,"requiresOpenaiAuth":true}}"#,
            CAPABILITIES,
            DiagnosisStatus::NoSession,
        ),
        (
            INIT,
            r#"{"id":2,"result":{"account":null,"requiresOpenaiAuth":false}}"#,
            CAPABILITIES,
            DiagnosisStatus::UnsupportedAccount,
        ),
        (
            INIT,
            r#"{"id":2,"error":{"code":-32603,"message":"workspace routing discovery unauthorized (401)"}}"#,
            CAPABILITIES,
            DiagnosisStatus::SessionExpired,
        ),
        (
            INIT,
            r#"{"id":2,"error":{"code":-32603,"message":"Your access token could not be refreshed because your refresh token has expired. Please log out and sign in again."}}"#,
            CAPABILITIES,
            DiagnosisStatus::SessionExpired,
        ),
        (
            INIT,
            r#"{"id":2,"error":{"code":-32603,"message":"network unavailable, sensitive details"}}"#,
            CAPABILITIES,
            DiagnosisStatus::AccountCheckFailed,
        ),
        (
            r#"{"id":1,"error":{"code":-32603,"message":"failed to initialize"}}"#,
            CHATGPT,
            CAPABILITIES,
            DiagnosisStatus::InitializeFailed,
        ),
        (
            r#"{"id":1,"result":{"protocolVersion":99}}"#,
            CHATGPT,
            CAPABILITIES,
            DiagnosisStatus::IncompatibleProtocol,
        ),
        (
            INIT,
            r#"{"id":2,"result":{"requiresOpenaiAuth":true,"account":{"type":"futureType"}}}"#,
            CAPABILITIES,
            DiagnosisStatus::IncompatibleProtocol,
        ),
        (
            INIT,
            CHATGPT,
            r#"{"id":3,"error":{"code":-32601,"message":"method not found"}}"#,
            DiagnosisStatus::IncompatibleProtocol,
        ),
        (
            INIT,
            CHATGPT,
            r#"{"id":3,"result":{"webSearch":true}}"#,
            DiagnosisStatus::IncompatibleProtocol,
        ),
        (
            INIT,
            CHATGPT,
            r#"{"id":3,"result":{"imageGeneration":true}}"#,
            DiagnosisStatus::IncompatibleProtocol,
        ),
        (
            INIT,
            CHATGPT,
            r#"{"id":3,"result":{"imageGeneration":"yes","webSearch":true}}"#,
            DiagnosisStatus::IncompatibleProtocol,
        ),
    ] {
        let folder = tempdir().unwrap();
        let binary = fake_server(folder.path(), init, account, caps);
        let result = diagnose(Some(&binary)).await;
        assert_eq!(result.status, expected);
        assert_eq!(result.image_tool_status, ImageToolStatus::Unknown);
        if expected == DiagnosisStatus::IncompatibleProtocol {
            assert_eq!(result.image_generation_capability, None);
        }
        assert!(!binary.with_extension("unexpected").exists());
        let serialized = serde_json::to_string(&result).unwrap();
        assert!(!serialized.contains("fixture@example.invalid"));
        assert!(!serialized.contains("sensitive details"));
    }
}

#[tokio::test]
async fn transient_capability_failure_preserves_account_diagnosis_and_recovery() {
    for (account, expected, can_sign_in) in [
        (
            r#"{"id":2,"result":{"account":null,"requiresOpenaiAuth":true}}"#,
            DiagnosisStatus::NoSession,
            true,
        ),
        (
            r#"{"id":2,"result":{"account":{"type":"apiKey"},"requiresOpenaiAuth":true}}"#,
            DiagnosisStatus::ApiKeySession,
            true,
        ),
        (CHATGPT, DiagnosisStatus::ChatgptSession, false),
    ] {
        let folder = tempdir().unwrap();
        let binary = fake_server(
            folder.path(),
            INIT,
            account,
            r#"{"id":3,"error":{"code":-32603,"message":"temporary provider failure"}}"#,
        );
        let result = diagnose(Some(&binary)).await;
        assert_eq!(result.status, expected);
        assert_eq!(result.image_generation_capability, None);
        assert_eq!(result.image_tool_status, ImageToolStatus::Unknown);
        let snapshot = serde_json::to_value(result).unwrap();
        assert_eq!(snapshot["capabilityCheckFailed"], true);
        assert_eq!(snapshot["canSignIn"], can_sign_in);

        let folder = tempdir().unwrap();
        let binary = fake_server(
            folder.path(),
            INIT,
            account,
            r#"{"id":3,"result":{"imageGeneration":"yes","webSearch":true}}"#,
        );
        let result = diagnose(Some(&binary)).await;
        assert_eq!(result.status, DiagnosisStatus::IncompatibleProtocol);
        assert_eq!(serde_json::to_value(result).unwrap()["canSignIn"], false);
    }
}

#[tokio::test]
async fn detects_exited_process_and_launch_failure() {
    let folder = tempdir().unwrap();
    let binary = executable(
        folder.path(),
        "if [ \"$1\" = --version ]; then echo 'codex-cli 0.174.0'; fi",
    );
    assert_eq!(
        diagnose(Some(&binary)).await.status,
        DiagnosisStatus::ProcessExited
    );
    let folder = tempdir().unwrap();
    let binary = executable(folder.path(), "exit 1");
    assert_eq!(
        diagnose(Some(&binary)).await.status,
        DiagnosisStatus::LaunchFailed
    );
}

// Spawn an isolated test process to set the fake key without mutating the
// environment of concurrently running Rust tests.
#[test]
fn credential_environment_does_not_reach_child() {
    let result = std::process::Command::new(std::env::current_exe().unwrap())
        .args(["--exact", "credential_environment_probe", "--ignored"])
        .env("OPENAI_API_KEY", "fake-sentinel")
        .env("CODEX_API_KEY", "fake-sentinel")
        .env("OPENAI_BASE_URL", "https://fixture.invalid")
        .env("CODEX_BASE_URL", "https://fixture.invalid")
        .status()
        .unwrap();
    assert!(result.success());
}

#[tokio::test]
#[ignore = "invoked with a synthetic credential environment by the parent test"]
async fn credential_environment_probe() {
    let folder = tempdir().unwrap();
    let binary = fake_server(
        folder.path(),
        INIT,
        r#"{"id":2,"result":{"account":null,"requiresOpenaiAuth":true}}"#,
        CAPABILITIES,
    );
    assert_eq!(
        diagnose(Some(&binary)).await.status,
        DiagnosisStatus::NoSession
    );
}

#[test]
fn shared_transport_examples_round_trip_without_additional_fields() {
    let examples: Vec<serde_json::Value> = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/codex-diagnostics.json"
    ))
    .unwrap();
    for example in examples {
        let diagnosis: gameartcraft_core::generation::providers::codex::Diagnosis =
            serde_json::from_value(example.clone()).unwrap();
        assert_eq!(serde_json::to_value(diagnosis).unwrap(), example);
    }
}

#[tokio::test]
#[ignore = "manual read-only probe of a selected installed CLI; never run in CI"]
async fn real_cli_read_only() {
    let binary = std::env::var_os("GAC_TEST_CODEX").unwrap();
    let diagnosis = diagnose(Some(Path::new(&binary))).await;
    // No user data, raw responses, or local path in the evidence.
    eprintln!(
        "version: {:?}; status: {:?}",
        diagnosis.version, diagnosis.status
    );
    assert_eq!(diagnosis.status, DiagnosisStatus::ChatgptSession);
}

#[tokio::test]
async fn diagnostic_log_contains_only_operational_metadata() {
    use std::{
        io::{self, Write},
        sync::{Arc, Mutex},
    };
    struct Capture(Arc<Mutex<Vec<u8>>>);
    impl Write for Capture {
        fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
            self.0.lock().unwrap().write(buf)
        }
        fn flush(&mut self) -> io::Result<()> {
            Ok(())
        }
    }
    let output = Arc::new(Mutex::new(Vec::new()));
    let writer = output.clone();
    let subscriber = tracing_subscriber::fmt()
        .with_ansi(false)
        .without_time()
        .with_writer(move || Capture(writer.clone()))
        .finish();
    tracing::subscriber::set_global_default(subscriber).unwrap();
    let folder = tempdir().unwrap();
    let binary = fake_server(folder.path(), INIT, CHATGPT, CAPABILITIES);
    assert_eq!(
        diagnose(Some(&binary)).await.status,
        DiagnosisStatus::ChatgptSession
    );
    let log = String::from_utf8(output.lock().unwrap().clone()).unwrap();
    assert!(log.contains("Codex diagnostic finished"));
    assert!(log.contains("diagnostic_id="));
    assert!(!log.contains("fixture@example.invalid"));
    assert!(!log.contains("synthetic stderr credential"));
}

#[tokio::test]
async fn the_optional_reference_limit_can_only_lower_the_verified_capacity() {
    for (advertised, expected) in [
        ("1", Some(1)),
        ("2", None),
        ("3", None),
        ("0", None),
        ("-1", None),
        ("1.5", None),
        ("\"1\"", None),
        ("null", None),
    ] {
        let folder = tempdir().unwrap();
        let capabilities = format!(
            r#"{{"id":3,"result":{{"imageGeneration":true,"webSearch":true,"referenceLimit":{advertised}}}}}"#
        );
        let binary = fake_server(
            folder.path(),
            r#"{"id":1,"result":{"codexHome":"/fixture","platformFamily":"unix","platformOs":"macos","userAgent":"gameartcraft/0.174.0"}}"#,
            r#"{"id":2,"result":{"account":{"type":"chatgpt","email":null,"planType":"pro"},"requiresOpenaiAuth":true}}"#,
            &capabilities,
        );
        let diagnosis = diagnose(Some(&binary)).await;
        assert_eq!(
            diagnosis.status,
            DiagnosisStatus::ChatgptSession,
            "{advertised}"
        );
        assert_eq!(diagnosis.reference_limit, expected, "{advertised}");
    }
}
