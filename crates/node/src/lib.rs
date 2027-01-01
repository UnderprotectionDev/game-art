use napi_derive::napi;

#[napi]
pub fn core_version() -> String {
    gameartcraft_core::version().to_owned()
}

use gameartcraft_core::{
    ActionId,
    generation::providers::codex::{Connection, Diagnosis},
};
use napi::{Env, Error, Result, Task, bindgen_prelude::AsyncTask};
use std::{path::PathBuf, time::Duration};

pub struct DiagnoseCodex {
    executable: Option<PathBuf>,
}

impl Task for DiagnoseCodex {
    type Output = Diagnosis;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        connection()
            .diagnose_with_jobs(self.executable.as_deref(), jobs().ok())
            .map_err(|_| Error::from_reason("Codex diagnostic runtime unavailable"))
    }

    fn resolve(&mut self, _env: Env, output: Diagnosis) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Codex diagnostic encoding failed"))
    }
}

#[napi]
pub fn diagnose_codex(executable: Option<String>) -> AsyncTask<DiagnoseCodex> {
    AsyncTask::new(DiagnoseCodex {
        executable: executable.map(PathBuf::from),
    })
}

use std::sync::OnceLock;

fn connection() -> &'static Connection {
    static CONNECTION: OnceLock<Connection> = OnceLock::new();
    CONNECTION.get_or_init(Connection::default)
}

#[napi]
pub fn current_codex_diagnosis() -> Result<String> {
    serde_json::to_string(&connection().current())
        .map_err(|_| Error::from_reason("Codex diagnosis encoding failed"))
}

#[napi]
pub fn codex_enabled() -> bool {
    connection().enabled()
}

pub struct SetCodexEnabled(bool);

impl Task for SetCodexEnabled {
    type Output = bool;
    type JsValue = bool;

    fn compute(&mut self) -> Result<bool> {
        static TOGGLE: Mutex<()> = Mutex::new(());
        let _toggle = TOGGLE
            .lock()
            .map_err(|_| Error::from_reason("Codex state unavailable"))?;
        let enabled = connection().set_enabled(self.0);
        if !enabled && with_projects(|projects| projects.identity())?.is_some() {
            let jobs = jobs().map_err(|_| Error::from_reason("Job journal unavailable"))?;
            if let Some(project) = with_projects(|projects| jobs.lease_current_jobs(projects))? {
                project
                    .cancel_for_disabled_provider()
                    .map_err(|_| Error::from_reason("Could not cancel Codex jobs"))?;
            }
        }
        Ok(enabled)
    }

    fn resolve(&mut self, _env: Env, enabled: bool) -> Result<bool> {
        Ok(enabled)
    }
}

#[napi]
pub fn set_codex_enabled(enabled: bool) -> AsyncTask<SetCodexEnabled> {
    AsyncTask::new(SetCodexEnabled(enabled))
}

#[napi]
pub fn clear_codex_diagnosis() {
    connection().clear();
}

/// The trusted Main process supplies the OS application log directory.
#[napi]
pub fn initialize_logging(directory: String) -> Result<()> {
    gameartcraft_core::diagnostics::initialize(std::path::Path::new(&directory))
        .map_err(|_| Error::from_reason("Core logging unavailable"))
}

use gameartcraft_core::projects::{
    CreateProjectInput, Project, ProjectError, ProjectIdentity, Projects, ReferencePreviewError,
};
use std::sync::Mutex;

/// Only session changes may do file work here. Everything else leases the
/// Project and runs after this returns, so slow files never delay Jobs or Close.
fn with_projects<T>(operation: impl FnOnce(&mut Projects) -> T) -> Result<T> {
    static PROJECTS: OnceLock<Mutex<Projects>> = OnceLock::new();
    let mut projects = PROJECTS
        .get_or_init(|| Mutex::new(Projects::default()))
        .lock()
        .map_err(|_| Error::from_reason("Project state unavailable"))?;
    Ok(operation(&mut projects))
}

fn encode_project_result(output: &std::result::Result<Project, ProjectError>) -> Result<String> {
    serde_json::to_string(output).map_err(|_| Error::from_reason("Project result encoding failed"))
}

pub struct CreateProject {
    folder: PathBuf,
    input: CreateProjectInput,
}

impl Task for CreateProject {
    type Output = std::result::Result<Project, ProjectError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        with_projects(|projects| projects.create(&self.folder, &self.input.name))
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        encode_project_result(&output)
    }
}

#[napi]
pub fn create_project(folder: String, name: String) -> AsyncTask<CreateProject> {
    AsyncTask::new(CreateProject {
        folder: PathBuf::from(folder),
        input: CreateProjectInput { name },
    })
}

pub struct CurrentProject;

impl Task for CurrentProject {
    type Output = std::result::Result<Option<Project>, ProjectError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(with_projects(|projects| projects.snapshot())?.read())
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Project state encoding failed"))
    }
}

#[napi]
pub fn current_project() -> AsyncTask<CurrentProject> {
    AsyncTask::new(CurrentProject)
}

pub struct CurrentProjectIdentity;

impl Task for CurrentProjectIdentity {
    type Output = Option<ProjectIdentity>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        with_projects(|projects| projects.identity())
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Project identity encoding failed"))
    }
}

#[napi]
pub fn current_project_identity() -> AsyncTask<CurrentProjectIdentity> {
    AsyncTask::new(CurrentProjectIdentity)
}

pub struct OpenProject {
    folder: PathBuf,
}

impl Task for OpenProject {
    type Output = std::result::Result<Project, ProjectError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        with_projects(|projects| match jobs() {
            Ok(jobs) => jobs.open_project(projects, &self.folder),
            Err(_) => projects.open(&self.folder),
        })
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        encode_project_result(&output)
    }
}

#[napi]
pub fn open_project(folder: String) -> AsyncTask<OpenProject> {
    AsyncTask::new(OpenProject {
        folder: PathBuf::from(folder),
    })
}

pub struct CloseProject;

impl Task for CloseProject {
    type Output = std::result::Result<(), ProjectError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        with_projects(|projects| match jobs() {
            Ok(jobs) => jobs.close_project_session(projects, Jobs::CLOSE_DRAIN_TIMEOUT),
            // No worker ever started, so nothing is running or unsaved.
            Err(_) => {
                projects.close();
                Ok(())
            }
        })
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Project close result encoding failed"))
    }
}

#[napi]
pub fn close_project() -> AsyncTask<CloseProject> {
    AsyncTask::new(CloseProject)
}

pub struct WaitForClosedProjects;

impl Task for WaitForClosedProjects {
    type Output = bool;
    type JsValue = bool;

    fn compute(&mut self) -> Result<bool> {
        // Leave time to reply within Main's 20 s limit after the 18 s Job drain.
        const LOCAL_DRAIN_TIMEOUT: Duration = Duration::from_millis(1500);
        let waiter = with_projects(|projects| projects.closed_projects_waiter())?;
        Ok(waiter.wait(LOCAL_DRAIN_TIMEOUT))
    }

    fn resolve(&mut self, _env: Env, drained: bool) -> Result<bool> {
        Ok(drained)
    }
}

#[napi]
pub fn wait_for_closed_projects() -> AsyncTask<WaitForClosedProjects> {
    AsyncTask::new(WaitForClosedProjects)
}

use gameartcraft_core::jobs::{
    GenerationJobView, JobError, Jobs, JournalSetAside, JournalStatus, ProjectJobs, ProjectJournal,
    QuitImpact, RetrySlot, StartJob, UsageLimitStatus,
};

static JOURNAL_PATH: OnceLock<PathBuf> = OnceLock::new();

/// Main owns the app data path; the renderer cannot choose the journal.
#[napi]
pub fn initialize_jobs(path: String) -> Result<()> {
    JOURNAL_PATH
        .set(PathBuf::from(path))
        .map_err(|_| Error::from_reason("Job journal already configured"))
}

fn jobs() -> std::result::Result<&'static Jobs, JobError> {
    static JOBS: OnceLock<Jobs> = OnceLock::new();
    static INITIALIZING: Mutex<()> = Mutex::new(());
    if let Some(jobs) = JOBS.get() {
        return Ok(jobs);
    }
    let _initializing = INITIALIZING
        .lock()
        .map_err(|_| JobError::JournalUnavailable)?;
    if let Some(jobs) = JOBS.get() {
        return Ok(jobs);
    }
    let journal_path = JOURNAL_PATH.get().ok_or(JobError::JournalUnavailable)?;
    let jobs = Jobs::new(journal_path)?;
    Ok(JOBS.get_or_init(|| jobs))
}

/// The journal belongs to the process, so tests share it. Its first use covers a
/// folder that does not exist yet.
#[cfg(test)]
fn use_test_journal() -> &'static Jobs {
    static FOLDER: OnceLock<tempfile::TempDir> = OnceLock::new();
    FOLDER.get_or_init(|| {
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join("device");
        assert!(JOURNAL_PATH.set(folder.join("jobs.sqlite3")).is_ok());
        let initialized = jobs().unwrap();
        assert_eq!(initialized.usage_limit(), Err(JobError::JournalUnavailable));
        std::fs::create_dir(folder).unwrap();
        root
    });
    jobs().unwrap()
}

#[cfg(test)]
#[test]
fn an_unreachable_journal_recovers_without_a_new_jobs_owner() {
    let initialized = use_test_journal();
    assert_eq!(initialized.usage_limit(), Ok(UsageLimitStatus::Available));
    assert!(std::ptr::eq(initialized, jobs().unwrap()));
}

pub struct StartGenerationJob {
    input: StartJob,
}
impl Task for StartGenerationJob {
    type Output = std::result::Result<GenerationJobView, JobError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        let jobs = match jobs() {
            Ok(jobs) => jobs,
            Err(error) => return Ok(Err(error)),
        };
        let project =
            with_projects(|projects| jobs.prepare_project_jobs(projects, self.input.project_id))?;
        Ok(project
            .and_then(|project| project.start(self.input.clone(), || connection().provider()))
            .map(|job| jobs.view(&job)))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output).map_err(|_| Error::from_reason("Job result encoding failed"))
    }
}
#[napi]
pub fn start_generation_job(input: String) -> Result<AsyncTask<StartGenerationJob>> {
    let input =
        serde_json::from_str(&input).map_err(|_| Error::from_reason("Invalid job input"))?;
    Ok(AsyncTask::new(StartGenerationJob { input }))
}

pub struct RetryGenerationSlot {
    input: RetrySlot,
}

impl Task for RetryGenerationSlot {
    type Output = std::result::Result<GenerationJobView, JobError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        let jobs = match jobs() {
            Ok(jobs) => jobs,
            Err(error) => return Ok(Err(error)),
        };
        let project =
            with_projects(|projects| jobs.prepare_project_jobs(projects, self.input.project_id))?;
        Ok(project
            .and_then(|project| project.retry(self.input, || connection().provider()))
            .map(|job| jobs.view(&job)))
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output).map_err(|_| Error::from_reason("Job result encoding failed"))
    }
}

#[napi]
pub fn retry_generation_slot(input: String) -> Result<AsyncTask<RetryGenerationSlot>> {
    let input =
        serde_json::from_str(&input).map_err(|_| Error::from_reason("Invalid retry input"))?;
    Ok(AsyncTask::new(RetryGenerationSlot { input }))
}

pub struct ListGenerationJobs {
    project_id: String,
}
impl Task for ListGenerationJobs {
    type Output = std::result::Result<Vec<GenerationJobView>, JobError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        let Ok(project_id) = self.project_id.parse() else {
            return Ok(Err(JobError::InvalidRequest));
        };
        let jobs = match jobs() {
            Ok(jobs) => jobs,
            Err(error) => return Ok(Err(error)),
        };
        let listing = with_projects(|projects| jobs.prepare_project_jobs(projects, project_id))?;
        Ok(listing
            .and_then(|project| project.list())
            .map(|list| list.iter().map(|job| jobs.view(job)).collect()))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output).map_err(|_| Error::from_reason("Job list encoding failed"))
    }
}
#[napi]
pub fn list_generation_jobs(project_id: String) -> AsyncTask<ListGenerationJobs> {
    AsyncTask::new(ListGenerationJobs { project_id })
}

pub struct GenerationJournalStatus {
    project_id: String,
}
impl Task for GenerationJournalStatus {
    type Output = std::result::Result<JournalStatus, JobError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        let journal = with_projects(|projects| prepare_journal(projects, &self.project_id))?;
        Ok(journal.and_then(ProjectJournal::status))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Journal status encoding failed"))
    }
}
#[napi]
pub fn generation_journal_status(project_id: String) -> AsyncTask<GenerationJournalStatus> {
    AsyncTask::new(GenerationJournalStatus { project_id })
}

pub struct SetGenerationJournalAside {
    project_id: String,
}
impl Task for SetGenerationJournalAside {
    type Output = std::result::Result<JournalSetAside, JobError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        let journal = with_projects(|projects| prepare_journal(projects, &self.project_id))?;
        Ok(journal.and_then(ProjectJournal::set_aside))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Journal set-aside encoding failed"))
    }
}
#[napi]
pub fn set_generation_journal_aside(project_id: String) -> AsyncTask<SetGenerationJournalAside> {
    AsyncTask::new(SetGenerationJournalAside { project_id })
}

fn prepare_journal(
    projects: &Projects,
    project_id: &str,
) -> std::result::Result<ProjectJournal<'static>, JobError> {
    let project_id = project_id.parse().map_err(|_| JobError::InvalidRequest)?;
    jobs()?.prepare_journal(projects, project_id)
}

pub struct InspectQuitImpact;

impl Task for InspectQuitImpact {
    type Output = QuitImpact;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        let jobs = jobs().map_err(|_| Error::from_reason("Job journal unavailable"))?;
        let project = with_projects(|projects| jobs.lease_current_jobs(projects))?;
        Ok(ProjectJobs::quit_impact(project))
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Quit impact encoding failed"))
    }
}

#[napi]
pub fn inspect_quit_impact() -> AsyncTask<InspectQuitImpact> {
    AsyncTask::new(InspectQuitImpact)
}

