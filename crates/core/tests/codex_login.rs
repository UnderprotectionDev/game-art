#![cfg(unix)]

use gameartcraft_core::generation::providers::codex::login::{Login, LoginStatus};
use std::{fs, os::unix::fs::symlink, path::Path, time::Duration};
use tempfile::tempdir;

const AUTH_URL: &str = "https://auth.openai.com/oauth/authorize?state=fixture";

fn fake_provider(folder: &Path, auth_url: &str, after_start: &str) -> std::path::PathBuf {
    let binary = folder.join("codex");
    fs::write(
        binary.with_extension("body"),
        format!(
            r#"if [ "$1" = "--version" ]; then echo 'codex-cli 0.174.0'; exit; fi
read -r line
echo '{{"id":1,"result":{{"codexHome":"/fixture","platformFamily":"unix","platformOs":"macos","userAgent":"fixture"}}}}'
read -r line
read -r line
echo '{{"id":2,"result":{{"account":null,"requiresOpenaiAuth":true}}}}'
read -r line
case "$line" in *'"method":"account/login/start"'*'"type":"chatgpt"'*) ;; *) exit 1;; esac
echo '{{"id":3,"result":{{"type":"chatgpt","loginId":"fixture-login","authUrl":"{auth_url}"}}}}'
{after_start}
read -r line
"#
        ),
    ).unwrap();
    // Avoid Linux ETXTBSY when concurrent tests inherit writable descriptors.
    symlink(
        Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/codex-script"),
        &binary,
    )
    .unwrap();
    binary
}

fn terminal(login: &Login) -> LoginStatus {
    for _ in 0..200 {
        let status = login.status();
        if status != LoginStatus::Pending {
            return status;
        }
        std::thread::sleep(Duration::from_millis(10));
    }
    panic!("login did not reach a terminal state");
}

#[test]
fn browser_login_completes_only_after_chatgpt_account_recheck() {
    let folder = tempdir().unwrap();
    let binary = fake_provider(
        folder.path(),
        AUTH_URL,
        r#"
echo '{"method":"account/login/completed","params":{"loginId":"fixture-login","success":true,"error":null}}'
read -r line
case "$line" in *'"method":"account/read"'*) ;; *) exit 2;; esac
echo '{"id":4,"result":{"account":{"type":"chatgpt","email":null,"planType":"pro"},"requiresOpenaiAuth":true}}'
"#,
    );
    let login = Login::default();
    let started = login.start(Some(&binary));
    assert_eq!(started.auth_url.as_deref(), Some(AUTH_URL));
    assert_eq!(terminal(&login), LoginStatus::Completed);
}

#[test]
fn cancellation_is_confirmed_by_the_matching_provider_login() {
    let folder = tempdir().unwrap();
    let binary = fake_provider(
        folder.path(),
        AUTH_URL,
        r#"
read -r line
case "$line" in *'"loginId":"fixture-login"'*'"method":"account/login/cancel"'*|*'"method":"account/login/cancel"'*'"loginId":"fixture-login"'*) ;; *) exit 3;; esac
echo '{"id":4,"result":{"status":"canceled"}}'
"#,
    );
    let login = Login::default();
    assert_eq!(login.start(Some(&binary)).status, LoginStatus::Pending);
    let duplicate = login.start(Some(&binary));
    assert_eq!(duplicate.status, LoginStatus::Pending);
    assert!(duplicate.auth_url.is_none());
    login.cancel();
    assert_eq!(terminal(&login), LoginStatus::Cancelled);
}

#[test]
fn successful_notification_does_not_accept_an_api_key_session() {
    let folder = tempdir().unwrap();
    let binary = fake_provider(
        folder.path(),
        AUTH_URL,
        r#"
echo '{"method":"account/login/completed","params":{"loginId":"fixture-login","success":true}}'
read -r line
echo '{"id":4,"result":{"account":{"type":"apiKey"},"requiresOpenaiAuth":true}}'
"#,
    );
    let login = Login::default();
    assert!(login.start(Some(&binary)).auth_url.is_some());
    assert_eq!(terminal(&login), LoginStatus::Failed);
}

#[test]
fn unrelated_completion_does_not_finish_this_attempt() {
    let folder = tempdir().unwrap();
    let binary = fake_provider(
        folder.path(),
        AUTH_URL,
        r#"
echo '{"method":"account/login/completed","params":{"loginId":"other-login","success":true}}'
read -r line
case "$line" in *'"method":"account/login/cancel"'*) ;; *) exit 3;; esac
echo '{"id":4,"result":{"status":"canceled"}}'
"#,
    );
    let login = Login::default();
    assert!(login.start(Some(&binary)).auth_url.is_some());
    std::thread::sleep(Duration::from_millis(100));
    assert_eq!(login.status(), LoginStatus::Pending);
    login.cancel();
    assert_eq!(terminal(&login), LoginStatus::Cancelled);
}

#[test]
fn rejects_untrusted_browser_url() {
    let folder = tempdir().unwrap();
    let binary = fake_provider(
        folder.path(),
        "https://auth.openai.com.evil.invalid/oauth/authorize?state=fixture",
        r#"read -r line
echo '{"id":4,"result":{"status":"canceled"}}'"#,
    );
    let login = Login::default();
    assert!(login.start(Some(&binary)).auth_url.is_none());
    assert_eq!(terminal(&login), LoginStatus::Failed);
}

#[test]
fn shared_login_contract_round_trips() {
    let examples = include_str!("../../../packages/contracts/tests/fixtures/codex-login.json");
    let states: Vec<LoginStatus> = serde_json::from_str(examples).unwrap();
    assert_eq!(
        states,
        [
            LoginStatus::Idle,
            LoginStatus::Pending,
            LoginStatus::Completed,
            LoginStatus::Cancelled,
            LoginStatus::Failed
        ]
    );
    assert_eq!(
        serde_json::to_value(states).unwrap(),
        serde_json::from_str::<serde_json::Value>(examples).unwrap()
    );
}
