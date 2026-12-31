use gameartcraft_core::{
    animations::ClipPlays,
    vfx::{
        Pictured, VfxBox, VfxCandidate, VfxEdge, VfxEffect, VfxEffectInput, VfxError, VfxFrame,
        VfxMeasure, VfxOwnColour, VfxPart, VfxPartRole, VfxSource,
    },
};
use serde_json::{Value, json};
use std::collections::BTreeMap;

#[test]
fn an_opened_effect_matches_the_shared_contract() {
    let examples: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/vfx.json"
    ))
    .unwrap();
    let input: VfxEffectInput = serde_json::from_value(examples["effectInput"].clone()).unwrap();
    let id = |value: &Value| serde_json::from_value(value.clone()).unwrap();
    let expected = &examples["openResult"]["Ok"];
    let name = |letter: &str| letter.repeat(64);
    let measure = VfxMeasure {
        visible: 5560,
        soft: 5108,
        rim: 681,
        cutoff_erases: 3935,
        ..VfxMeasure::default()
    };
    let with_rim = VfxFrame {
        duration_ms: 80,
        picture: name("a"),
        source: name("b"),
        rim: Some(name("c")),
        rim_box: Some(VfxBox {
            x: 31,
            y: 12,
            width: 34,
            height: 6,
        }),
        alpha: name("d"),
        cutoff: name("e"),
        measure,
    };
    let without = VfxFrame {
        rim: None,
        rim_box: None,
        measure: VfxMeasure { rim: 0, ..measure },
        ..with_rim.clone()
    };
    let effect = VfxEffect {
        job_id: input.job_id,
        result_id: input.result_id,
        lineage: vec![VfxCandidate {
            result_id: input.result_id,
            parent_result_id: None,
            recipe: None,
        }],
        picture_size: 96,
        plays: ClipPlays::Loop,
        frames: vec![with_rim, without],
        loop_jump: Some(false),
        source: VfxSource {
            result_id: input.result_id,
            width: 192,
            height: 96,
            background: Some("#00B140".into()),
        },
        edge: Some(VfxEdge {
            embedded_matte: None,
            suggested: 60,
            own_colours: vec![
                VfxOwnColour {
                    colour: "#FFD66E".into(),
                    part: Some(VfxPart {
                        result_id: id(&expected["edge"]["ownColours"][0]["part"]["resultId"]),
                        role: VfxPartRole::Sparks,
                    }),
                },
                VfxOwnColour {
                    colour: "#70ECB0".into(),
                    part: None,
                },
            ],
            nearest_own_colour: 1,
        }),
    };
    let pictures: BTreeMap<_, _> = ["a", "b", "c", "d", "e"]
        .map(|letter| (name(letter), Vec::new()))
        .into();
    let opened: Result<_, VfxError> = Ok(Pictured {
        answer: effect,
        pictures,
    });
    assert_eq!(json!(opened), examples["openResult"]);
    let errors: Vec<VfxError> = serde_json::from_value(examples["errors"].clone()).unwrap();
    assert_eq!(json!(errors), examples["errors"]);
}