fn display_png(bytes: Vec<u8>) -> napi::bindgen_prelude::Buffer {
    gameartcraft_core::editing::png_display_bytes(bytes).into()
}

#[napi(object)]
pub struct NativeJobPreview {
    pub error: Option<String>,
    pub png: Option<napi::bindgen_prelude::Buffer>,
}

impl NativeJobPreview {
    fn from_result(result: std::result::Result<Vec<u8>, JobError>) -> Result<Self> {
        match result {
            Ok(bytes) => Ok(Self {
                error: None,
                png: Some(display_png(bytes)),
            }),
            Err(error) => Ok(Self {
                error: Some(
                    serde_json::to_string(&error)
                        .map_err(|_| napi::Error::from_reason("Invalid preview error"))?,
                ),
                png: None,
            }),
        }
    }
}

pub struct CandidatePreview {
    project_id: String,
    job_id: String,
    result_id: String,
    original: bool,
}
impl Task for CandidatePreview {
    type Output = std::result::Result<Vec<u8>, JobError>;
    type JsValue = NativeJobPreview;
    fn compute(&mut self) -> Result<Self::Output> {
        let operation = with_projects(|projects| {
            jobs().and_then(|jobs| {
                jobs.prepare_preview(projects, &self.project_id, &self.job_id, &self.result_id)
            })
        })?;
        Ok(operation.and_then(|operation| {
            if self.original {
                operation.original()
            } else {
                operation.run()
            }
        }))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        NativeJobPreview::from_result(output)
    }
}
#[napi]
pub fn candidate_preview(
    project_id: String,
    job_id: String,
    result_id: String,
    original: Option<bool>,
) -> AsyncTask<CandidatePreview> {
    AsyncTask::new(CandidatePreview {
        project_id,
        job_id,
        result_id,
        original: original.unwrap_or(false),
    })
}

pub struct ClipPreview {
    input: gameartcraft_core::animations::ClipPreviewInput,
    action: Option<gameartcraft_core::animations::ClipReviewAction>,
}

#[napi(object)]
pub struct NativeClipPreview {
    pub metadata: String,
    pub pngs: Vec<napi::bindgen_prelude::Buffer>,
}

impl Task for ClipPreview {
    type Output = std::result::Result<gameartcraft_core::animations::ClipPreview, JobError>;
    type JsValue = NativeClipPreview;

    fn compute(&mut self) -> Result<Self::Output> {
        let input = &self.input;
        let operation = with_projects(|projects| {
            jobs()?.prepare_preview(
                projects,
                &input.project_id.to_string(),
                &input.job_id.to_string(),
                &input.result_id.to_string(),
            )
        })?;
        Ok(operation.and_then(|operation| match self.action.take() {
            Some(action) => operation.edit_clip(action),
            None => operation.clip_with_replacement(input.replacement),
        }))
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        let metadata = serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Clip preview encoding failed"))?;
        let mut pngs = Vec::new();
        if let Ok(clip) = output {
            pngs.push(display_png(clip.sheet));
            let replacement = clip.replacement.into_iter().flat_map(|replacement| {
                let variants = replacement
                    .head_core
                    .into_iter()
                    .flat_map(|core| [core.full, core.scaled, core.partial].into_iter().flatten());
                std::iter::once(replacement.generated).chain(variants)
            });
            pngs.extend(
                clip.poses
                    .into_iter()
                    .flatten()
                    .chain(replacement)
                    .map(|pose| display_png(pose.png)),
            );
        }
        Ok(NativeClipPreview { metadata, pngs })
    }
}

#[napi]
pub fn clip_preview(input: String) -> Result<AsyncTask<ClipPreview>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid clip preview input"))?;
    Ok(AsyncTask::new(ClipPreview {
        input,
        action: None,
    }))
}

#[napi]
pub fn edit_clip_review(input: String) -> Result<AsyncTask<ClipPreview>> {
    let input: gameartcraft_core::animations::ClipReviewEditInput = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid clip review edit input"))?;
    Ok(AsyncTask::new(ClipPreview {
        input: input.clip,
        action: Some(input.action),
    }))
}

use gameartcraft_core::animations::clip_editor::{
    ApproveClipInput, ClipDocument, ClipEditor, ClipError, ClipList, EditClipInput, OpenClipInput,
    OpenedClip, SpriteSheet, SpriteSheetInput,
};

fn clip_editor(project: ProjectAssetsInput) -> Result<std::result::Result<ClipEditor, ClipError>> {
    let jobs = jobs().map_err(|_| Error::from_reason("Clip editor unavailable"))?;
    with_projects(|projects| jobs.clip_editor(projects, project.project_id))
}

pub struct ListClips(ProjectAssetsInput);

impl Task for ListClips {
    type Output = std::result::Result<ClipList, ClipError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(clip_editor(self.0)?.and_then(|clips| clips.list()))
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("clip list result encoding failed"))
    }
}

#[napi]
pub fn list_clips(input: String) -> Result<AsyncTask<ListClips>> {
    let input =
        serde_json::from_str(&input).map_err(|_| Error::from_reason("Invalid clip list input"))?;
    Ok(AsyncTask::new(ListClips(input)))
}

pub struct EditClip(EditClipInput);

impl Task for EditClip {
    type Output = std::result::Result<ClipDocument, ClipError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        let project = ProjectAssetsInput {
            project_id: self.0.project_id,
        };
        Ok(clip_editor(project)?.and_then(|clips| clips.edit(self.0.target, self.0.action)))
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("clip edit result encoding failed"))
    }
}

#[napi]
pub fn edit_clip(input: String) -> Result<AsyncTask<EditClip>> {
    let input =
        serde_json::from_str(&input).map_err(|_| Error::from_reason("Invalid clip edit input"))?;
    Ok(AsyncTask::new(EditClip(input)))
}

pub struct ApproveClip(ApproveClipInput);

impl Task for ApproveClip {
    type Output = std::result::Result<ClipDocument, ClipError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        let project = ProjectAssetsInput {
            project_id: self.0.project_id,
        };
        Ok(clip_editor(project)?.and_then(|clips| clips.approve(self.0.clone())))
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("clip approval result encoding failed"))
    }
}

#[napi]
pub fn approve_clip(input: String) -> Result<AsyncTask<ApproveClip>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid clip approval input"))?;
    Ok(AsyncTask::new(ApproveClip(input)))
}

pub struct OpenClip(OpenClipInput);

impl Task for OpenClip {
    type Output = std::result::Result<OpenedClip, ClipError>;
    type JsValue = NativeClipPreview;

    fn compute(&mut self) -> Result<Self::Output> {
        let project = ProjectAssetsInput {
            project_id: self.0.project_id,
        };
        Ok(
            clip_editor(project)?.and_then(|clips| match self.0.revision_id {
                Some(revision_id) => clips.open_revision(self.0.target, revision_id),
                None => clips.open(self.0.target),
            }),
        )
    }

    /// The metadata names each picture in the order of the PNGs.
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        let metadata = output.as_ref().map(|opened| {
            serde_json::json!({
                "document": opened.document,
                "pictures": opened.pictures.keys().collect::<Vec<_>>(),
            })
        });
        let metadata = serde_json::to_string(&metadata)
            .map_err(|_| Error::from_reason("Clip encoding failed"))?;
        let pngs = output
            .map(|opened| opened.pictures.into_values().map(display_png).collect())
            .unwrap_or_default();
        Ok(NativeClipPreview { metadata, pngs })
    }
}

#[napi]
pub fn open_clip(input: String) -> Result<AsyncTask<OpenClip>> {
    let input =
        serde_json::from_str(&input).map_err(|_| Error::from_reason("Invalid clip input"))?;
    Ok(AsyncTask::new(OpenClip(input)))
}

#[napi(object)]
pub struct NativeSpriteSheet {
    pub metadata: String,
    pub png: Option<napi::bindgen_prelude::Buffer>,
}

pub struct PackSpriteSheet(SpriteSheetInput);

impl Task for PackSpriteSheet {
    type Output = std::result::Result<(SpriteSheet, Vec<u8>), ClipError>;
    type JsValue = NativeSpriteSheet;

    fn compute(&mut self) -> Result<Self::Output> {
        let project = ProjectAssetsInput {
            project_id: self.0.project_id,
        };
        Ok(clip_editor(project)?.and_then(|clips| clips.sprite_sheet(self.0)))
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        let (result, png) = match output {
            Ok((sheet, bytes)) => (Ok(sheet), Some(display_png(bytes))),
            Err(error) => (Err(error), None),
        };
        let metadata = serde_json::to_string(&result)
            .map_err(|_| Error::from_reason("Sprite sheet encoding failed"))?;
        Ok(NativeSpriteSheet { metadata, png })
    }
}

#[napi]
pub fn sprite_sheet(input: String) -> Result<AsyncTask<PackSpriteSheet>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid sprite sheet input"))?;
    Ok(AsyncTask::new(PackSpriteSheet(input)))
}

pub struct ReferencePreview {
    project_id: String,
    revision_id: String,
    actual_size: bool,
}
impl Task for ReferencePreview {
    type Output = std::result::Result<Vec<u8>, JobError>;
    type JsValue = NativeJobPreview;
    fn compute(&mut self) -> Result<Self::Output> {
        let operation = with_projects(|projects| {
            let project_id = self
                .project_id
                .parse()
                .map_err(|_| JobError::InvalidRequest)?;
            let revision_id = self
                .revision_id
                .parse()
                .map_err(|_| JobError::InvalidRequest)?;
            projects
                .prepare_reference_preview(project_id, revision_id)
                .map_err(|_| JobError::ProjectRequired)
        })?;
        Ok(operation.and_then(|operation| {
            let result = if self.actual_size {
                operation.run_at_actual_size()
            } else {
                operation.run()
            };
            result.map_err(|error| match error {
                ReferencePreviewError::ProjectRequired => JobError::ProjectRequired,
                ReferencePreviewError::ArtifactUnavailable => JobError::ArtifactUnavailable,
            })
        }))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        NativeJobPreview::from_result(output)
    }
}
#[napi]
pub fn reference_preview(project_id: String, revision_id: String) -> AsyncTask<ReferencePreview> {
    AsyncTask::new(ReferencePreview {
        project_id,
        revision_id,
        actual_size: false,
    })
}

#[napi]
pub fn approved_revision_preview(
    project_id: String,
    revision_id: String,
) -> AsyncTask<ReferencePreview> {
    AsyncTask::new(ReferencePreview {
        project_id,
        revision_id,
        actual_size: true,
    })
}

pub enum UsageLimitOperation {
    Status,
    Recheck,
    Continue(String),
}
pub struct GenerationUsageLimit(UsageLimitOperation);
impl Task for GenerationUsageLimit {
    type Output = std::result::Result<UsageLimitStatus, JobError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(match &self.0 {
            UsageLimitOperation::Status => jobs().and_then(Jobs::usage_limit),
            UsageLimitOperation::Recheck => {
                jobs().and_then(|jobs| jobs.recheck_usage_limit(connection().provider()?.as_ref()))
            }
            UsageLimitOperation::Continue(project_id) => {
                let Ok(project_id) = project_id.parse() else {
                    return Ok(Err(JobError::InvalidRequest));
                };
                let jobs = match jobs() {
                    Ok(jobs) => jobs,
                    Err(error) => return Ok(Err(error)),
                };
                let project =
                    with_projects(|projects| jobs.prepare_project_jobs(projects, project_id))?;
                project.and_then(|project| project.continue_after_limit(connection().provider()?))
            }
        })
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Usage limit result encoding failed"))
    }
}

#[napi]
pub fn generation_usage_limit() -> AsyncTask<GenerationUsageLimit> {
    AsyncTask::new(GenerationUsageLimit(UsageLimitOperation::Status))
}
#[napi]
pub fn recheck_generation_usage_limit() -> AsyncTask<GenerationUsageLimit> {
    AsyncTask::new(GenerationUsageLimit(UsageLimitOperation::Recheck))
}
#[napi]
pub fn continue_generation_after_limit(project_id: String) -> AsyncTask<GenerationUsageLimit> {
    AsyncTask::new(GenerationUsageLimit(UsageLimitOperation::Continue(
        project_id,
    )))
}

pub struct CancelGenerationJob {
    project_id: String,
    job_id: String,
}
impl Task for CancelGenerationJob {
    type Output = std::result::Result<GenerationJobView, JobError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        let (Ok(project_id), Ok(job_id)) = (self.project_id.parse(), self.job_id.parse()) else {
            return Ok(Err(JobError::InvalidRequest));
        };
        let jobs = match jobs() {
            Ok(jobs) => jobs,
            Err(error) => return Ok(Err(error)),
        };
        let project = with_projects(|projects| jobs.prepare_project_jobs(projects, project_id))?;
        Ok(project
            .and_then(|project| project.cancel(job_id))
            .map(|job| jobs.view(&job)))
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Job cancellation encoding failed"))
    }
}
#[napi]
pub fn cancel_generation_job(project_id: String, job_id: String) -> AsyncTask<CancelGenerationJob> {
    AsyncTask::new(CancelGenerationJob { project_id, job_id })
}

use gameartcraft_core::assets::{
    self, Candidate, ImportError, ImportedSourceInput, ProjectAssetsInput,
};

pub struct InspectProjectFolder(PathBuf);
impl Task for InspectProjectFolder {
    type Output = std::result::Result<
        gameartcraft_core::projects::FolderInspection,
        gameartcraft_core::projects::ProjectError,
    >;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(gameartcraft_core::projects::inspect_folder(&self.0))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Folder inspection encoding failed"))
    }
}

#[napi]
pub fn inspect_project_folder(folder: String) -> AsyncTask<InspectProjectFolder> {
    AsyncTask::new(InspectProjectFolder(PathBuf::from(folder)))
}

fn parse_action_id(action_id: Option<String>) -> Result<ActionId> {
    match action_id {
        Some(id) => id
            .parse()
            .map_err(|_| Error::from_reason("Invalid action ID")),
        None => Ok(ActionId::new()),
    }
}

