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

struct GateState {
    status: UsageLimitStatus,
    epoch: u64,
    image_limit_id: Option<String>,
}

pub(super) struct UsageLimitGate {
    state: Mutex<GateState>,
    reads: Mutex<()>,
    journal: Arc<JobJournal>,
}

impl UsageLimitGate {
    pub(super) fn new(journal: Arc<JobJournal>) -> Result<Self, JobError> {
        let (status, image_limit_id) = journal.usage_limit()?;
        Ok(Self {
            state: Mutex::new(GateState {
                status,
                epoch: 0,
                image_limit_id,
            }),
            reads: Mutex::new(()),
            journal,
        })
    }
    fn persist(&self, state: &mut GateState) -> Result<(), JobError> {
        if let Err(error) = self
            .journal
            .save_usage_limit(state.status, state.image_limit_id.as_deref())
        {
            state.status = UsageLimitStatus::Blocked { resets_at: None };
            return Err(error);
        }
        Ok(())
    }

    pub(super) fn status(&self) -> UsageLimitStatus {
        self.state.lock().unwrap().status
    }

    pub(super) fn ensure_allowed(&self) -> Result<(), JobError> {
        if self.status() == UsageLimitStatus::Available {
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
        let mut state = self.state.lock().unwrap();
        if image_limit_id.is_some() {
            state.image_limit_id = image_limit_id;
        }
        Self::apply(&mut state.status, reading);
        state.epoch = state.epoch.wrapping_add(1);
        self.persist(&mut state)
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
        let mut state = self.state.lock().unwrap();
        // A preceding update may have supplied the real reset timestamp.
        if !matches!(state.status, UsageLimitStatus::Blocked { .. }) {
            state.status = UsageLimitStatus::Blocked { resets_at: None };
        }
        state.epoch = state.epoch.wrapping_add(1);
        self.persist(&mut state)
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
        let (epoch, image_limit_id) = {
            let state = self.state.lock().unwrap();
            (state.epoch, state.image_limit_id.clone())
        };
        provider.restore_rate_limit_scope(image_limit_id.as_deref());
        let reading = provider
            .read_rate_limits_with_cancellation(cancellation)
            .ok_or(JobError::RateLimitUnavailable)?;
        let mut state = self.state.lock().unwrap();
        if state.epoch == epoch {
            Self::apply(&mut state.status, reading);
            state.epoch = state.epoch.wrapping_add(1);
        } else if matches!(reading, RateLimitReading::Exhausted { .. }) {
            // Do not ignore positive exhaustion merely because another event
            // arrived during the metadata read.
            Self::apply(&mut state.status, reading);
            state.epoch = state.epoch.wrapping_add(1);
        }
        self.persist(&mut state)?;
        Ok(state.status)
    }

    pub(super) fn preflight(
        &self,
        provider: &dyn GenerationProvider,
        cancellation: &CancellationToken,
    ) -> Result<(), JobError> {
        self.ensure_allowed()?;
        // Missing quota information is neither quota exhaustion nor proof of
        // reopening. In an unblocked connection it does not prevent local work.
        if let Err(JobError::JournalUnavailable) =
            self.recheck_with_cancellation(provider, cancellation)
        {
            return Err(JobError::JournalUnavailable);
        }
        if cancellation.is_cancelled() {
            return Err(JobError::ProjectRequired);
        }
        self.ensure_allowed()
    }

    pub(super) fn continue_with(
        &self,
        enqueue: impl FnOnce() -> Result<(), JobError>,
    ) -> Result<UsageLimitStatus, JobError> {
        let mut state = self.state.lock().unwrap();
        if state.status != UsageLimitStatus::AwaitingContinuation {
            return Err(JobError::UsageLimitReached);
        }
        enqueue()?;
        state.status = UsageLimitStatus::Available;
        self.persist(&mut state)?;
        state.epoch = state.epoch.wrapping_add(1);
        Ok(state.status)
    }
}
