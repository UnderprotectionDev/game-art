use crate::animations::ClipPlays;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

mod edge;
mod effect;
mod intent;
mod measure;
pub mod pixels;
mod request;
mod sheet;
mod variant;
pub use effect::*;
pub use intent::*;
pub(crate) use request::{INTENT, JOINED_PARTS, PICTURE_NAME, generated_effect};
pub use request::{JoinedParts, VfxRequest};

fn hex([red, green, blue]: [u8; 3]) -> String {
    format!("#{red:02X}{green:02X}{blue:02X}")
}