pub struct ImportPng {
    input: assets::ConfirmImportInput,
    path: PathBuf,
    expected_hash: String,
    action_id: ActionId,
}
impl Task for ImportPng {
    type Output = std::result::Result<Candidate, ImportError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        let operation = with_projects(|projects| {
            assets::prepare_import(
                projects,
                self.input,
                std::mem::take(&mut self.path),
                Some(std::mem::take(&mut self.expected_hash)),
            )
        })?;
        Ok(operation.and_then(|op| op.run(self.action_id)))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("PNG import result encoding failed"))
    }
}
#[napi]
pub fn import_png(
    input: String,
    path: String,
    expected_hash: String,
    action_id: Option<String>,
) -> Result<AsyncTask<ImportPng>> {
    let input =
        serde_json::from_str(&input).map_err(|_| Error::from_reason("Invalid PNG import input"))?;
    Ok(AsyncTask::new(ImportPng {
        input,
        path: PathBuf::from(path),
        expected_hash,
        action_id: parse_action_id(action_id)?,
    }))
}

type DiscardOutput = std::result::Result<assets::DiscardedCandidates, assets::DiscardError>;
pub struct DiscardCandidates(Option<assets::DiscardCandidatesInput>);
impl Task for DiscardCandidates {
    type Output = DiscardOutput;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        let input = self
            .0
            .take()
            .ok_or_else(|| Error::from_reason("Candidate removal already ran"))?;
        let operation = with_projects(|projects| assets::prepare_discard(projects, input))?;
        Ok(operation.and_then(assets::DiscardOperation::run))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Candidate removal encoding failed"))
    }
}
#[napi]
pub fn discard_candidates(input: String) -> Result<AsyncTask<DiscardCandidates>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid Candidate removal input"))?;
    Ok(AsyncTask::new(DiscardCandidates(Some(input))))
}

pub struct RestoreDiscarded(assets::RestoreDiscardedInput);
impl Task for RestoreDiscarded {
    type Output = std::result::Result<assets::RestoredCandidates, assets::DiscardError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        let operation = with_projects(|projects| assets::prepare_restore(projects, self.0))?;
        Ok(operation.and_then(assets::RestoreOperation::run))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Candidate restore encoding failed"))
    }
}
#[napi]
pub fn restore_discarded(input: String) -> Result<AsyncTask<RestoreDiscarded>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid Candidate restore input"))?;
    Ok(AsyncTask::new(RestoreDiscarded(input)))
}

pub struct InspectImportPng {
    input: ProjectAssetsInput,
    path: PathBuf,
}

impl Task for InspectImportPng {
    type Output = std::result::Result<assets::ImportInspection, ImportError>;
    type JsValue = NativeInspectedPng;

    fn compute(&mut self) -> Result<Self::Output> {
        let operation =
            with_projects(|projects| assets::prepare_import_inspection(projects, self.input))?;
        Ok(operation.and_then(|operation| operation.run(&self.path)))
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        let result = serde_json::to_string(&output.as_ref().map(|file| &file.metadata))
            .map_err(|_| Error::from_reason("Import inspection encoding failed"))?;
        Ok(NativeInspectedPng {
            result,
            png: output.ok().map(|file| display_png(file.preview)),
        })
    }
}

#[napi]
pub fn inspect_import_png(input: String, path: String) -> Result<AsyncTask<InspectImportPng>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid import inspection input"))?;
    Ok(AsyncTask::new(InspectImportPng {
        input,
        path: PathBuf::from(path),
    }))
}

pub struct ListImports(ProjectAssetsInput);
impl Task for ListImports {
    type Output = std::result::Result<Vec<Candidate>, ImportError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        let list = with_projects(|projects| assets::prepare_import_list(projects, self.0))?;
        Ok(list.and_then(|list| list.run()))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Imported candidates encoding failed"))
    }
}
#[napi]
pub fn list_imports(input: String) -> Result<AsyncTask<ListImports>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid import list input"))?;
    Ok(AsyncTask::new(ListImports(input)))
}

pub struct ImportedSourcePreview(ImportedSourceInput);
impl Task for ImportedSourcePreview {
    type Output = Option<Vec<u8>>;
    type JsValue = Option<napi::bindgen_prelude::Buffer>;
    fn compute(&mut self) -> Result<Self::Output> {
        let operation =
            with_projects(|projects| assets::prepare_imported_source_preview(projects, self.0))?;
        Ok(operation
            .and_then(assets::ImportedSourcePreviewOperation::run)
            .ok())
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        Ok(output.map(display_png))
    }
}
#[napi]
pub fn imported_source_preview(input: String) -> Result<AsyncTask<ImportedSourcePreview>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid imported source input"))?;
    Ok(AsyncTask::new(ImportedSourcePreview(input)))
}

use gameartcraft_core::library::{
    Gallery, GalleryArtifactInput, GalleryError, GalleryListInput, GalleryPreviewInput, Library,
    LibraryRecord, RenameAssetInput, SaveAssetTagsInput, SaveSetAsideInput, SetAside,
};

static LIBRARY: OnceLock<Library> = OnceLock::new();

#[napi]
pub fn initialize_library(app_data: String) -> Result<()> {
    LIBRARY
        .set(Library::new(std::path::Path::new(&app_data)))
        .map_err(|_| Error::from_reason("Library already configured"))
}

fn library() -> Result<&'static Library> {
    LIBRARY
        .get()
        .ok_or_else(|| Error::from_reason("Library configuration unavailable"))
}

pub struct CatalogNeedsRebuild(ProjectAssetsInput);

impl Task for CatalogNeedsRebuild {
    type Output = std::result::Result<bool, GalleryError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        let library = library()?;
        Ok(
            with_projects(|projects| library.prepare(projects, self.0.project_id))?
                .and_then(|gallery| gallery.catalog_needs_rebuild(library)),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Catalog recovery status encoding failed"))
    }
}

#[napi]
pub fn catalog_needs_rebuild(input: String) -> Result<AsyncTask<CatalogNeedsRebuild>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid catalog recovery input"))?;
    Ok(AsyncTask::new(CatalogNeedsRebuild(input)))
}

pub struct ListGallery(GalleryListInput);

impl Task for ListGallery {
    type Output = std::result::Result<Gallery, GalleryError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        let library = library()?;
        Ok(
            with_projects(|projects| library.prepare(projects, self.0.project_id))?
                .and_then(|gallery| gallery.browse(library, self.0.filter.take())),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Library result encoding failed"))
    }
}

#[napi]
pub fn list_gallery(input: String) -> Result<AsyncTask<ListGallery>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid Library list input"))?;
    Ok(AsyncTask::new(ListGallery(input)))
}

use gameartcraft_core::characters::{
    CharacterCard, CharacterCards, CharacterError, LinkCharacterAssetInput,
    UnlinkCharacterAssetInput,
};

pub struct ListCharacters(ProjectAssetsInput);

impl Task for ListCharacters {
    type Output = std::result::Result<CharacterCards, CharacterError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| characters::prepare(projects, self.0.project_id))?
                .and_then(|opened| opened.list()),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Character Card result encoding failed"))
    }
}

#[napi]
pub fn list_characters(input: String) -> Result<AsyncTask<ListCharacters>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid Character Card input"))?;
    Ok(AsyncTask::new(ListCharacters(input)))
}

pub struct LinkCharacterAsset(LinkCharacterAssetInput);

impl Task for LinkCharacterAsset {
    type Output = std::result::Result<CharacterCard, CharacterError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| characters::prepare(projects, self.0.project_id))?
                .and_then(|opened| opened.link(self.0.asset_id, self.0.link.clone())),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Character Card result encoding failed"))
    }
}

#[napi]
pub fn link_character_asset(input: String) -> Result<AsyncTask<LinkCharacterAsset>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid Character Card input"))?;
    Ok(AsyncTask::new(LinkCharacterAsset(input)))
}

pub struct UnlinkCharacterAsset(UnlinkCharacterAssetInput);

impl Task for UnlinkCharacterAsset {
    type Output = std::result::Result<CharacterCard, CharacterError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| characters::prepare(projects, self.0.project_id))?
                .and_then(|opened| opened.unlink(self.0.asset_id, self.0.linked_asset_id)),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Character Card result encoding failed"))
    }
}

#[napi]
pub fn unlink_character_asset(input: String) -> Result<AsyncTask<UnlinkCharacterAsset>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid Character Card input"))?;
    Ok(AsyncTask::new(UnlinkCharacterAsset(input)))
}

pub struct SaveAssetTags(SaveAssetTagsInput);

impl Task for SaveAssetTags {
    type Output = std::result::Result<Vec<String>, GalleryError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        let library = library()?;
        Ok(
            with_projects(|projects| library.prepare(projects, self.0.project_id))?.and_then(
                |gallery| gallery.save_asset_tags(library, self.0.asset_id, &self.0.tags),
            ),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Asset tags result encoding failed"))
    }
}

#[napi]
pub fn save_asset_tags(input: String) -> Result<AsyncTask<SaveAssetTags>> {
    let input =
        serde_json::from_str(&input).map_err(|_| Error::from_reason("Invalid Asset tags input"))?;
    Ok(AsyncTask::new(SaveAssetTags(input)))
}

pub struct RenameAsset(RenameAssetInput);

impl Task for RenameAsset {
    type Output = std::result::Result<String, GalleryError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        let library = library()?;
        Ok(
            with_projects(|projects| library.prepare(projects, self.0.project_id))?
                .and_then(|gallery| gallery.rename_asset(library, self.0.asset_id, &self.0.name)),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Asset name result encoding failed"))
    }
}

#[napi]
pub fn rename_asset(input: String) -> Result<AsyncTask<RenameAsset>> {
    let input =
        serde_json::from_str(&input).map_err(|_| Error::from_reason("Invalid Asset name input"))?;
    Ok(AsyncTask::new(RenameAsset(input)))
}

pub struct ListSetAside(ProjectAssetsInput);

impl Task for ListSetAside {
    type Output = std::result::Result<SetAside, GalleryError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        let library = library()?;
        Ok(
            with_projects(|projects| library.prepare(projects, self.0.project_id))?
                .and_then(|gallery| gallery.set_aside()),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Set aside list result encoding failed"))
    }
}

#[napi]
pub fn list_set_aside(input: String) -> Result<AsyncTask<ListSetAside>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid Set aside list input"))?;
    Ok(AsyncTask::new(ListSetAside(input)))
}

pub struct SaveSetAside(SaveSetAsideInput);

impl Task for SaveSetAside {
    type Output = std::result::Result<SetAside, GalleryError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        let library = library()?;
        Ok(
            with_projects(|projects| library.prepare(projects, self.0.project_id))?
                .and_then(|gallery| gallery.save_set_aside(&self.0.result_ids, self.0.set_aside)),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Set aside result encoding failed"))
    }
}

#[napi]
pub fn save_set_aside(input: String) -> Result<AsyncTask<SaveSetAside>> {
    let input =
        serde_json::from_str(&input).map_err(|_| Error::from_reason("Invalid Set aside input"))?;
    Ok(AsyncTask::new(SaveSetAside(input)))
}

pub struct GalleryPreview(GalleryArtifactInput);

impl Task for GalleryPreview {
    type Output = std::result::Result<Vec<u8>, GalleryError>;
    type JsValue = NativeInspectedPng;

    fn compute(&mut self) -> Result<Self::Output> {
        let library = library()?;
        Ok(
            with_projects(|projects| library.prepare(projects, self.0.project_id))?.and_then(
                |gallery| gallery.preview_artifact(library, self.0.result_id, self.0.artifact),
            ),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        let result = serde_json::to_string(&output.as_ref().map(|_| ()))
            .map_err(|_| Error::from_reason("Library preview encoding failed"))?;
        Ok(NativeInspectedPng {
            result,
            png: output.ok().map(display_png),
        })
    }
}

#[napi]
pub fn gallery_preview(input: String) -> Result<AsyncTask<GalleryPreview>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid Library preview input"))?;
    Ok(AsyncTask::new(GalleryPreview(input)))
}

pub struct InspectLibraryRecord(GalleryPreviewInput);

impl Task for InspectLibraryRecord {
    type Output = std::result::Result<LibraryRecord, GalleryError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        let library = library()?;
        Ok(
            with_projects(|projects| library.prepare(projects, self.0.project_id))?
                .and_then(|gallery| gallery.record(self.0.result_id)),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Library Record encoding failed"))
    }
}

#[napi]
pub fn inspect_library_record(input: String) -> Result<AsyncTask<InspectLibraryRecord>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid Library Record input"))?;
    Ok(AsyncTask::new(InspectLibraryRecord(input)))
}

use gameartcraft_core::styles::{
    self, ListPalettesInput, Palette, PaletteError, PaletteList, SavePaletteInput,
};

pub struct SavePalette(SavePaletteInput, ActionId);
impl Task for SavePalette {
    type Output = std::result::Result<Palette, PaletteError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        let styles = with_projects(|projects| styles::prepare_styles(projects))?;
        Ok(styles.save_palette(self.0.clone(), self.1))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Palette result encoding failed"))
    }
}
#[napi]
pub fn save_palette(input: String, action_id: Option<String>) -> Result<AsyncTask<SavePalette>> {
    let input =
        serde_json::from_str(&input).map_err(|_| Error::from_reason("Invalid palette input"))?;
    Ok(AsyncTask::new(SavePalette(
        input,
        parse_action_id(action_id)?,
    )))
}

pub struct ListPalettes(ListPalettesInput);
impl Task for ListPalettes {
    type Output = std::result::Result<PaletteList, PaletteError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        let styles = with_projects(|projects| styles::prepare_styles(projects))?;
        Ok(styles.list_palettes(self.0))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Palettes result encoding failed"))
    }
}
#[napi]
pub fn list_palettes(input: String) -> Result<AsyncTask<ListPalettes>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid palette list input"))?;
    Ok(AsyncTask::new(ListPalettes(input)))
}

