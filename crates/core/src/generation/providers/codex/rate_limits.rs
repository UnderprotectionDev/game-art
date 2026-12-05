//! Decode the documented App-server account quota metadata only. The legacy
//! single-bucket payload is the Codex plan view; unrelated model buckets are
//! not evidence that this generation path is blocked.
use crate::jobs::RateLimitReading;
use serde_json::Value;

pub(super) fn read(result: &Value, image_limit_id: Option<&str>) -> Option<RateLimitReading> {
    let by_id = &result["rateLimitsByLimitId"];
    let codex = by_id.get("codex").unwrap_or(&result["rateLimits"]);
    let mut reading = snapshot(codex, false);
    if let Some(id) = image_limit_id.filter(|id| *id != "codex") {
        let image = by_id.get(id).and_then(|value| snapshot(value, false));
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
    snapshot(quota, true)
}

fn snapshot(value: &Value, sparse: bool) -> Option<RateLimitReading> {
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
        && valid_window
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
