use gameartcraft_core::ui_kits::{
    DrawNineSliceInput, NineSliceDrawing, NineSliceError, NineSliceMargins, NineSliceMarginsInput,
    SaveNineSliceInput,
};
use serde::{Serialize, de::DeserializeOwned};
use serde_json::{Value, json};

fn round_trips<T: Serialize + DeserializeOwned>(example: &Value) {
    let parsed: T = serde_json::from_value(example.clone()).unwrap();
    assert_eq!(serde_json::to_value(parsed).unwrap(), *example);
}

fn fixture() -> Value {
    serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/nine-slice.json"
    ))
    .unwrap()
}

#[test]
fn nine_slice_matches_the_shared_contract() {
    let examples = fixture();
    round_trips::<NineSliceMarginsInput>(&examples["marginsInput"]);
    round_trips::<SaveNineSliceInput>(&examples["saveInput"]);
    round_trips::<DrawNineSliceInput>(&examples["drawInput"]);
    round_trips::<Result<NineSliceMargins, NineSliceError>>(&examples["marginsResult"]);
    round_trips::<Result<NineSliceDrawing, NineSliceError>>(&examples["drawingResult"]);
    round_trips::<Vec<NineSliceError>>(&examples["errors"]);
}

#[test]
fn invalid_requests_cannot_enter_the_core_from_json() {
    let examples = fixture();
    let mut margins = examples["marginsInput"].clone();
    margins["revisionIds"][1] = margins["revisionIds"][0].clone();
    assert!(serde_json::from_value::<NineSliceMarginsInput>(margins).is_err());
    let mut draw = examples["drawInput"].clone();
    draw["width"] = json!(4097);
    assert!(serde_json::from_value::<DrawNineSliceInput>(draw).is_err());
    let mut draw = examples["drawInput"].clone();
    draw["settings"]["left"] = json!(4097);
    assert!(serde_json::from_value::<DrawNineSliceInput>(draw).is_err());
    let mut draw = examples["drawInput"].clone();
    draw["settings"]["unknown"] = json!(true);
    assert!(serde_json::from_value::<DrawNineSliceInput>(draw).is_err());
}