use gameartcraft_core::references::{
    self, AnswerCheckInput, CheckError, DeleteReferenceSetInput, ListChecksInput, ReferenceCheck,
    ReferenceSet, ReferenceSetError, ReferenceSetList, SaveReferenceSetInput,
};

pub struct SaveReferenceSet(SaveReferenceSetInput, ActionId);
impl Task for SaveReferenceSet {
    type Output = std::result::Result<ReferenceSet, ReferenceSetError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        let sets = with_projects(|projects| references::prepare_reference_sets(projects))?;
        Ok(sets.save_set(self.0.clone(), self.1))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Reference Set result encoding failed"))
    }
}
#[napi]
pub fn save_reference_set(
    input: String,
    action_id: Option<String>,
) -> Result<AsyncTask<SaveReferenceSet>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid Reference Set input"))?;
    Ok(AsyncTask::new(SaveReferenceSet(
        input,
        parse_action_id(action_id)?,
    )))
}

pub struct ListReferenceSets(ProjectAssetsInput);
impl Task for ListReferenceSets {
    type Output = std::result::Result<ReferenceSetList, ReferenceSetError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        let sets = with_projects(|projects| references::prepare_reference_sets(projects))?;
        Ok(sets.list_sets(self.0))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Reference Sets result encoding failed"))
    }
}
#[napi]
pub fn list_reference_sets(input: String) -> Result<AsyncTask<ListReferenceSets>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid Reference Set list input"))?;
    Ok(AsyncTask::new(ListReferenceSets(input)))
}

pub struct DeleteReferenceSet(DeleteReferenceSetInput);
impl Task for DeleteReferenceSet {
    type Output = std::result::Result<(), ReferenceSetError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        let sets = with_projects(|projects| references::prepare_reference_sets(projects))?;
        Ok(sets.delete_set(self.0))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Reference Set delete result encoding failed"))
    }
}
#[napi]
pub fn delete_reference_set(input: String) -> Result<AsyncTask<DeleteReferenceSet>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid Reference Set delete input"))?;
    Ok(AsyncTask::new(DeleteReferenceSet(input)))
}

pub struct ListReferenceChecks(ListChecksInput);
impl Task for ListReferenceChecks {
    type Output = std::result::Result<Vec<ReferenceCheck>, CheckError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        let checks =
            with_projects(|projects| references::prepare_checks(projects, self.0.project_id))?;
        Ok(checks.and_then(|checks| checks.list(self.0.result_id)))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Reference checks encoding failed"))
    }
}
#[napi]
pub fn list_reference_checks(input: String) -> Result<AsyncTask<ListReferenceChecks>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid Reference checks input"))?;
    Ok(AsyncTask::new(ListReferenceChecks(input)))
}

pub struct AnswerReferenceCheck(AnswerCheckInput);
impl Task for AnswerReferenceCheck {
    type Output = std::result::Result<Vec<ReferenceCheck>, CheckError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        let checks =
            with_projects(|projects| references::prepare_checks(projects, self.0.project_id))?;
        Ok(checks.and_then(|checks| checks.answer(self.0)))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Reference answer encoding failed"))
    }
}
#[napi]
pub fn answer_reference_check(input: String) -> Result<AsyncTask<AnswerReferenceCheck>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid Reference answer input"))?;
    Ok(AsyncTask::new(AnswerReferenceCheck(input)))
}

use gameartcraft_core::ui_kits::{
    DrawNineSliceInput, NineSliceDrawing, NineSliceError, NineSliceMargins, NineSliceMarginsInput,
    SaveNineSliceInput, prepare_nine_slice,
};

pub struct ReadNineSliceMargins(NineSliceMarginsInput);
impl Task for ReadNineSliceMargins {
    type Output = std::result::Result<NineSliceMargins, NineSliceError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        let project = with_projects(|projects| prepare_nine_slice(projects, self.0.project_id))?;
        Ok(project.and_then(|project| project.margins(self.0.clone())))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Nine-slice margins encoding failed"))
    }
}
#[napi]
pub fn read_nine_slice_margins(input: String) -> Result<AsyncTask<ReadNineSliceMargins>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid nine-slice margins input"))?;
    Ok(AsyncTask::new(ReadNineSliceMargins(input)))
}

pub struct SaveNineSliceMargins(SaveNineSliceInput);
impl Task for SaveNineSliceMargins {
    type Output = std::result::Result<NineSliceMargins, NineSliceError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        let project = with_projects(|projects| prepare_nine_slice(projects, self.0.project_id))?;
        Ok(project.and_then(|project| project.save(self.0.clone())))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Nine-slice margins encoding failed"))
    }
}
#[napi]
pub fn save_nine_slice_margins(input: String) -> Result<AsyncTask<SaveNineSliceMargins>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid nine-slice save input"))?;
    Ok(AsyncTask::new(SaveNineSliceMargins(input)))
}

pub struct DrawNineSlice(DrawNineSliceInput);
impl Task for DrawNineSlice {
    type Output = std::result::Result<(NineSliceDrawing, Vec<u8>), NineSliceError>;
    type JsValue = NativeInspectedPng;
    fn compute(&mut self) -> Result<Self::Output> {
        let project = with_projects(|projects| prepare_nine_slice(projects, self.0.project_id))?;
        Ok(project.and_then(|project| project.draw(self.0)))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        let result = serde_json::to_string(&output.as_ref().map(|(metadata, _)| metadata))
            .map_err(|_| Error::from_reason("Nine-slice drawing encoding failed"))?;
        Ok(NativeInspectedPng {
            result,
            png: output.ok().map(|(_, png)| display_png(png)),
        })
    }
}
#[napi]
pub fn draw_nine_slice(input: String) -> Result<AsyncTask<DrawNineSlice>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid nine-slice drawing input"))?;
    Ok(AsyncTask::new(DrawNineSlice(input)))
}

use gameartcraft_core::vfx::{
    Pictured, SaveVfxEditInput, VfxCandidate, VfxCandidatesInput, VfxEdit, VfxEditInput, VfxEffect,
    VfxEffectInput, VfxError, VfxSendPreview, VfxSendPreviewInput, prepare_vfx,
};

fn vfx_pictures<T>(
    metadata: serde_json::Result<String>,
    output: std::result::Result<Pictured<T>, VfxError>,
) -> Result<NativeClipPreview> {
    Ok(NativeClipPreview {
        metadata: metadata.map_err(|_| Error::from_reason("Effect encoding failed"))?,
        pngs: output
            .map(|output| output.pictures.into_values().map(display_png).collect())
            .unwrap_or_default(),
    })
}

pub struct PreviewVfxSend(VfxSendPreviewInput);
impl Task for PreviewVfxSend {
    type Output = std::result::Result<Pictured<VfxSendPreview>, VfxError>;
    type JsValue = NativeClipPreview;
    fn compute(&mut self) -> Result<Self::Output> {
        let project = with_projects(|projects| prepare_vfx(projects, self.0.project_id))?;
        Ok(project.and_then(|project| project.send_preview(self.0.clone())))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        vfx_pictures(serde_json::to_string(&output), output)
    }
}
#[napi]
pub fn preview_vfx_send(input: String) -> Result<AsyncTask<PreviewVfxSend>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid effect request input"))?;
    Ok(AsyncTask::new(PreviewVfxSend(input)))
}

pub struct ListVfxCandidates(VfxCandidatesInput);
impl Task for ListVfxCandidates {
    type Output = std::result::Result<Vec<VfxCandidate>, VfxError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        let project = with_projects(|projects| prepare_vfx(projects, self.0.project_id))?;
        Ok(project.and_then(|project| project.candidates(self.0)))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        serde_json::to_string(&output).map_err(|_| Error::from_reason("Effect encoding failed"))
    }
}
#[napi]
pub fn list_vfx_candidates(input: String) -> Result<AsyncTask<ListVfxCandidates>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid effect list input"))?;
    Ok(AsyncTask::new(ListVfxCandidates(input)))
}

pub struct OpenVfxEffect(VfxEffectInput);
impl Task for OpenVfxEffect {
    type Output = std::result::Result<Pictured<VfxEffect>, VfxError>;
    type JsValue = NativeClipPreview;
    fn compute(&mut self) -> Result<Self::Output> {
        let project = with_projects(|projects| prepare_vfx(projects, self.0.project_id))?;
        Ok(project.and_then(|project| project.open(self.0)))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        vfx_pictures(serde_json::to_string(&output), output)
    }
}
#[napi]
pub fn open_vfx_effect(input: String) -> Result<AsyncTask<OpenVfxEffect>> {
    let input =
        serde_json::from_str(&input).map_err(|_| Error::from_reason("Invalid effect input"))?;
    Ok(AsyncTask::new(OpenVfxEffect(input)))
}

pub struct PreviewVfxEdit(VfxEditInput);
impl Task for PreviewVfxEdit {
    type Output = std::result::Result<Pictured<VfxEdit>, VfxError>;
    type JsValue = NativeClipPreview;
    fn compute(&mut self) -> Result<Self::Output> {
        let project = with_projects(|projects| prepare_vfx(projects, self.0.project_id))?;
        Ok(project.and_then(|project| project.preview_edit(self.0)))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        vfx_pictures(serde_json::to_string(&output), output)
    }
}
#[napi]
pub fn preview_vfx_edit(input: String) -> Result<AsyncTask<PreviewVfxEdit>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid effect edit input"))?;
    Ok(AsyncTask::new(PreviewVfxEdit(input)))
}

pub struct SaveVfxEdit(SaveVfxEditInput);
impl Task for SaveVfxEdit {
    type Output = std::result::Result<VfxCandidate, VfxError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        let project = with_projects(|projects| prepare_vfx(projects, self.0.project_id))?;
        Ok(project.and_then(|project| project.save_edit(self.0)))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        serde_json::to_string(&output).map_err(|_| Error::from_reason("Effect encoding failed"))
    }
}
#[napi]
pub fn save_vfx_edit(input: String) -> Result<AsyncTask<SaveVfxEdit>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid effect save input"))?;
    Ok(AsyncTask::new(SaveVfxEdit(input)))
}

use gameartcraft_core::styles::{
    GetStyleProfileInput, SaveStyleProfileInput, StyleProfile, StyleProfileError,
};

pub struct SaveStyleProfile(SaveStyleProfileInput);
impl Task for SaveStyleProfile {
    type Output = std::result::Result<StyleProfile, StyleProfileError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        let styles = with_projects(|projects| styles::prepare_styles(projects))?;
        Ok(styles.save_style_profile(self.0.clone()))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Style Profile result encoding failed"))
    }
}
#[napi]
pub fn save_style_profile(input: String) -> Result<AsyncTask<SaveStyleProfile>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid Style Profile input"))?;
    Ok(AsyncTask::new(SaveStyleProfile(input)))
}

pub struct GetStyleProfile(GetStyleProfileInput);
impl Task for GetStyleProfile {
    type Output = std::result::Result<Option<StyleProfile>, StyleProfileError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        let styles = with_projects(|projects| styles::prepare_styles(projects))?;
        Ok(styles.get_style_profile(self.0))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Style Profile result encoding failed"))
    }
}
#[napi]
pub fn get_style_profile(input: String) -> Result<AsyncTask<GetStyleProfile>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid Style Profile input"))?;
    Ok(AsyncTask::new(GetStyleProfile(input)))
}

use gameartcraft_core::editing::{
    self, ApplyPaletteLockInput, PaletteLockError, PaletteLockResult,
};

pub struct ApplyPaletteLock(ApplyPaletteLockInput, ActionId);
impl Task for ApplyPaletteLock {
    type Output = std::result::Result<PaletteLockResult, PaletteLockError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_palette_lock(projects, self.0))?
                .and_then(|operation| operation.run(self.1)),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Palette lock result encoding failed"))
    }
}
#[napi]
pub fn apply_palette_lock(
    input: String,
    action_id: Option<String>,
) -> Result<AsyncTask<ApplyPaletteLock>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid palette lock input"))?;
    Ok(AsyncTask::new(ApplyPaletteLock(
        input,
        parse_action_id(action_id)?,
    )))
}
pub struct ListPaletteLockResults(ProjectAssetsInput);
impl Task for ListPaletteLockResults {
    type Output = std::result::Result<Vec<PaletteLockResult>, PaletteLockError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        let list = with_projects(|projects| editing::prepare_palette_lock_list(projects, self.0))?;
        Ok(list.and_then(|list| list.run()))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Palette lock list encoding failed"))
    }
}
#[napi]
pub fn list_palette_lock_results(input: String) -> Result<AsyncTask<ListPaletteLockResults>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid palette lock list input"))?;
    Ok(AsyncTask::new(ListPaletteLockResults(input)))
}
pub struct PaletteLockPreview(ImportedSourceInput);
impl Task for PaletteLockPreview {
    type Output = Option<Vec<u8>>;
    type JsValue = Option<napi::bindgen_prelude::Buffer>;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_palette_lock_preview(projects, self.0))?
                .and_then(editing::PaletteLockPreview::run)
                .ok(),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        Ok(output.map(display_png))
    }
}
#[napi]
pub fn palette_lock_preview(input: String) -> Result<AsyncTask<PaletteLockPreview>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid palette lock preview input"))?;
    Ok(AsyncTask::new(PaletteLockPreview(input)))
}

use gameartcraft_core::editing::{
    ApplyPixelGridInput, GridInspection, GridPreview, PixelGridError, PixelGridResult,
    SavePixelGridInput,
};

pub struct InspectPixelGrid(ImportedSourceInput);
impl Task for InspectPixelGrid {
    type Output = std::result::Result<GridInspection, PixelGridError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_grid_source(projects, self.0))?
                .and_then(editing::GridSourceOperation::inspect),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Grid inspection encoding failed"))
    }
}
#[napi]
pub fn inspect_pixel_grid(input: String) -> Result<AsyncTask<InspectPixelGrid>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid grid inspection input"))?;
    Ok(AsyncTask::new(InspectPixelGrid(input)))
}

#[napi(object)]
pub struct NativeGridPreview {
    pub metadata: String,
    pub input_png: Option<napi::bindgen_prelude::Buffer>,
    pub target_png: Option<napi::bindgen_prelude::Buffer>,
}

