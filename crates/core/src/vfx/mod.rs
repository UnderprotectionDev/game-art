use crate::animations::ClipPlays;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

mod effect;
mod intent;
mod request;
mod sheet;
pub use effect::*;
pub use intent::*;
pub(crate) use request::{GeneratedEffect, INTENT, JOINED_PARTS, PICTURE_NAME, generated_effect};
pub use request::{JoinedParts, VfxRequest};
