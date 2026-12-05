//! Account-wide submission gate. A provider observation is not a user
//! authorization: even a verified reopening only offers explicit continuation.
use super::{GenerationProvider, JobError};
use serde::{Deserialize, Serialize};
use std::sync::Mutex;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RateLimitReading {
    Available,
    Exhausted { resets_at: Option<i64> },
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(
    tag = "state",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum UsageLimitStatus {
    #[default]
    Available,
    Blocked {
        resets_at: Option<i64>,
    },
    AwaitingContinuation,
}

#[derive(Default)]
pub(super) struct UsageLimitGate {
    state: Mutex<(UsageLimitStatus, u64)>,
    reads: Mutex<()>,
}

impl UsageLimitGate {
    pub(super) fn status(&self) -> UsageLimitStatus {
        self.state.lock().unwrap().0
    }

    pub(super) fn ensure_allowed(&self) -> Result<(), JobError> {
        if self.status() == UsageLimitStatus::Available {
            Ok(())
        } else {
            Err(JobError::UsageLimitReached)
        }
    }

    pub(super) fn observe(&self, reading: RateLimitReading) {
        let mut state = self.state.lock().unwrap();
        Self::apply(&mut state.0, reading);
        state.1 = state.1.wrapping_add(1);
    }

    fn apply(status: &mut UsageLimitStatus, reading: RateLimitReading) {
        match reading {
            RateLimitReading::Exhausted { resets_at } => {
                *status = UsageLimitStatus::Blocked { resets_at };
            }
            RateLimitReading::Available if matches!(status, UsageLimitStatus::Blocked { .. }) => {
                *status = UsageLimitStatus::AwaitingContinuation;
            }
            RateLimitReading::Available => {}
        }
    }

    pub(super) fn terminal_limit(&self) {
        let mut state = self.state.lock().unwrap();
        // A preceding update may have supplied the real reset timestamp.
        if !matches!(state.0, UsageLimitStatus::Blocked { .. }) {
            state.0 = UsageLimitStatus::Blocked { resets_at: None };
        }
        state.1 = state.1.wrapping_add(1);
    }

    pub(super) fn recheck(
        &self,
        provider: &dyn GenerationProvider,
    ) -> Result<UsageLimitStatus, JobError> {
        // Provider I/O must not hold the status lock: candidate previews and
        // the queue stay responsive, and an update during a read wins over a
        // stale reopening response.
        let _read = self.reads.lock().unwrap();
        let epoch = self.state.lock().unwrap().1;
        let reading = provider
            .read_rate_limits()
            .ok_or(JobError::RateLimitUnavailable)?;
        let mut state = self.state.lock().unwrap();
        if state.1 == epoch {
            Self::apply(&mut state.0, reading);
            state.1 = state.1.wrapping_add(1);
        } else if matches!(reading, RateLimitReading::Exhausted { .. }) {
            // Do not ignore positive exhaustion merely because another event
            // arrived during the metadata read.
            Self::apply(&mut state.0, reading);
            state.1 = state.1.wrapping_add(1);
        }
        Ok(state.0)
    }

    pub(super) fn preflight(&self, provider: &dyn GenerationProvider) -> Result<(), JobError> {
        self.ensure_allowed()?;
        // Missing quota information is neither quota exhaustion nor proof of
        // reopening. In an unblocked connection it does not prevent local work.
        let _ = self.recheck(provider);
        self.ensure_allowed()
    }

    pub(super) fn continue_with(
        &self,
        enqueue: impl FnOnce() -> Result<(), JobError>,
    ) -> Result<UsageLimitStatus, JobError> {
        let mut state = self.state.lock().unwrap();
        if state.0 != UsageLimitStatus::AwaitingContinuation {
            return Err(JobError::UsageLimitReached);
        }
        enqueue()?;
        state.0 = UsageLimitStatus::Available;
        state.1 = state.1.wrapping_add(1);
        Ok(state.0)
    }
}
