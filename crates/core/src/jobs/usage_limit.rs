//! Account-wide submission gate. A provider observation is not a user
//! authorization: even a verified reopening only offers explicit continuation.
use super::{GenerationProvider, JobError, JobJournal};
use crate::storage::job_journal::{ParkedUsageLimit, UsageLimitSnapshot};
use serde::{Deserialize, Serialize};
use std::{
    sync::{Arc, Mutex, TryLockError},
    time::Duration,
};
use tokio_util::sync::CancellationToken;

#[derive(Clone, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(transparent)]
pub struct AccountScope(String);

impl AccountScope {
    pub(crate) fn from_digest(digest: [u8; 32]) -> Self {
        Self(digest.iter().map(|byte| format!("{byte:02x}")).collect())
    }

    pub(crate) fn from_hex(digest: String) -> Self {
        Self(digest)
    }

    pub(crate) fn as_str(&self) -> &str {
        &self.0
    }
}

impl std::fmt::Debug for AccountScope {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("AccountScope")
    }
}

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

impl UsageLimitSnapshot {
    fn select(&mut self, account: Option<&AccountScope>) {
        if self.account.as_ref() == account {
            return;
        }
        if let Some(owner) = self.account.take() {
            if let UsageLimitStatus::Blocked { resets_at } = self.status {
                self.parked.insert(
                    owner,
                    ParkedUsageLimit {
                        resets_at,
                        image_limit_id: self.image_limit_id.take(),
                    },
                );
                self.status = UsageLimitStatus::Blocked { resets_at: None };
            }
            self.image_limit_id = None;
            self.unversioned_scope = None;
            self.account = account.cloned();
        } else if self.image_limit_id.is_none() {
            self.account = account.cloned();
        }
        if let Some(account) = account
            && let Some(limit) = self.parked.remove(account)
        {
            self.status = UsageLimitStatus::Blocked {
                resets_at: limit.resets_at,
            };
            self.image_limit_id = limit.image_limit_id;
            self.unversioned_scope = None;
            self.account = Some(account.clone());
        }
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

    /// An unsettled recovery marker still reads as a block.
    pub(super) fn status(&self) -> Result<UsageLimitStatus, JobError> {
        let state = self.journal.usage_limit()?;
        Ok(if state.recovery.is_empty() {
            state.status
        } else {
            UsageLimitStatus::Blocked { resets_at: None }
        })
    }

    pub(super) fn ensure_allowed(
        &self,
        provider: Option<&dyn GenerationProvider>,
    ) -> Result<(), JobError> {
        let mut state = self.journal.usage_limit()?;
        if !state.recovery.is_empty() {
            return Err(JobError::JournalUnavailable);
        }
        if let Some(provider) = provider {
            state.select(provider.rate_limit_account().as_ref());
        }
        if state.status == UsageLimitStatus::Available {
            Ok(())
        } else {
            Err(JobError::UsageLimitReached)
        }
    }

    pub(super) fn observe(
        &self,
        account: Option<&AccountScope>,
        reading: RateLimitReading,
        image_limit_id: Option<String>,
    ) -> Result<(), JobError> {
        self.record_observation(account, Some(reading), image_limit_id)
    }

    fn record_observation(
        &self,
        account: Option<&AccountScope>,
        reading: Option<RateLimitReading>,
        image_limit_id: Option<String>,
    ) -> Result<(), JobError> {
        let exhausted = reading != Some(RateLimitReading::Available);
        self.journal.update_usage_limit(
            exhausted.then_some((account, image_limit_id.as_deref())),
            false,
            |state| {
                if let Some(account) = account
                    && state
                        .account
                        .as_ref()
                        .is_some_and(|active| active != account)
                {
                    if !exhausted {
                        return Ok(false);
                    }
                    let limit = state.parked.entry(account.clone()).or_default();
                    if let Some(RateLimitReading::Exhausted { resets_at }) = reading {
                        limit.resets_at = resets_at;
                    }
                    if image_limit_id.is_some() {
                        limit.image_limit_id.clone_from(&image_limit_id);
                    }
                    return Ok(true);
                }
                if !state.recovery.is_empty() && !exhausted {
                    return Ok(false);
                }
                state.select(account);
                if image_limit_id.is_some() && state.account.is_none() {
                    state.account = account.cloned();
                }
                if image_limit_id.is_some() {
                    state.image_limit_id.clone_from(&image_limit_id);
                }
                if let Some(reading) = reading {
                    Self::apply(&mut state.status, reading);
                } else if !state.status.requires_recheck() {
                    state.status = UsageLimitStatus::Blocked { resets_at: None };
                }
                Ok(true)
            },
        )?;
        Ok(())
    }

    pub(super) fn diagnose(
        &self,
        account: Option<&AccountScope>,
        reading: Option<RateLimitReading>,
    ) -> Result<(), JobError> {
        let exhaustion = match reading {
            Some(RateLimitReading::Exhausted { resets_at }) => Some(resets_at),
            _ => None,
        };
        self.journal
            .update_usage_limit(exhaustion.map(|_| (account, None)), false, |state| {
                let previous = (state.account.clone(), state.status);
                state.select(account);
                if let Some(resets_at) = exhaustion {
                    state.status = UsageLimitStatus::Blocked { resets_at };
                }
                Ok(previous != (state.account.clone(), state.status))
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

    pub(super) fn terminal_limit(&self, account: Option<&AccountScope>) -> Result<(), JobError> {
        self.record_observation(account, None, None)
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
        let account = provider.rate_limit_account();
        let mut before = self.journal.usage_limit()?;
        before.select(account.as_ref());
        let owned = before.account.is_some() && before.account == account;
        let scope = before
            .image_limit_id
            .clone()
            .or_else(|| provider.rate_limit_scope());
        let (reading, mut verified_scope) =
            Self::read_scope(provider, cancellation, scope.as_deref(), owned)?;
        if let Some(scope) = before.unversioned_scope.as_deref() {
            if let RateLimitReading::Exhausted { resets_at } = reading {
                return Ok(UsageLimitStatus::Blocked { resets_at });
            }
            let other = Self::read_scope(provider, cancellation, Some(scope), owned);
            if let Some(scope) = verified_scope {
                provider.restore_rate_limit_scope(Some(scope));
            }
            let (other, other_scope) = other?;
            if let RateLimitReading::Exhausted { resets_at } = other {
                return Ok(UsageLimitStatus::Blocked { resets_at });
            }
            verified_scope = verified_scope.or(other_scope);
        }
        let exhausted = matches!(reading, RateLimitReading::Exhausted { .. });
        self.journal.update_usage_limit(
            exhausted.then_some((before.account.as_ref(), verified_scope)),
            !exhausted,
            |state| {
                let unchanged = state.epoch == before.epoch && state.recovery == before.recovery;
                if exhausted
                    && !unchanged
                    && let Some(account) = account.as_ref()
                    && state.account.as_ref().is_some_and(|owner| owner != account)
                {
                    let RateLimitReading::Exhausted { resets_at } = reading else {
                        unreachable!()
                    };
                    let limit = state.parked.entry(account.clone()).or_default();
                    limit.resets_at = resets_at;
                    if let Some(scope) = verified_scope {
                        limit.image_limit_id = Some(scope.to_owned());
                    }
                    return Ok(true);
                }
                state.select(account.as_ref());
                if !state.recovery.is_empty() {
                    state.status = UsageLimitStatus::Blocked { resets_at: None };
                }
                if unchanged || exhausted {
                    Self::apply(&mut state.status, reading);
                    if !exhausted && !owned {
                        state.account = account.clone();
                        state.image_limit_id = verified_scope.map(str::to_owned);
                    }
                    return Ok(true);
                }
                Ok(false)
            },
        )
    }

    fn read_scope<'a>(
        provider: &dyn GenerationProvider,
        cancellation: &CancellationToken,
        scope: Option<&'a str>,
        owned: bool,
    ) -> Result<(RateLimitReading, Option<&'a str>), JobError> {
        if let Some(scope) = scope {
            provider.restore_rate_limit_scope(Some(scope));
        }
        if let Some(reading) = provider.read_rate_limits_with_cancellation(cancellation) {
            return Ok((reading, scope));
        }
        if owned || scope.is_none() || cancellation.is_cancelled() {
            return Err(JobError::RateLimitUnavailable);
        }
        provider.restore_rate_limit_scope(None);
        provider
            .read_rate_limits_with_cancellation(cancellation)
            .map(|reading| (reading, None))
            .ok_or(JobError::RateLimitUnavailable)
    }

    pub(super) fn can_submit(
        &self,
        provider: &dyn GenerationProvider,
        cancellation: &CancellationToken,
    ) -> bool {
        self.ensure_allowed(Some(provider)).is_ok()
            && matches!(
                self.recheck_with_cancellation(provider, cancellation),
                Ok(UsageLimitStatus::Available) | Err(JobError::RateLimitUnavailable)
            )
            && !cancellation.is_cancelled()
            && self.ensure_allowed(Some(provider)).is_ok()
    }

    pub(super) fn continue_after_limit(&self) -> Result<UsageLimitStatus, JobError> {
        self.journal.update_usage_limit(None, false, |state| {
            if !state.recovery.is_empty() {
                return Err(JobError::UsageLimitReached);
            }
            match state.status {
                UsageLimitStatus::Available => Ok(false),
                UsageLimitStatus::AwaitingContinuation => {
                    state.status = UsageLimitStatus::Available;
                    Ok(true)
                }
                UsageLimitStatus::Blocked { .. } => Err(JobError::UsageLimitReached),
            }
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
        jobs.gate.observe(None, blocked, Some("B".into())).unwrap();
        let marker = path.with_added_extension("usage-limit");
        std::fs::write(
            marker,
            serde_json::json!({"id":uuid::Uuid::new_v4(),"image_limit_id":"A","base_epoch":null})
                .to_string(),
        )
        .unwrap();
        let before = jobs.journal.usage_limit().unwrap();
        jobs.diagnose_usage_limit(None, Some(blocked)).unwrap();
        assert_eq!(
            jobs.journal.usage_limit().unwrap().recovery,
            before.recovery
        );
        jobs.diagnose_usage_limit(
            None,
            Some(RateLimitReading::Exhausted { resets_at: Some(1) }),
        )
        .unwrap();
        let after = jobs.journal.usage_limit().unwrap();
        assert_eq!(after.image_limit_id.as_deref(), Some("B"));
        assert_eq!(after.unversioned_scope.as_deref(), Some("A"));
        assert_ne!(before.recovery, after.recovery);
        assert!(jobs.ensure_submission_allowed().is_err());
    }
}