pub struct PreviewPixelGrid(ApplyPixelGridInput);
impl Task for PreviewPixelGrid {
    type Output = std::result::Result<GridPreview, PixelGridError>;
    type JsValue = NativeGridPreview;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_pixel_grid(projects, self.0))?
                .and_then(editing::PixelGridOperation::preview),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        let (metadata, input_png, target_png) = match output {
            Ok(preview) => (
                Ok(preview.metadata),
                Some(display_png(preview.input_png)),
                Some(display_png(preview.target_png)),
            ),
            Err(error) => (Err(error), None, None),
        };
        Ok(NativeGridPreview {
            metadata: serde_json::to_string(&metadata)
                .map_err(|_| Error::from_reason("Grid preview encoding failed"))?,
            input_png,
            target_png,
        })
    }
}
#[napi]
pub fn preview_pixel_grid(input: String) -> Result<AsyncTask<PreviewPixelGrid>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid grid preview input"))?;
    Ok(AsyncTask::new(PreviewPixelGrid(input)))
}

pub struct ApplyPixelGrid(SavePixelGridInput, ActionId);
impl Task for ApplyPixelGrid {
    type Output = std::result::Result<PixelGridResult, PixelGridError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_pixel_grid(projects, self.0.grid))?.and_then(
                |operation| operation.run_checked(self.0.expected_palette.as_ref(), self.1),
            ),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Grid result encoding failed"))
    }
}
#[napi]
pub fn apply_pixel_grid(
    input: String,
    action_id: Option<String>,
) -> Result<AsyncTask<ApplyPixelGrid>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid grid correction input"))?;
    Ok(AsyncTask::new(ApplyPixelGrid(
        input,
        parse_action_id(action_id)?,
    )))
}

pub struct ListPixelGridResults(ProjectAssetsInput);
impl Task for ListPixelGridResults {
    type Output = std::result::Result<Vec<PixelGridResult>, PixelGridError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_grid_list(projects, self.0))?
                .and_then(editing::GridListOperation::run),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output).map_err(|_| Error::from_reason("Grid list encoding failed"))
    }
}
#[napi]
pub fn list_pixel_grid_results(input: String) -> Result<AsyncTask<ListPixelGridResults>> {
    let input =
        serde_json::from_str(&input).map_err(|_| Error::from_reason("Invalid grid list input"))?;
    Ok(AsyncTask::new(ListPixelGridResults(input)))
}

pub struct PixelGridPreview(ImportedSourceInput, bool);
impl Task for PixelGridPreview {
    type Output = Option<Vec<u8>>;
    type JsValue = Option<napi::bindgen_prelude::Buffer>;
    fn compute(&mut self) -> Result<Self::Output> {
        if self.1 {
            Ok(
                with_projects(|projects| editing::prepare_grid_source(projects, self.0))?
                    .and_then(editing::GridSourceOperation::preview)
                    .ok(),
            )
        } else {
            Ok(
                with_projects(|projects| editing::prepare_grid_result_preview(projects, self.0))?
                    .and_then(editing::GridResultPreview::run)
                    .ok(),
            )
        }
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        Ok(output.map(display_png))
    }
}
#[napi]
pub fn grid_input_preview(input: String) -> Result<AsyncTask<PixelGridPreview>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid grid input preview request"))?;
    Ok(AsyncTask::new(PixelGridPreview(input, true)))
}
#[napi]
pub fn pixel_grid_preview(input: String) -> Result<AsyncTask<PixelGridPreview>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid grid result preview input"))?;
    Ok(AsyncTask::new(PixelGridPreview(input, false)))
}

use gameartcraft_core::editing::{ApplyHdResizeInput, HdResizeError, HdResizeResult};

pub struct ApplyHdResize(ApplyHdResizeInput, ActionId);
impl Task for ApplyHdResize {
    type Output = std::result::Result<HdResizeResult, HdResizeError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_hd_resize(projects, self.0))?
                .and_then(|operation| operation.run(self.1)),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        serde_json::to_string(&output).map_err(|_| Error::from_reason("HD resize encoding failed"))
    }
}
#[napi]
pub fn apply_hd_resize(
    input: String,
    action_id: Option<String>,
) -> Result<AsyncTask<ApplyHdResize>> {
    let input =
        serde_json::from_str(&input).map_err(|_| Error::from_reason("Invalid HD resize input"))?;
    Ok(AsyncTask::new(ApplyHdResize(
        input,
        parse_action_id(action_id)?,
    )))
}

pub struct NativeHdResizePreview(ImportedSourceInput);
impl Task for NativeHdResizePreview {
    type Output = Option<Vec<u8>>;
    type JsValue = Option<napi::bindgen_prelude::Buffer>;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_hd_resize_preview(projects, self.0))?
                .and_then(editing::HdResizePreview::run)
                .ok(),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        Ok(output.map(display_png))
    }
}
#[napi]
pub fn hd_resize_preview(input: String) -> Result<AsyncTask<NativeHdResizePreview>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid HD resize preview input"))?;
    Ok(AsyncTask::new(NativeHdResizePreview(input)))
}

use gameartcraft_core::editing::{ApplyIntegerScaleInput, IntegerScaleError, IntegerScaleResult};

pub struct ApplyIntegerScale(ApplyIntegerScaleInput, ActionId);
impl Task for ApplyIntegerScale {
    type Output = std::result::Result<IntegerScaleResult, IntegerScaleError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_integer_scale(projects, self.0))?
                .and_then(|operation| operation.run(self.1)),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Integer scale encoding failed"))
    }
}
#[napi]
pub fn apply_integer_scale(
    input: String,
    action_id: Option<String>,
) -> Result<AsyncTask<ApplyIntegerScale>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid integer scale input"))?;
    Ok(AsyncTask::new(ApplyIntegerScale(
        input,
        parse_action_id(action_id)?,
    )))
}

#[napi(object)]
pub struct NativeScaleRemovalPreview {
    pub metadata: String,
    pub png: Option<napi::bindgen_prelude::Buffer>,
}

pub struct PreviewScaleRemoval(ImportedSourceInput);
impl Task for PreviewScaleRemoval {
    type Output = std::result::Result<editing::ScaleRemovalPreview, IntegerScaleError>;
    type JsValue = NativeScaleRemovalPreview;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_scale_removal(projects, self.0))?
                .and_then(editing::ScaleRemoval::preview),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        let (metadata, png) = match output {
            Ok(preview) => (Ok(preview.metadata), Some(display_png(preview.png))),
            Err(error) => (Err(error), None),
        };
        Ok(NativeScaleRemovalPreview {
            metadata: serde_json::to_string(&metadata)
                .map_err(|_| Error::from_reason("Scale removal preview encoding failed"))?,
            png,
        })
    }
}

#[napi]
pub fn preview_scale_removal(input: String) -> Result<AsyncTask<PreviewScaleRemoval>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid scale removal preview input"))?;
    Ok(AsyncTask::new(PreviewScaleRemoval(input)))
}

pub struct RemoveIntegerScale(ImportedSourceInput, ActionId, String);
impl Task for RemoveIntegerScale {
    type Output = std::result::Result<Candidate, IntegerScaleError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_scale_removal(projects, self.0))?
                .and_then(|operation| operation.run(self.1, &self.2)),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Scale removal result encoding failed"))
    }
}

#[napi]
pub fn remove_integer_scale(
    input: String,
    action_id: Option<String>,
    expected_sha256: String,
) -> Result<AsyncTask<RemoveIntegerScale>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid scale removal input"))?;
    Ok(AsyncTask::new(RemoveIntegerScale(
        input,
        parse_action_id(action_id)?,
        expected_sha256,
    )))
}

pub struct ListIntegerScaleResults(ImportedSourceInput);
impl Task for ListIntegerScaleResults {
    type Output = std::result::Result<Vec<IntegerScaleResult>, IntegerScaleError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_integer_scale_preview(projects, self.0))?
                .and_then(editing::IntegerScaleRead::list),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Integer scale list encoding failed"))
    }
}
#[napi]
pub fn list_integer_scale_results(input: String) -> Result<AsyncTask<ListIntegerScaleResults>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid integer scale list input"))?;
    Ok(AsyncTask::new(ListIntegerScaleResults(input)))
}

pub struct IntegerScalePreview(ImportedSourceInput);
impl Task for IntegerScalePreview {
    type Output = Option<Vec<u8>>;
    type JsValue = Option<napi::bindgen_prelude::Buffer>;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_integer_scale_preview(projects, self.0))?
                .and_then(editing::IntegerScaleRead::run)
                .ok(),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        Ok(output.map(display_png))
    }
}
#[napi]
pub fn integer_scale_preview(input: String) -> Result<AsyncTask<IntegerScalePreview>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid integer scale preview input"))?;
    Ok(AsyncTask::new(IntegerScalePreview(input)))
}

use gameartcraft_core::exports::{self, ExportInspectionError, InspectedPng};

#[napi(object)]
pub struct NativeInspectedPng {
    pub result: String,
    pub png: Option<napi::bindgen_prelude::Buffer>,
}

#[napi(object)]
pub struct NativeInspectedExportPng {
    pub result: String,
    pub png: Option<napi::bindgen_prelude::Buffer>,
    pub matches_written_png: Option<bool>,
}

enum ExportPngSelection {
    Chosen {
        input: ProjectAssetsInput,
        path: PathBuf,
    },
    Written(exports::ExportReceiptInput),
}

pub struct InspectExportPng(ExportPngSelection);

impl Task for InspectExportPng {
    type Output = std::result::Result<(InspectedPng, Option<bool>), ExportInspectionError>;
    type JsValue = NativeInspectedExportPng;

    fn compute(&mut self) -> Result<Self::Output> {
        match &self.0 {
            ExportPngSelection::Chosen { input, path } => {
                Ok(
                    with_projects(|projects| exports::prepare_png_inspection(projects, *input))?
                        .and_then(|inspection| inspection.run_with_receipt(path))
                        .map(|file| (file, None)),
                )
            }
            ExportPngSelection::Written(input) => Ok(with_projects(|projects| {
                exports::prepare_export_history(projects, input.project_id)
            })?
            .map_err(|_| ExportInspectionError::ProjectRequired)
            .and_then(|history| history.open(input.export_id))
            .map(|(file, matches)| (file, Some(matches)))),
        }
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        let result = serde_json::to_string(&output.as_ref().map(|(file, _)| file))
            .map_err(|_| Error::from_reason("Export inspection encoding failed"))?;
        let (png, matches_written_png) = output
            .ok()
            .map(|(file, matches)| (Some(display_png(file.png)), matches))
            .unwrap_or_default();
        Ok(NativeInspectedExportPng {
            result,
            png,
            matches_written_png,
        })
    }
}

#[napi]
pub fn inspect_export_png(input: String, path: String) -> Result<AsyncTask<InspectExportPng>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid export inspection input"))?;
    Ok(AsyncTask::new(InspectExportPng(
        ExportPngSelection::Chosen {
            input,
            path: PathBuf::from(path),
        },
    )))
}

#[napi]
pub fn open_written_png(input: String) -> Result<AsyncTask<InspectExportPng>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid export receipt input"))?;
    Ok(AsyncTask::new(InspectExportPng(
        ExportPngSelection::Written(input),
    )))
}

pub struct ListExports(exports::ListExportsInput);

impl Task for ListExports {
    type Output = std::result::Result<exports::ExportHistoryList, exports::ExportHistoryError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| exports::prepare_export_history(projects, self.0.project_id))?
                .and_then(|history| history.list(self.0.asset_id)),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("PNG export history encoding failed"))
    }
}

#[napi]
pub fn list_exports(input: String) -> Result<AsyncTask<ListExports>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid export history input"))?;
    Ok(AsyncTask::new(ListExports(input)))
}

pub struct GetExportReceipt(exports::ExportReceiptInput, bool);

impl Task for GetExportReceipt {
    type Output =
        std::result::Result<Option<exports::ExportReceiptDestination>, exports::ExportHistoryError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| exports::prepare_export_history(projects, self.0.project_id))?
                .and_then(|history| history.destination_receipt(self.0.export_id, self.1)),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("PNG export receipt encoding failed"))
    }
}

#[napi]
pub fn get_export_receipt(
    input: String,
    verify_replacement: bool,
) -> Result<AsyncTask<GetExportReceipt>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid export receipt input"))?;
    Ok(AsyncTask::new(GetExportReceipt(input, verify_replacement)))
}

pub struct GetExportSaveFolder(ProjectAssetsInput, Vec<PathBuf>);

impl Task for GetExportSaveFolder {
    type Output =
        std::result::Result<Option<exports::ExportSaveFolder>, exports::ExportHistoryError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| exports::prepare_export_history(projects, self.0.project_id))?
                .and_then(|history| history.save_folder(&self.1)),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("PNG export save folder encoding failed"))
    }
}

#[napi]
pub fn get_export_save_folder(
    input: String,
    fallback_folders: Vec<String>,
) -> Result<AsyncTask<GetExportSaveFolder>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid export save folder input"))?;
    Ok(AsyncTask::new(GetExportSaveFolder(
        input,
        fallback_folders.into_iter().map(PathBuf::from).collect(),
    )))
}

pub struct CheckExportDestination(ProjectAssetsInput, PathBuf);

impl Task for CheckExportDestination {
    type Output = std::result::Result<(), exports::PngExportError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| exports::prepare_export_history(projects, self.0.project_id))?
                .map_err(|_| exports::PngExportError::ProjectRequired)
                .and_then(|history| history.check_destination(&self.1)),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("PNG export destination check encoding failed"))
    }
}

#[napi]
pub fn check_export_destination(
    input: String,
    file: String,
) -> Result<AsyncTask<CheckExportDestination>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid export destination check input"))?;
    Ok(AsyncTask::new(CheckExportDestination(
        input,
        PathBuf::from(file),
    )))
}

pub struct PrepareExportPng(exports::WritePngInput);

