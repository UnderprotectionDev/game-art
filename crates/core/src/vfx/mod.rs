use crate::animations::ClipPlays;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

mod effect;
mod intent;
mod request;
pub use effect::*;
pub use intent::*;
