//! Decode the documented App-server account quota metadata only. The legacy
//! single-bucket payload is the Codex plan view; unrelated model buckets are
//! not evidence that this generation path is blocked.
use crate::jobs::RateLimitReading;
use serde::{Deserialize, Serialize};
use serde_json::Value;

/// Read-only display metadata. The job gate still owns submission decisions.
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UsageWindow {
    pub used_percent: u64,
    pub window_duration_mins: Option<u64>,
    pub resets_at: Option<i64>,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
pub struct UsageWindows {
    pub primary: Option<UsageWindow>,
    pub secondary: Option<UsageWindow>,
}

fn display_window(value: &Value) -> Option<UsageWindow> {
    Some(UsageWindow {
        used_percent: value["usedPercent"].as_u64().filter(|v| *v <= 100)?,
        window_duration_mins: value["windowDurationMins"]
            .as_u64()
            .filter(|v| (1..=525600).contains(v)),
        resets_at: reset(value),
    })
}

fn codex_quota(result: &Value) -> Option<&Value> {
    let quota = result["rateLimitsByLimitId"]
        .get("codex")
        .unwrap_or(&result["rateLimits"]);
    (quota.is_object() && quota["limitId"].as_str().is_none_or(|id| id == "codex")).then_some(quota)
}

pub(super) fn windows(result: &Value) -> Option<UsageWindows> {
    let quota = codex_quota(result)?;
    let primary = display_window(&quota["primary"]);
    let secondary = display_window(&quota["secondary"]);
    (primary.is_some() || secondary.is_some()).then_some(UsageWindows { primary, secondary })
}

pub(super) fn merge_update(windows: &mut Option<UsageWindows>, params: &Value) {
    let quota = &params["rateLimits"];
    if quota["limitId"].as_str().is_some_and(|id| id != "codex") {
        return;
    }
    for (field, select) in [
        (
            "primary",
            (|w: &mut UsageWindows| &mut w.primary)
                as fn(&mut UsageWindows) -> &mut Option<UsageWindow>,
        ),
        (
            "secondary",
            (|w: &mut UsageWindows| &mut w.secondary)
                as fn(&mut UsageWindows) -> &mut Option<UsageWindow>,
        ),
    ] {
        if let Some(window) = display_window(&quota[field]) {
            *select(windows.get_or_insert_with(UsageWindows::default)) = Some(window);
        }
    }
}

pub(super) fn read(result: &Value, image_limit_id: Option<&str>) -> Option<RateLimitReading> {
    let by_id = &result["rateLimitsByLimitId"];
    let mut reading = codex_quota(result)
        .and_then(|quota| snapshot(quota, false, result["ordinaryUsageAllowed"] == true));
    if let Some(id) = image_limit_id.filter(|id| *id != "codex") {
        let image = by_id
            .get(id)
            .and_then(|value| snapshot(value, false, false));
        reading = match (reading, image) {
            (
                Some(RateLimitReading::Exhausted { resets_at }),
                Some(RateLimitReading::Exhausted {
                    resets_at: image_reset,
                }),
            ) => Some(RateLimitReading::Exhausted {
                resets_at: resets_at.zip(image_reset).map(|(a, b)| a.max(b)),
            }),
            (Some(blocked @ RateLimitReading::Exhausted { .. }), _)
            | (_, Some(blocked @ RateLimitReading::Exhausted { .. })) => Some(blocked),
            (Some(RateLimitReading::Available), Some(RateLimitReading::Available)) => {
                Some(RateLimitReading::Available)
            }
            _ => None,
        };
    }
    reading
}

pub(super) fn update(params: &Value, image_limit_id: Option<&str>) -> Option<RateLimitReading> {
    let quota = &params["rateLimits"];
    let id = quota["limitId"].as_str();
    if id.is_some_and(|id| id != "codex" && Some(id) != image_limit_id) {
        return None;
    }
    // The protocol describes notifications as sparse. Positive exhaustion is
    // actionable, but omitted windows must not be interpreted as reopening.
    snapshot(quota, true, false)
}

fn snapshot(value: &Value, sparse: bool, ordinary_usage_allowed: bool) -> Option<RateLimitReading> {
    if !value.is_object() {
        return None;
    }
    let mut exhausted = Vec::new();
    let mut valid_window = false;
    let mut malformed_window = false;
    for field in ["primary", "secondary"] {
        let window = &value[field];
        if window.is_null() {
            continue;
        }
        let Some(percent) = window["usedPercent"]
            .as_i64()
            .filter(|percent| *percent >= 0)
        else {
            malformed_window = true;
            continue;
        };
        valid_window = true;
        if percent >= 100 {
            exhausted.push(reset(window));
        }
    }
    if (matches!(
        value["rateLimitReachedType"].as_str(),
        Some(
            "rate_limit_reached"
                | "workspace_owner_credits_depleted"
                | "workspace_member_credits_depleted"
                | "workspace_owner_usage_limit_reached"
                | "workspace_member_usage_limit_reached"
        )
    ) || value["spendControlReached"] == true)
        && exhausted.is_empty()
    {
        exhausted.push(reset(&value["individualLimit"]));
    }
    if !exhausted.is_empty() {
        return Some(RateLimitReading::Exhausted {
            resets_at: exhausted
                .into_iter()
                .collect::<Option<Vec<_>>>()
                .and_then(|resets| resets.into_iter().max()),
        });
    }
    (!sparse
        && !malformed_window
        && (valid_window || value["spendControlReached"] == false || ordinary_usage_allowed)
        && value["rateLimitReachedType"].is_null()
        && value["spendControlReached"] != true)
        .then_some(RateLimitReading::Available)
}

pub(super) fn reset(value: &Value) -> Option<i64> {
    // Unix epoch seconds, not a relative delay. Reject invalid or unrenderable
    // timestamps rather than synthesizing a countdown.
    value["resetsAt"]
        .as_i64()
        .filter(|seconds| (1..=253_402_300_799).contains(seconds))
}