impl Task for PrepareExportPng {
    type Output = std::result::Result<exports::PreparedPng, exports::PngExportError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| exports::prepare_png_export(projects, self.0))?
                .and_then(|export| export.preparation()),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("PNG export preparation encoding failed"))
    }
}

#[napi]
pub fn prepare_export_png(input: String) -> Result<AsyncTask<PrepareExportPng>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid PNG export preparation input"))?;
    Ok(AsyncTask::new(PrepareExportPng(input)))
}

pub struct WriteExportPng {
    input: exports::WritePngInput,
    path: PathBuf,
    confirmed_version: Option<String>,
}

impl Task for WriteExportPng {
    type Output = std::result::Result<exports::WrittenPng, exports::PngExportError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| exports::prepare_png_export(projects, self.input))?
                .and_then(|export| export.run(&self.path, self.confirmed_version.as_deref())),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        serde_json::to_string(&output).map_err(|_| Error::from_reason("PNG export encoding failed"))
    }
}

#[napi]
pub fn write_export_png(
    input: String,
    path: String,
    confirmed_version: Option<String>,
) -> Result<AsyncTask<WriteExportPng>> {
    let input =
        serde_json::from_str(&input).map_err(|_| Error::from_reason("Invalid PNG export input"))?;
    Ok(AsyncTask::new(WriteExportPng {
        input,
        path: PathBuf::from(path),
        confirmed_version,
    }))
}

pub enum GodotTask {
    Target(ProjectAssetsInput),
    InspectTarget(exports::InspectGodotTargetInput, Option<PathBuf>),
    SaveTarget(exports::SaveGodotTargetInput, PathBuf),
    Plan(exports::WritePngInput),
    Deliver(exports::DeliverToGodotInput),
    Clip(exports::GodotClipInput),
    StartClip(exports::StartGodotClipInput),
    AdvanceClip(exports::GodotDeliveryInput),
    ReturnClip(exports::GodotDeliveryInput),
    CheckClip(exports::RecordGodotCheckInput),
    DeliveryPath(exports::GodotDeliveryInput),
    ClipSet(exports::GodotClipSetInput),
    StartClipSet(exports::StartGodotClipSetInput),
    AdvanceClipSet(exports::GodotDeliveryInput),
    ReturnClipSet(exports::GodotDeliveryInput),
    CheckClipSet(exports::RecordGodotCheckInput),
    Tileset(exports::GodotTilesetInput),
    StartTileset(exports::StartGodotTilesetInput),
    AdvanceTileset(exports::GodotDeliveryInput),
    ReturnTileset(exports::GodotDeliveryInput),
    CheckTileset(exports::RecordGodotTilesetCheckInput),
    SentTilesets(exports::SentTilesetsInput),
    UiKit(exports::GodotUiKitInput),
    StartUiKit(exports::StartGodotUiKitInput),
    AdvanceUiKit(exports::GodotDeliveryInput),
    ReturnUiKit(exports::GodotDeliveryInput),
    UiKitPicturePath(exports::GodotUiKitFileInput),
}

impl Task for GodotTask {
    type Output = String;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        let project_id = match self {
            Self::Target(input) => input.project_id,
            Self::InspectTarget(input, _) => input.project_id,
            Self::SaveTarget(input, _) => input.project_id,
            Self::Plan(input) => input.project_id,
            Self::Deliver(input) => input.project_id,
            Self::Clip(input) => input.project_id,
            Self::StartClip(input) => input.project_id,
            Self::AdvanceClip(input)
            | Self::ReturnClip(input)
            | Self::AdvanceClipSet(input)
            | Self::ReturnClipSet(input)
            | Self::DeliveryPath(input) => input.project_id,
            Self::CheckClip(input) | Self::CheckClipSet(input) => input.project_id,
            Self::ClipSet(input) => input.project_id,
            Self::StartClipSet(input) => input.project_id,
            Self::Tileset(input) => input.project_id,
            Self::StartTileset(input) => input.project_id,
            Self::AdvanceTileset(input) | Self::ReturnTileset(input) => input.project_id,
            Self::CheckTileset(input) => input.project_id,
            Self::SentTilesets(input) => input.project_id,
            Self::UiKit(input) => input.project_id,
            Self::StartUiKit(input) => input.project_id,
            Self::AdvanceUiKit(input) | Self::ReturnUiKit(input) => input.project_id,
            Self::UiKitPicturePath(input) => input.project_id,
        };
        let godot = with_projects(|projects| exports::prepare_godot(projects, project_id))?;
        let clips = godot.as_ref().map_err(|error| (*error).into());
        let tilesets = godot
            .as_ref()
            .map_err(|error| exports::GodotTilesetError::from(*error));
        let kits = godot
            .as_ref()
            .map_err(|error| exports::GodotUiKitError::from(*error));
        match self {
            Self::Target(_) => serde_json::to_string(&godot.and_then(|godot| godot.target())),
            Self::InspectTarget(input, picked) => serde_json::to_string(
                &godot.and_then(|godot| godot.inspect(input.folder, picked.as_deref())),
            ),
            Self::SaveTarget(input, picked) => serde_json::to_string(
                &godot.and_then(|godot| godot.save_picked(picked, input.folder)),
            ),
            Self::Plan(input) => serde_json::to_string(
                &godot
                    .map_err(exports::GodotDeliveryError::from)
                    .and_then(|godot| godot.plan(input.revision_id)),
            ),
            Self::Deliver(input) => serde_json::to_string(
                &godot
                    .map_err(exports::GodotDeliveryError::from)
                    .and_then(|godot| godot.deliver(input.revision_id, input.replaces_export_id)),
            ),
            Self::Clip(input) => serde_json::to_string(
                &clips.and_then(|godot| godot.clip(input.asset_id, input.revision_id)),
            ),
            Self::StartClip(input) => {
                serde_json::to_string(&clips.and_then(|godot| godot.start_clip(input)))
            }
            Self::AdvanceClip(input) => serde_json::to_string(
                &clips.and_then(|godot| godot.advance_clip(input.delivery_id)),
            ),
            Self::ReturnClip(input) => {
                serde_json::to_string(&clips.and_then(|godot| godot.return_clip(input.delivery_id)))
            }
            Self::CheckClip(input) => serde_json::to_string(
                &clips.and_then(|godot| godot.record_clip_check(input.delivery_id, input.results)),
            ),
            Self::DeliveryPath(input) => serde_json::to_string(
                &clips.and_then(|godot| godot.delivery_path(input.delivery_id)),
            ),
            Self::ClipSet(input) => {
                serde_json::to_string(&clips.and_then(|godot| godot.clip_set(input)))
            }
            Self::StartClipSet(input) => {
                serde_json::to_string(&clips.and_then(|godot| godot.start_clip_set(input)))
            }
            Self::AdvanceClipSet(input) => serde_json::to_string(
                &clips.and_then(|godot| godot.advance_clip_set(input.delivery_id)),
            ),
            Self::ReturnClipSet(input) => serde_json::to_string(
                &clips.and_then(|godot| godot.return_clip_set(input.delivery_id)),
            ),
            Self::CheckClipSet(input) => {
                serde_json::to_string(&clips.and_then(|godot| {
                    godot.record_clip_set_check(input.delivery_id, input.results)
                }))
            }
            Self::Tileset(input) => serde_json::to_string(
                &tilesets.and_then(|godot| godot.tileset(input.asset_id, input.revision_id)),
            ),
            Self::StartTileset(input) => {
                serde_json::to_string(&tilesets.and_then(|godot| godot.start_tileset(input)))
            }
            Self::AdvanceTileset(input) => serde_json::to_string(
                &tilesets.and_then(|godot| godot.advance_tileset(input.delivery_id)),
            ),
            Self::ReturnTileset(input) => serde_json::to_string(
                &tilesets.and_then(|godot| godot.return_tileset(input.delivery_id)),
            ),
            Self::CheckTileset(input) => serde_json::to_string(
                &tilesets
                    .and_then(|godot| godot.record_tileset_check(input.delivery_id, input.results)),
            ),
            Self::SentTilesets(_) => {
                serde_json::to_string(&tilesets.and_then(|godot| godot.sent_tilesets()))
            }
            Self::UiKit(input) => {
                serde_json::to_string(&kits.and_then(|godot| godot.ui_kit(input.kit_id)))
            }
            Self::StartUiKit(input) => {
                serde_json::to_string(&kits.and_then(|godot| godot.start_ui_kit(input)))
            }
            Self::AdvanceUiKit(input) => serde_json::to_string(
                &kits.and_then(|godot| godot.advance_ui_kit(input.delivery_id)),
            ),
            Self::ReturnUiKit(input) => serde_json::to_string(
                &kits.and_then(|godot| godot.return_ui_kit(input.delivery_id)),
            ),
            Self::UiKitPicturePath(input) => serde_json::to_string(
                &kits.and_then(|godot| godot.ui_kit_picture_path(input.kit_id, input.piece)),
            ),
        }
        .map_err(|_| Error::from_reason("Godot delivery encoding failed"))
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        Ok(output)
    }
}

fn godot_input_error(_: serde_json::Error) -> Error {
    Error::from_reason("Invalid Godot delivery input")
}

#[napi]
pub fn get_godot_target(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::Target(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn inspect_godot_target(input: String, picked: Option<String>) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::InspectTarget(
        serde_json::from_str(&input).map_err(godot_input_error)?,
        picked.map(PathBuf::from),
    )))
}

#[napi]
pub fn save_godot_target(input: String, root: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::SaveTarget(
        serde_json::from_str(&input).map_err(godot_input_error)?,
        PathBuf::from(root),
    )))
}

