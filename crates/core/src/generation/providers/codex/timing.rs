//! Monotonic turn policy, independent of the process and protocol. An explicit
//! instant is the clock seam; duplicate artifacts never reset a deadline.
use crate::jobs::JobError;
use std::time::Duration;
use tokio::time::Instant;

#[derive(Clone, Copy)]
pub struct ProviderTiming {
    turn: Duration,
    grace: Duration,
    interrupt: Duration,
    shutdown: Duration,
}

impl Default for ProviderTiming {
    fn default() -> Self {
        Self {
            turn: Duration::from_secs(600),
            grace: Duration::from_secs(5),
            interrupt: Duration::from_secs(5),
            shutdown: Duration::from_secs(5),
        }
    }
}

impl ProviderTiming {
    pub const VERSION: u32 = 1;
    pub fn new(
        turn: Duration,
        grace: Duration,
        interrupt: Duration,
        shutdown: Duration,
    ) -> Result<Self, JobError> {
        if [turn, grace, interrupt, shutdown]
            .iter()
            .any(|duration| duration.is_zero() || *duration > Duration::from_secs(24 * 60 * 60))
        {
            return Err(JobError::InvalidRequest);
        }
        Ok(Self {
            turn,
            grace,
            interrupt,
            shutdown,
        })
    }

    pub(super) fn begin_shutdown(self, now: Instant) -> TurnBudget {
        TurnBudget {
            timing: self,
            deadline: now + self.shutdown,
            phase: Phase::Shutdown,
        }
    }

    pub fn begin(self, now: Instant) -> TurnBudget {
        TurnBudget {
            timing: self,
            deadline: now + self.turn,
            phase: Phase::Generating,
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Phase {
    Generating,
    Grace,
    Interrupted,
    Shutdown,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CleanupAction {
    Wait,
    Interrupt,
    Shutdown,
    KillOwnedProcess,
}

/// The provider owns one turn. This policy neither spawns nor resubmits it.
pub struct TurnBudget {
    timing: ProviderTiming,
    deadline: Instant,
    phase: Phase,
}

impl TurnBudget {
    pub fn deadline(&self) -> Instant {
        self.deadline
    }
    pub fn interrupt_sent(&self) -> bool {
        matches!(self.phase, Phase::Interrupted | Phase::Shutdown)
    }
    pub fn verified(&mut self, now: Instant) {
        if self.phase == Phase::Generating {
            self.phase = Phase::Grace;
            self.deadline = now + self.timing.grace;
        }
    }
    /// Cancellation and timeout enter the same one-interrupt cleanup path.
    pub fn advance(&mut self, now: Instant, cancelled: bool) -> CleanupAction {
        match self.phase {
            Phase::Generating | Phase::Grace if cancelled || now >= self.deadline => {
                self.phase = Phase::Interrupted;
                self.deadline = now + self.timing.interrupt;
                CleanupAction::Interrupt
            }
            Phase::Interrupted if now >= self.deadline => {
                self.phase = Phase::Shutdown;
                self.deadline = now + self.timing.shutdown;
                CleanupAction::Shutdown
            }
            Phase::Shutdown if now >= self.deadline => CleanupAction::KillOwnedProcess,
            _ => CleanupAction::Wait,
        }
    }
}
