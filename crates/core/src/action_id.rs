use std::str::FromStr;

use uuid::{NonNilUuid, Uuid};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct ActionId(NonNilUuid);

impl ActionId {
    pub fn new() -> Self {
        Self(NonNilUuid::new_v4())
    }

    pub(crate) fn get(self) -> Uuid {
        self.0.get()
    }
}

impl Default for ActionId {
    fn default() -> Self {
        Self::new()
    }
}

impl FromStr for ActionId {
    type Err = uuid::Error;

    fn from_str(value: &str) -> Result<Self, Self::Err> {
        Ok(Self(NonNilUuid::try_from(Uuid::parse_str(value)?)?))
    }
}