#[napi]
pub fn plan_godot_delivery(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::Plan(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn deliver_to_godot(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::Deliver(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn godot_clip(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::Clip(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn start_godot_clip(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::StartClip(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn advance_godot_clip(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::AdvanceClip(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn return_godot_clip(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::ReturnClip(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn record_godot_check(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::CheckClip(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn godot_delivery_path(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::DeliveryPath(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn godot_clip_set(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::ClipSet(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn start_godot_clip_set(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::StartClipSet(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn advance_godot_clip_set(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::AdvanceClipSet(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn return_godot_clip_set(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::ReturnClipSet(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn record_godot_clip_set_check(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::CheckClipSet(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn godot_tileset(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::Tileset(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn start_godot_tileset(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::StartTileset(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn advance_godot_tileset(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::AdvanceTileset(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn return_godot_tileset(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::ReturnTileset(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn record_godot_tileset_check(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::CheckTileset(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn sent_tilesets(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::SentTilesets(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn godot_ui_kit(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::UiKit(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn start_godot_ui_kit(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::StartUiKit(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn advance_godot_ui_kit(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::AdvanceUiKit(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn return_godot_ui_kit(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::ReturnUiKit(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

#[napi]
pub fn godot_ui_kit_picture_path(input: String) -> Result<AsyncTask<GodotTask>> {
    Ok(AsyncTask::new(GodotTask::UiKitPicturePath(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

pub struct GodotTilesetPicture(exports::GodotTilesetInput);
impl Task for GodotTilesetPicture {
    type Output =
        std::result::Result<(exports::GodotTilesetPicture, Vec<u8>), exports::GodotTilesetError>;
    type JsValue = NativeInspectedPng;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| exports::prepare_godot(projects, self.0.project_id))?
                .map_err(exports::GodotTilesetError::from)
                .and_then(|godot| godot.tileset_picture(self.0.asset_id, self.0.revision_id)),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        let result = serde_json::to_string(&output.as_ref().map(|(metadata, _)| metadata))
            .map_err(|_| Error::from_reason("Godot tileset picture encoding failed"))?;
        Ok(NativeInspectedPng {
            result,
            png: output.ok().map(|(_, png)| display_png(png)),
        })
    }
}

#[napi]
pub fn godot_tileset_picture(input: String) -> Result<AsyncTask<GodotTilesetPicture>> {
    Ok(AsyncTask::new(GodotTilesetPicture(
        serde_json::from_str(&input).map_err(godot_input_error)?,
    )))
}

pub struct ApproveCandidate(assets::ApprovalInput);
impl Task for ApproveCandidate {
    type Output = std::result::Result<assets::Approval, assets::ApprovalError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| assets::prepare_approval(projects, self.0.clone()))?
                .and_then(assets::ApprovalOperation::run),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output).map_err(|_| Error::from_reason("Approval encoding failed"))
    }
}

#[napi]
pub fn approve_candidate(input: String) -> Result<AsyncTask<ApproveCandidate>> {
    let input =
        serde_json::from_str(&input).map_err(|_| Error::from_reason("Invalid approval input"))?;
    Ok(AsyncTask::new(ApproveCandidate(input)))
}

use gameartcraft_core::editing::{
    ApplyBackgroundInput, BackgroundCandidateError, BackgroundInspection,
    BackgroundInspectionInput, BackgroundResult,
};
pub struct InspectBackground(BackgroundInspectionInput);
impl Task for InspectBackground {
    type Output = std::result::Result<BackgroundInspection, BackgroundCandidateError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(with_projects(|projects| {
            editing::prepare_background_read(
                projects,
                ImportedSourceInput {
                    project_id: self.0.project_id,
                    result_id: self.0.result_id,
                },
            )
        })?
        .and_then(|read| read.inspect_with_color(self.0.chroma_key_color)))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Background inspection encoding failed"))
    }
}
#[napi]
pub fn inspect_background(input: String) -> Result<AsyncTask<InspectBackground>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid background inspection input"))?;
    Ok(AsyncTask::new(InspectBackground(input)))
}

pub struct ApplyBackground(ApplyBackgroundInput, ActionId);
impl Task for ApplyBackground {
    type Output = std::result::Result<BackgroundResult, BackgroundCandidateError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_background_operation(projects, self.0))?
                .and_then(|operation| operation.run(self.1)),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Background result encoding failed"))
    }
}
#[napi]
pub fn apply_background(
    input: String,
    action_id: Option<String>,
) -> Result<AsyncTask<ApplyBackground>> {
    let input =
        serde_json::from_str(&input).map_err(|_| Error::from_reason("Invalid background input"))?;
    Ok(AsyncTask::new(ApplyBackground(
        input,
        parse_action_id(action_id)?,
    )))
}

pub struct ListBackgroundResults(ProjectAssetsInput);
impl Task for ListBackgroundResults {
    type Output = std::result::Result<Vec<BackgroundResult>, BackgroundCandidateError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_background_list(projects, self.0))?
                .and_then(editing::BackgroundList::run),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Background list encoding failed"))
    }
}
#[napi]
pub fn list_background_results(input: String) -> Result<AsyncTask<ListBackgroundResults>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid background list input"))?;
    Ok(AsyncTask::new(ListBackgroundResults(input)))
}

pub struct BackgroundPreview(ImportedSourceInput);
impl Task for BackgroundPreview {
    type Output = Option<Vec<u8>>;
    type JsValue = Option<napi::bindgen_prelude::Buffer>;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_background_read(projects, self.0))?
                .and_then(editing::BackgroundRead::preview)
                .ok(),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        Ok(output.map(display_png))
    }
}
#[napi]
pub fn background_preview(input: String) -> Result<AsyncTask<BackgroundPreview>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid background preview input"))?;
    Ok(AsyncTask::new(BackgroundPreview(input)))
}

use gameartcraft_core::editing::{AlphaThresholdInput, BackgroundImagePreview};

#[napi(object)]
pub struct NativeBackgroundImagePreview {
    pub metadata: String,
    pub png: Option<napi::bindgen_prelude::Buffer>,
    pub separate_pieces_png: Option<napi::bindgen_prelude::Buffer>,
    pub enclosed_marks: Option<String>,
}

fn encode_background_preview(
    output: std::result::Result<BackgroundImagePreview, BackgroundCandidateError>,
) -> Result<NativeBackgroundImagePreview> {
    let (metadata, png, separate_pieces_png, enclosed_marks) = match output {
        Ok(preview) => (
            Ok(preview.metadata),
            Some(display_png(preview.png)),
            preview.separate_pieces_png.map(display_png),
            (!preview.enclosed_marks.is_empty())
                .then(|| serde_json::to_string(&preview.enclosed_marks))
                .transpose()
                .map_err(|_| Error::from_reason("Background marks encoding failed"))?,
        ),
        Err(error) => (Err(error), None, None, None),
    };
    Ok(NativeBackgroundImagePreview {
        metadata: serde_json::to_string(&metadata)
            .map_err(|_| Error::from_reason("Background preview encoding failed"))?,
        png,
        separate_pieces_png,
        enclosed_marks,
    })
}

pub struct PreviewBackgroundCutout(ApplyBackgroundInput);
impl Task for PreviewBackgroundCutout {
    type Output = std::result::Result<BackgroundImagePreview, BackgroundCandidateError>;
    type JsValue = NativeBackgroundImagePreview;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_background_operation(projects, self.0))?
                .and_then(editing::BackgroundOperation::preview),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        encode_background_preview(output)
    }
}

#[napi]
pub fn preview_background_cutout(input: String) -> Result<AsyncTask<PreviewBackgroundCutout>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid background cutout preview input"))?;
    Ok(AsyncTask::new(PreviewBackgroundCutout(input)))
}

pub struct PreviewAlphaThreshold(AlphaThresholdInput);
impl Task for PreviewAlphaThreshold {
    type Output = std::result::Result<BackgroundImagePreview, BackgroundCandidateError>;
    type JsValue = NativeBackgroundImagePreview;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_alpha_threshold(projects, self.0))?
                .and_then(editing::AlphaThresholdOperation::preview),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        encode_background_preview(output)
    }
}

#[napi]
pub fn preview_alpha_threshold(input: String) -> Result<AsyncTask<PreviewAlphaThreshold>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid alpha threshold input"))?;
    Ok(AsyncTask::new(PreviewAlphaThreshold(input)))
}

pub struct ApplyAlphaThreshold(AlphaThresholdInput, ActionId);
impl Task for ApplyAlphaThreshold {
    type Output = std::result::Result<BackgroundResult, BackgroundCandidateError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_alpha_threshold(projects, self.0))?
                .and_then(|operation| operation.run(self.1)),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Alpha threshold result encoding failed"))
    }
}

#[napi]
pub fn apply_alpha_threshold(
    input: String,
    action_id: Option<String>,
) -> Result<AsyncTask<ApplyAlphaThreshold>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid alpha threshold input"))?;
    Ok(AsyncTask::new(ApplyAlphaThreshold(
        input,
        parse_action_id(action_id)?,
    )))
}

use gameartcraft_core::editing::{
    ColorVariantError, ColorVariantInput, ColorVariantPreview, SaveColorVariantInput,
};

#[napi(object)]
pub struct NativeColorVariantPreview {
    pub metadata: String,
    pub png: Option<napi::bindgen_prelude::Buffer>,
    pub matches_png: Option<napi::bindgen_prelude::Buffer>,
}

pub struct PreviewColorVariant(ColorVariantInput);
impl Task for PreviewColorVariant {
    type Output = std::result::Result<ColorVariantPreview, ColorVariantError>;
    type JsValue = NativeColorVariantPreview;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_color_variant(projects, self.0.clone()))?
                .and_then(editing::ColorVariantOperation::preview),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        let (metadata, png, matches_png) = match output {
            Ok(preview) => (
                Ok(preview.metadata),
                Some(display_png(preview.png)),
                Some(display_png(preview.matches_png)),
            ),
            Err(error) => (Err(error), None, None),
        };
        Ok(NativeColorVariantPreview {
            metadata: serde_json::to_string(&metadata)
                .map_err(|_| Error::from_reason("Color variant preview encoding failed"))?,
            png,
            matches_png,
        })
    }
}
#[napi]
pub fn preview_color_variant(input: String) -> Result<AsyncTask<PreviewColorVariant>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid color variant input"))?;
    Ok(AsyncTask::new(PreviewColorVariant(input)))
}

pub struct ApplyColorVariant(SaveColorVariantInput, ActionId);
impl Task for ApplyColorVariant {
    type Output = std::result::Result<gameartcraft_core::assets::Candidate, ColorVariantError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(with_projects(|projects| {
            editing::prepare_color_variant(projects, self.0.input.clone())
        })?
        .and_then(|op| op.run(&self.0.expected_sha256, self.1)))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Color variant result encoding failed"))
    }
}
#[napi]
pub fn apply_color_variant(
    input: String,
    action_id: Option<String>,
) -> Result<AsyncTask<ApplyColorVariant>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid color variant apply input"))?;
    Ok(AsyncTask::new(ApplyColorVariant(
        input,
        parse_action_id(action_id)?,
    )))
}

pub struct ListColorVariants(ImportedSourceInput);
impl Task for ListColorVariants {
    type Output = std::result::Result<Vec<gameartcraft_core::assets::Candidate>, ColorVariantError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_color_variant_read(projects, self.0))?
                .and_then(editing::ColorVariantRead::list),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Color variant list encoding failed"))
    }
}
#[napi]
pub fn list_color_variants(input: String) -> Result<AsyncTask<ListColorVariants>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid color variant list input"))?;
    Ok(AsyncTask::new(ListColorVariants(input)))
}

pub struct SavedColorVariantPreview(ImportedSourceInput);
impl Task for SavedColorVariantPreview {
    type Output = Option<Vec<u8>>;
    type JsValue = Option<napi::bindgen_prelude::Buffer>;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_color_variant_read(projects, self.0))?
                .and_then(editing::ColorVariantRead::preview)
                .ok(),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        Ok(output.map(display_png))
    }
}
#[napi]
pub fn color_variant_preview(input: String) -> Result<AsyncTask<SavedColorVariantPreview>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid saved color variant input"))?;
    Ok(AsyncTask::new(SavedColorVariantPreview(input)))
}

use gameartcraft_core::editing::{
    ApplyPaletteRemapInput, PaletteRemapError, PaletteRemapInput, PaletteRemapPreview,
    PaletteRemapResult,
};

#[napi(object)]
pub struct NativePaletteRemapPreview {
    pub metadata: String,
    pub before_png: Option<napi::bindgen_prelude::Buffer>,
    pub after_png: Option<napi::bindgen_prelude::Buffer>,
}

pub struct PreviewPaletteRemap(PaletteRemapInput);
impl Task for PreviewPaletteRemap {
    type Output = std::result::Result<PaletteRemapPreview, PaletteRemapError>;
    type JsValue = NativePaletteRemapPreview;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_palette_remap(projects, self.0))?
                .and_then(editing::PaletteRemapOperation::preview),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        let (metadata, before_png, after_png) = match output {
            Ok(preview) => (
                Ok(serde_json::json!({"sha256": preview.sha256, "changed": preview.changed})),
                Some(display_png(preview.before_png)),
                Some(display_png(preview.after_png)),
            ),
            Err(error) => (Err(error), None, None),
        };
        Ok(NativePaletteRemapPreview {
            metadata: serde_json::to_string(&metadata)
                .map_err(|_| Error::from_reason("Palette remap preview encoding failed"))?,
            before_png,
            after_png,
        })
    }
}
#[napi]
pub fn preview_palette_remap(input: String) -> Result<AsyncTask<PreviewPaletteRemap>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid palette remap preview input"))?;
    Ok(AsyncTask::new(PreviewPaletteRemap(input)))
}

pub struct ApplyPaletteRemap(ApplyPaletteRemapInput, ActionId);
impl Task for ApplyPaletteRemap {
    type Output = std::result::Result<PaletteRemapResult, PaletteRemapError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_palette_remap(projects, self.0.remap))?
                .and_then(|operation| operation.apply(&self.0.expected_sha256, self.1)),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Palette remap result encoding failed"))
    }
}
#[napi]
pub fn apply_palette_remap(
    input: String,
    action_id: Option<String>,
) -> Result<AsyncTask<ApplyPaletteRemap>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid palette remap input"))?;
    Ok(AsyncTask::new(ApplyPaletteRemap(
        input,
        parse_action_id(action_id)?,
    )))
}

pub struct ListPaletteRemapResults(ProjectAssetsInput);
impl Task for ListPaletteRemapResults {
    type Output = std::result::Result<Vec<PaletteRemapResult>, PaletteRemapError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_palette_remap_list(projects, self.0))?
                .and_then(editing::PaletteRemapList::run),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Palette remap list encoding failed"))
    }
}
#[napi]
pub fn list_palette_remap_results(input: String) -> Result<AsyncTask<ListPaletteRemapResults>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid palette remap list input"))?;
    Ok(AsyncTask::new(ListPaletteRemapResults(input)))
}

pub struct ReadPaletteRemapPreview(ImportedSourceInput);
impl Task for ReadPaletteRemapPreview {
    type Output = Option<Vec<u8>>;
    type JsValue = Option<napi::bindgen_prelude::Buffer>;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(with_projects(|projects| {
            editing::prepare_saved_palette_remap_preview(projects, self.0)
        })?
        .and_then(editing::SavedPaletteRemapPreview::run)
        .ok())
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        Ok(output.map(display_png))
    }
}
#[napi]
pub fn palette_remap_preview(input: String) -> Result<AsyncTask<ReadPaletteRemapPreview>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid saved palette remap preview input"))?;
    Ok(AsyncTask::new(ReadPaletteRemapPreview(input)))
}

use gameartcraft_core::editing::{CleanupError, CleanupInput, CleanupPreview, SaveCleanupInput};

#[napi(object)]
pub struct NativeCleanupPreview {
    pub metadata: String,
    pub png: Option<napi::bindgen_prelude::Buffer>,
}

pub struct PreviewCleanup {
    input: CleanupInput,
    undo: bool,
}
impl Task for PreviewCleanup {
    type Output = std::result::Result<CleanupPreview, CleanupError>;
    type JsValue = NativeCleanupPreview;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_cleanup(projects, self.input.clone()))?
                .and_then(|operation| {
                    if self.undo {
                        operation.undo()
                    } else {
                        operation.preview()
                    }
                }),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        let (metadata, png) = match output {
            Ok(preview) => (Ok(preview.metadata), Some(display_png(preview.png))),
            Err(error) => (Err(error), None),
        };
        Ok(NativeCleanupPreview {
            metadata: serde_json::to_string(&metadata)
                .map_err(|_| Error::from_reason("Cleanup preview encoding failed"))?,
            png,
        })
    }
}
#[napi]
pub fn preview_cleanup(input: String) -> Result<AsyncTask<PreviewCleanup>> {
    let input =
        serde_json::from_str(&input).map_err(|_| Error::from_reason("Invalid cleanup input"))?;
    Ok(AsyncTask::new(PreviewCleanup { input, undo: false }))
}
#[napi]
pub fn undo_cleanup(input: String) -> Result<AsyncTask<PreviewCleanup>> {
    let input =
        serde_json::from_str(&input).map_err(|_| Error::from_reason("Invalid cleanup input"))?;
    Ok(AsyncTask::new(PreviewCleanup { input, undo: true }))
}

pub struct ApplyCleanup(SaveCleanupInput, ActionId);
impl Task for ApplyCleanup {
    type Output = std::result::Result<gameartcraft_core::assets::Candidate, CleanupError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_cleanup(projects, self.0.input.clone()))?
                .and_then(|operation| operation.apply(&self.0.expected_sha256, self.1)),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Cleanup save encoding failed"))
    }
}
#[napi]
pub fn apply_cleanup(input: String, action_id: Option<String>) -> Result<AsyncTask<ApplyCleanup>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid cleanup save input"))?;
    Ok(AsyncTask::new(ApplyCleanup(
        input,
        parse_action_id(action_id)?,
    )))
}

pub struct ListCleanupResults(ImportedSourceInput);
impl Task for ListCleanupResults {
    type Output = std::result::Result<Vec<gameartcraft_core::assets::Candidate>, CleanupError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| editing::prepare_cleanup_list(projects, self.0))?
                .and_then(editing::CleanupList::run),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Cleanup list encoding failed"))
    }
}
#[napi]
pub fn list_cleanup_results(input: String) -> Result<AsyncTask<ListCleanupResults>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid cleanup list input"))?;
    Ok(AsyncTask::new(ListCleanupResults(input)))
}

