//! Account-wide submission gate. A provider observation is not a user
//! authorization: even a verified reopening only offers explicit continuation.
use super::{GenerationProvider, JobError, JobJournal};
use serde::{Deserialize, Serialize};
use std::{
    sync::{Arc, Mutex, TryLockError},
    time::Duration,
};
use tokio_util::sync::CancellationToken;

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

impl UsageLimitStatus {
    pub(crate) fn requires_recheck(self) -> bool {
        matches!(self, Self::Blocked { .. })
    }
}

pub(super) struct UsageLimitGate {
    reads: Mutex<()>,
    journal: Arc<JobJournal>,
}

impl UsageLimitGate {
    pub(super) fn new(journal: Arc<JobJournal>) -> Self {
        Self {
            reads: Mutex::new(()),
            journal,
        }
    }

    fn current(&self) -> Result<UsageLimitStatus, JobError> {
        let state = self.journal.usage_limit()?;
        if !state.recovery.is_empty() {
            return Err(JobError::JournalUnavailable);
        }
        Ok(state.status)
    }

    /// An unsettled recovery marker still reads as a block.
    pub(super) fn status(&self) -> Result<UsageLimitStatus, JobError> {
        let state = self.journal.usage_limit()?;
        Ok(if state.recovery.is_empty() {
            state.status
        } else {
            UsageLimitStatus::Blocked { resets_at: None }
        })
    }

    pub(super) fn ensure_allowed(&self) -> Result<(), JobError> {
        if self.current()? == UsageLimitStatus::Available {
            Ok(())
        } else {
            Err(JobError::UsageLimitReached)
        }
    }

    pub(super) fn observe(
        &self,
        reading: RateLimitReading,
        image_limit_id: Option<String>,
    ) -> Result<(), JobError> {
        self.journal
            .update_usage_limit(image_limit_id.as_deref(), false, |state| {
                if !state.recovery.is_empty() && reading == RateLimitReading::Available {
                    return Ok(false);
                }
                if image_limit_id.is_some() {
                    state.image_limit_id.clone_from(&image_limit_id);
                }
                Self::apply(&mut state.status, reading);
                Ok(true)
            })?;
        Ok(())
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

    pub(super) fn terminal_limit(&self) -> Result<(), JobError> {
        self.journal.update_usage_limit(None, false, |state| {
            if !matches!(state.status, UsageLimitStatus::Blocked { .. }) {
                state.status = UsageLimitStatus::Blocked { resets_at: None };
            }
            Ok(true)
        })?;
        Ok(())
    }

    pub(super) fn recheck(
        &self,
        provider: &dyn GenerationProvider,
    ) -> Result<UsageLimitStatus, JobError> {
        self.recheck_with_cancellation(provider, &CancellationToken::new())
    }

    fn recheck_with_cancellation(
        &self,
        provider: &dyn GenerationProvider,
        cancellation: &CancellationToken,
    ) -> Result<UsageLimitStatus, JobError> {
        // Provider I/O must not hold the status lock: candidate previews and
        // the queue stay responsive, and an update during a read wins over a
        // stale reopening response.
        let _read = loop {
            if cancellation.is_cancelled() {
                return Err(JobError::ProjectRequired);
            }
            match self.reads.try_lock() {
                Ok(read) => break read,
                Err(TryLockError::WouldBlock) => std::thread::sleep(Duration::from_millis(5)),
                Err(TryLockError::Poisoned(_)) => return Err(JobError::RateLimitUnavailable),
            }
        };
        let before = self.journal.usage_limit()?;
        provider.restore_rate_limit_scope(before.image_limit_id.as_deref());
        let reading = provider
            .read_rate_limits_with_cancellation(cancellation)
            .ok_or(JobError::RateLimitUnavailable)?;
        if let Some(scope) = before.unversioned_scope.as_deref() {
            if let RateLimitReading::Exhausted { resets_at } = reading {
                return Ok(UsageLimitStatus::Blocked { resets_at });
            }
            provider.restore_rate_limit_scope(Some(scope));
            let other = provider.read_rate_limits_with_cancellation(cancellation);
            provider.restore_rate_limit_scope(before.image_limit_id.as_deref());
            if let RateLimitReading::Exhausted { resets_at } =
                other.ok_or(JobError::RateLimitUnavailable)?
            {
                return Ok(UsageLimitStatus::Blocked { resets_at });
            }
        }
        self.journal
            .update_usage_limit(None, reading == RateLimitReading::Available, |state| {
                if !state.recovery.is_empty() {
                    state.status = UsageLimitStatus::Blocked { resets_at: None };
                }
                if (state.epoch == before.epoch && state.recovery == before.recovery)
                    || matches!(reading, RateLimitReading::Exhausted { .. })
                {
                    Self::apply(&mut state.status, reading);
                    return Ok(true);
                }
                Ok(false)
            })
    }

    pub(super) fn can_submit(
        &self,
        provider: &dyn GenerationProvider,
        cancellation: &CancellationToken,
    ) -> bool {
        self.ensure_allowed().is_ok()
            && matches!(
                self.recheck_with_cancellation(provider, cancellation),
                Ok(UsageLimitStatus::Available) | Err(JobError::RateLimitUnavailable)
            )
            && !cancellation.is_cancelled()
            && self.ensure_allowed().is_ok()
    }

    pub(super) fn continue_after_limit(&self) -> Result<UsageLimitStatus, JobError> {
        self.journal.update_usage_limit(None, false, |state| {
            if !state.recovery.is_empty() || state.status != UsageLimitStatus::AwaitingContinuation
            {
                return Err(JobError::UsageLimitReached);
            }
            state.status = UsageLimitStatus::Available;
            Ok(true)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn diagnostic_exhaustion_preserves_conflicting_recovery_scope() {
        let root = tempfile::tempdir().unwrap();
        let path = root.path().join("jobs.sqlite3");
        let jobs = super::super::Jobs::new(&path).unwrap();
        let blocked = RateLimitReading::Exhausted { resets_at: None };
        jobs.gate.observe(blocked, Some("B".into())).unwrap();
        let marker = path.with_added_extension("usage-limit");
        std::fs::write(
            marker,
            serde_json::json!({"id":uuid::Uuid::new_v4(),"image_limit_id":"A","base_epoch":null})
                .to_string(),
        )
        .unwrap();
        let before = jobs.journal.usage_limit().unwrap();
        jobs.observe_diagnostic_limit(blocked).unwrap();
        let after = jobs.journal.usage_limit().unwrap();
        assert_eq!(after.image_limit_id.as_deref(), Some("B"));
        assert_eq!(after.unversioned_scope.as_deref(), Some("A"));
        assert_ne!(before.recovery, after.recovery);
        assert!(jobs.ensure_submission_allowed().is_err());
    }
}
