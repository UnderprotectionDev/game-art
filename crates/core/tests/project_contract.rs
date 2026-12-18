use gameartcraft_core::projects::{CreateProjectInput, Project, ProjectError};
use serde_json::Value;

#[test]
fn creation_contract_round_trips_shared_examples() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/projects.json"
    ))
    .unwrap();
    let input: CreateProjectInput = serde_json::from_value(fixture["input"].clone()).unwrap();
    assert_eq!(serde_json::to_value(input).unwrap(), fixture["input"]);
    let output: Project = serde_json::from_value(fixture["project"].clone()).unwrap();
    assert_eq!(serde_json::to_value(output).unwrap(), fixture["project"]);
    let reopened: Project = serde_json::from_value(fixture["reopenedProject"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(reopened).unwrap(),
        fixture["reopenedProject"]
    );
    let damaged: Project = serde_json::from_value(fixture["damagedProject"].clone()).unwrap();
    assert_eq!(damaged.damaged_records.len(), 3);
    assert_eq!(
        serde_json::to_value(damaged).unwrap(),
        fixture["damagedProject"]
    );
    let closed: Option<Project> = serde_json::from_value(fixture["closedProject"].clone()).unwrap();
    assert!(closed.is_none());
    for value in fixture["currentProjectResults"].as_array().unwrap() {
        let result: Result<Option<Project>, ProjectError> =
            serde_json::from_value(value.clone()).unwrap();
        assert_eq!(&serde_json::to_value(result).unwrap(), value);
    }
    for code in fixture["errors"].as_array().unwrap() {
        let error: ProjectError = serde_json::from_value(code.clone()).unwrap();
        assert_eq!(serde_json::to_value(error).unwrap(), *code);
    }
    assert!(
        serde_json::from_value::<CreateProjectInput>(
            serde_json::json!({"name": "Project", "folder": "/unselected"})
        )
        .is_err()
    );
}
