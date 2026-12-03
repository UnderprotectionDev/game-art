use napi_derive::napi;

#[napi]
pub fn core_version() -> String {
    gameartcraft_core::version().to_owned()
}