use gameartcraft_core::tilesets::{
    self, ApproveTilesetInput, BuildTerrainInput, DeriveTilesetInput, DrawTerrainInput,
    InspectedTileset, TerrainPicture, TerrainSourceInput, Tileset, TilesetStepResult,
    TilesetWorkError,
};

pub struct ListTilesets(ProjectAssetsInput);
impl Task for ListTilesets {
    type Output = std::result::Result<Vec<Tileset>, TilesetWorkError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| tilesets::prepare_tilesets(projects, self.0.project_id))?
                .and_then(tilesets::ProjectTilesets::list),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Tileset list encoding failed"))
    }
}
#[napi]
pub fn list_tilesets(input: String) -> Result<AsyncTask<ListTilesets>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid tileset list input"))?;
    Ok(AsyncTask::new(ListTilesets(input)))
}

/// The pictures travel next to the metadata, never inside it.
#[napi(object)]
pub struct NativeTilesetInspection {
    pub metadata: String,
    pub image: Option<napi::bindgen_prelude::Buffer>,
    /// Only for a texture.
    pub source: Option<napi::bindgen_prelude::Buffer>,
}

pub struct InspectTileset(ImportedSourceInput);
impl Task for InspectTileset {
    type Output = std::result::Result<InspectedTileset, TilesetWorkError>;
    type JsValue = NativeTilesetInspection;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| tilesets::prepare_tilesets(projects, self.0.project_id))?
                .and_then(|project| project.inspect(self.0.result_id)),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        let (result, image, source) = match output {
            Ok(seen) => (
                Ok(seen.inspection),
                Some(display_png(seen.image)),
                seen.source.map(display_png),
            ),
            Err(error) => (Err(error), None, None),
        };
        let metadata = serde_json::to_string(&result)
            .map_err(|_| Error::from_reason("Tileset inspection encoding failed"))?;
        Ok(NativeTilesetInspection {
            metadata,
            image,
            source,
        })
    }
}
#[napi]
pub fn inspect_tileset(input: String) -> Result<AsyncTask<InspectTileset>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid tileset inspection input"))?;
    Ok(AsyncTask::new(InspectTileset(input)))
}

pub struct CoverTileset(ImportedSourceInput, PathBuf);

impl Task for CoverTileset {
    type Output = std::result::Result<(tilesets::TilesetCover, Vec<u8>), TilesetWorkError>;
    type JsValue = NativeInspectedPng;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| tilesets::prepare_tilesets(projects, self.0.project_id))?
                .and_then(|project| project.cover(self.0.result_id, &self.1)),
        )
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        let result = serde_json::to_string(&output.as_ref().map(|(metadata, _)| metadata))
            .map_err(|_| Error::from_reason("Tileset cover encoding failed"))?;
        Ok(NativeInspectedPng {
            result,
            png: output.ok().map(|(_, png)| display_png(png)),
        })
    }
}

#[napi]
pub fn cover_tileset(input: String, app_data: String) -> Result<AsyncTask<CoverTileset>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid tileset cover input"))?;
    Ok(AsyncTask::new(CoverTileset(input, PathBuf::from(app_data))))
}

pub struct DeriveTileset(DeriveTilesetInput, ActionId);
impl Task for DeriveTileset {
    type Output = TilesetStepResult;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| tilesets::prepare_tilesets(projects, self.0.project_id))?
                .and_then(|project| project.derive(self.0.clone(), self.1))
                .into(),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Tileset step encoding failed"))
    }
}
#[napi]
pub fn derive_tileset(
    input: String,
    action_id: Option<String>,
) -> Result<AsyncTask<DeriveTileset>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid tileset step input"))?;
    let action_id = parse_action_id(action_id)?;
    Ok(AsyncTask::new(DeriveTileset(input, action_id)))
}

pub struct BuildTerrain(BuildTerrainInput, ActionId);
impl Task for BuildTerrain {
    type Output = TilesetStepResult;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| tilesets::prepare_tilesets(projects, self.0.project_id))?
                .and_then(|project| project.build_terrain(self.0.clone(), self.1))
                .into(),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Terrain build encoding failed"))
    }
}
#[napi]
pub fn build_terrain(input: String, action_id: Option<String>) -> Result<AsyncTask<BuildTerrain>> {
    let input =
        serde_json::from_str(&input).map_err(|_| Error::from_reason("Invalid terrain input"))?;
    let action_id = parse_action_id(action_id)?;
    Ok(AsyncTask::new(BuildTerrain(input, action_id)))
}

fn terrain_picture(
    output: std::result::Result<(TerrainPicture, Vec<u8>), TilesetWorkError>,
) -> Result<NativeInspectedPng> {
    let result = serde_json::to_string(&output.as_ref().map(|(metadata, _)| metadata))
        .map_err(|_| Error::from_reason("Terrain picture encoding failed"))?;
    Ok(NativeInspectedPng {
        result,
        png: output.ok().map(|(_, png)| display_png(png)),
    })
}

pub struct DrawTerrain(DrawTerrainInput, ActionId);
impl Task for DrawTerrain {
    type Output = std::result::Result<(TerrainPicture, Vec<u8>), TilesetWorkError>;
    type JsValue = NativeInspectedPng;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| tilesets::prepare_tilesets(projects, self.0.project_id))?
                .and_then(|project| project.draw_terrain(&self.0, self.1)),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        terrain_picture(output)
    }
}
#[napi]
pub fn draw_terrain(input: String, action_id: String) -> Result<AsyncTask<DrawTerrain>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid terrain drawing input"))?;
    Ok(AsyncTask::new(DrawTerrain(
        input,
        parse_action_id(Some(action_id))?,
    )))
}

pub struct TerrainSource(TerrainSourceInput);
impl Task for TerrainSource {
    type Output = std::result::Result<(TerrainPicture, Vec<u8>), TilesetWorkError>;
    type JsValue = NativeInspectedPng;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| tilesets::prepare_tilesets(projects, self.0.project_id))?
                .and_then(|project| project.terrain_source(self.0)),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        terrain_picture(output)
    }
}
#[napi]
pub fn terrain_source(input: String) -> Result<AsyncTask<TerrainSource>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid terrain source input"))?;
    Ok(AsyncTask::new(TerrainSource(input)))
}

pub struct ApproveTileset(ApproveTilesetInput, ActionId);
impl Task for ApproveTileset {
    type Output = std::result::Result<gameartcraft_core::assets::Approval, TilesetWorkError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| tilesets::prepare_tilesets(projects, self.0.project_id))?
                .and_then(|project| project.approve(self.0.clone(), self.1)),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Tileset approval encoding failed"))
    }
}
#[napi]
pub fn approve_tileset(
    input: String,
    action_id: Option<String>,
) -> Result<AsyncTask<ApproveTileset>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid tileset approval input"))?;
    let action_id = parse_action_id(action_id)?;
    Ok(AsyncTask::new(ApproveTileset(input, action_id)))
}

use gameartcraft_core::characters::{
    self, ApproveViewInput, CharacterViews, CharacterViewsInput, RejectViewInput, ViewError,
    ViewPreview, ViewPreviewInput, ViewRejection,
};

pub struct ListCharacterViews(CharacterViewsInput);
impl Task for ListCharacterViews {
    type Output = std::result::Result<CharacterViews, ViewError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| characters::prepare_characters(projects, self.0.project_id))?
                .and_then(|project| project.views(self.0.asset_id)),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Character views encoding failed"))
    }
}
#[napi]
pub fn list_character_views(input: String) -> Result<AsyncTask<ListCharacterViews>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid character views input"))?;
    Ok(AsyncTask::new(ListCharacterViews(input)))
}

pub struct PreviewView(ViewPreviewInput);
impl Task for PreviewView {
    type Output = std::result::Result<ViewPreview, ViewError>;
    type JsValue = NativeInspectedPng;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| characters::prepare_characters(projects, self.0.project_id))?
                .and_then(|project| project.preview(self.0.result_id)),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        let result = serde_json::to_string(&output.as_ref().map(|preview| &preview.metadata))
            .map_err(|_| Error::from_reason("View preview encoding failed"))?;
        Ok(NativeInspectedPng {
            result,
            png: output.ok().map(|preview| display_png(preview.png)),
        })
    }
}
#[napi]
pub fn preview_view(input: String) -> Result<AsyncTask<PreviewView>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid view preview input"))?;
    Ok(AsyncTask::new(PreviewView(input)))
}

pub struct ApproveView(ApproveViewInput, ActionId);
impl Task for ApproveView {
    type Output = std::result::Result<gameartcraft_core::assets::Approval, ViewError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| characters::prepare_characters(projects, self.0.project_id))?
                .and_then(|project| project.approve(self.0.clone(), self.1, jobs().ok())),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("View approval encoding failed"))
    }
}
#[napi]
pub fn approve_view(input: String, action_id: Option<String>) -> Result<AsyncTask<ApproveView>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid view approval input"))?;
    let action_id = parse_action_id(action_id)?;
    Ok(AsyncTask::new(ApproveView(input, action_id)))
}

pub struct RejectView(RejectViewInput);
impl Task for RejectView {
    type Output = std::result::Result<ViewRejection, ViewError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| characters::prepare_characters(projects, self.0.project_id))?
                .and_then(|project| project.reject(self.0.clone())),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("View rejection encoding failed"))
    }
}
#[napi]
pub fn reject_view(input: String) -> Result<AsyncTask<RejectView>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid view rejection input"))?;
    Ok(AsyncTask::new(RejectView(input)))
}

use gameartcraft_core::characters::{
    ApproveDirectionClipInput, CharacterClips, ClipDirectionError, ClipMatchInput,
    ClipMatchPreview, RejectDirectionClipInput, SaveClipMatchInput, SavedClipMatch,
};

pub struct ListCharacterClips(CharacterViewsInput);
impl Task for ListCharacterClips {
    type Output = std::result::Result<CharacterClips, ClipDirectionError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| characters::prepare_characters(projects, self.0.project_id))?
                .map_err(ClipDirectionError::from)
                .and_then(|project| project.clips(self.0.asset_id)),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Character clips encoding failed"))
    }
}
#[napi]
pub fn list_character_clips(input: String) -> Result<AsyncTask<ListCharacterClips>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid character clips input"))?;
    Ok(AsyncTask::new(ListCharacterClips(input)))
}

pub struct ApproveDirectionClip(ApproveDirectionClipInput);
impl Task for ApproveDirectionClip {
    type Output = std::result::Result<ClipDocument, ClipDirectionError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        let jobs = jobs().map_err(|_| Error::from_reason("Clip approval unavailable"))?;
        Ok(
            with_projects(|projects| characters::prepare_characters(projects, self.0.project_id))?
                .map_err(ClipDirectionError::from)
                .and_then(|project| project.approve_clip(self.0.clone(), jobs)),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Clip approval encoding failed"))
    }
}
#[napi]
pub fn approve_direction_clip(input: String) -> Result<AsyncTask<ApproveDirectionClip>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid clip direction approval input"))?;
    Ok(AsyncTask::new(ApproveDirectionClip(input)))
}

pub struct RejectDirectionClip(RejectDirectionClipInput);
impl Task for RejectDirectionClip {
    type Output = std::result::Result<ViewRejection, ClipDirectionError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        Ok(
            with_projects(|projects| characters::prepare_characters(projects, self.0.project_id))?
                .map_err(ClipDirectionError::from)
                .and_then(|project| project.reject_clip(self.0.clone())),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Clip rejection encoding failed"))
    }
}
#[napi]
pub fn reject_direction_clip(input: String) -> Result<AsyncTask<RejectDirectionClip>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid clip rejection input"))?;
    Ok(AsyncTask::new(RejectDirectionClip(input)))
}

pub struct PreviewClipMatch(ClipMatchInput);
impl Task for PreviewClipMatch {
    type Output = std::result::Result<ClipMatchPreview, ClipDirectionError>;
    type JsValue = NativeClipPreview;
    fn compute(&mut self) -> Result<Self::Output> {
        let jobs = jobs().map_err(|_| Error::from_reason("Clip match unavailable"))?;
        Ok(
            with_projects(|projects| characters::prepare_characters(projects, self.0.project_id))?
                .map_err(ClipDirectionError::from)
                .and_then(|project| project.preview_clip_match(&self.0, jobs)),
        )
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        let metadata = serde_json::to_string(&output.as_ref().map(|preview| &preview.clip_match))
            .map_err(|_| Error::from_reason("Clip match encoding failed"))?;
        let pngs = output
            .map(|preview| preview.pngs.into_iter().map(display_png).collect())
            .unwrap_or_default();
        Ok(NativeClipPreview { metadata, pngs })
    }
}
#[napi]
pub fn preview_clip_match(input: String) -> Result<AsyncTask<PreviewClipMatch>> {
    let input =
        serde_json::from_str(&input).map_err(|_| Error::from_reason("Invalid clip match input"))?;
    Ok(AsyncTask::new(PreviewClipMatch(input)))
}

pub struct SaveClipMatch(SaveClipMatchInput);
impl Task for SaveClipMatch {
    type Output = std::result::Result<SavedClipMatch, ClipDirectionError>;
    type JsValue = String;
    fn compute(&mut self) -> Result<Self::Output> {
        let jobs = jobs().map_err(|_| Error::from_reason("Clip match unavailable"))?;
        Ok(with_projects(|projects| {
            characters::prepare_characters(projects, self.0.input.project_id)
        })?
        .map_err(ClipDirectionError::from)
        .and_then(|project| project.save_clip_match(&self.0, jobs)))
    }
    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Saved clip match encoding failed"))
    }
}
#[napi]
pub fn save_clip_match(input: String) -> Result<AsyncTask<SaveClipMatch>> {
    let input = serde_json::from_str(&input)
        .map_err(|_| Error::from_reason("Invalid clip match save input"))?;
    Ok(AsyncTask::new(SaveClipMatch(input)))
}

#[cfg(test)]
mod project_lock_tests;
