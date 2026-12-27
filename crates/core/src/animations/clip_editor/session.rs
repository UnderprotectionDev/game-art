//! Opening, editing and approving clips. Each opened clip stays in memory with
//! its Project, so an edit the disk refused is still there to save again.
use super::{
    catalog::{Catalog, SavedClip},
    changes::changes,
    model::{
        ActiveClipRevision, ApproveAs, ApproveClipInput, ClipAction, ClipAsset, ClipChange,
        ClipDocument, ClipError, ClipList, ClipLoopNote, ClipOrigin, ClipRevisionId, ClipTarget,
        OpenedClip, Point, SpriteSheet, SpriteSheetFile, SpriteSheetInput, Unsaved, WriteFailure,
    },
    picture::{Picture, Pictures},
    sprite_sheet::{Raster, file_name},
    state::{ClipState, Replacements},
    track::track,
};
use crate::{
    assets::valid_asset_name,
    jobs::{CandidatePreview, JobError},
    projects::OwnedProject,
    storage::{
        job_journal::JobJournal,
        project_files::{self, ClipRevision, ClipWriteError, SavedPicture},
    },
};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    sync::{Arc, PoisonError},
};
use time::OffsetDateTime;
use uuid::Uuid;

const MAX_STEPS: usize = 50;

pub(crate) type ClipSessions = HashMap<Uuid, Session>;

/// What the working edit is compared with.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
enum EditBase {
    /// The clip as it was generated, from when the edit began.
    Generated(ClipState),
    Revision(Uuid),
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct WorkingEdit {
    /// Stays the same until an approval takes the edit.
    id: Uuid,
    version: u32,
    base: EditBase,
    state: ClipState,
    undo: Vec<ClipState>,
    redo: Vec<ClipState>,
    loop_note: Option<LoopJudgement>,
}

/// A judgement holds only for the loop point the user looked at.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct LoopJudgement {
    note: ClipLoopNote,
    last: LoopFrame,
    first: LoopFrame,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct LoopFrame {
    frame: u32,
    picture: String,
    duration_ms: u32,
    placed: Point,
}

impl LoopJudgement {
    /// None while fewer than two Frames play.
    fn new(note: ClipLoopNote, state: &ClipState, pictures: &Pictures) -> Option<Self> {
        let mut visible = state.visible().map(|frame| LoopFrame {
            frame: frame.id,
            picture: pictures.of(frame).sha256.clone(),
            duration_ms: frame.duration_ms,
            placed: Point {
                x: frame.placement.pivot.x,
                y: frame.placement.pivot.y + frame.placement.lift,
            },
        });
        let first = visible.next()?;
        Some(Self {
            note,
            last: visible.last()?,
            first,
        })
    }
}

impl WorkingEdit {
    fn new(version: u32, base: EditBase, state: ClipState) -> Self {
        Self {
            id: Uuid::new_v4(),
            version,
            base,
            state,
            undo: Vec::new(),
            redo: Vec::new(),
            loop_note: None,
        }
    }

    fn valid(&self, pictures: &Pictures) -> bool {
        let generated = match &self.base {
            EditBase::Generated(state) => Some(state),
            EditBase::Revision(_) => None,
        };
        self.undo.len() <= MAX_STEPS
            && self.redo.len() <= MAX_STEPS
            && std::iter::once(&self.state)
                .chain(generated)
                .chain(&self.undo)
                .chain(&self.redo)
                .all(|state| state.valid(|pose| pictures.has(pose)))
    }
}

struct Base {
    revision: Option<ClipRevisionId>,
    state: ClipState,
    pictures: Pictures,
    replacements: Replacements,
}

/// Pictures the user applied in clip review after the last approval.
struct Reviewed {
    pictures: Pictures,
    replacements: Replacements,
}

pub(crate) struct Session {
    target: ClipTarget,
    name: String,
    origin: ClipOrigin,
    separate: bool,
    base: Base,
    previous: Option<Base>,
    reviewed: Option<Reviewed>,
    edit: WorkingEdit,
    /// The working edit as the disk has it.
    saved: WorkingEdit,
    failure: Option<WriteFailure>,
    /// The saved edit is damaged or newer. The clip opens without it and stays
    /// read-only, so nothing replaces the file.
    edit_unreadable: bool,
}

/// Where the working edit of a clip being loaded comes from.
enum EditSource<'a> {
    Disk,
    Session(&'a Session),
    /// An approval has just taken it.
    Approved {
        version: u32,
    },
}

impl Session {
    fn clip_id(&self) -> Uuid {
        clip_id(self.target)
    }

    /// The reviewed pictures, unless this state went back to approved ones.
    fn used_review(&self, state: &ClipState) -> Option<&Reviewed> {
        self.reviewed
            .as_ref()
            .filter(|reviewed| state.declined != Some(reviewed.replacements))
    }

    fn pictures(&self, state: &ClipState) -> &Pictures {
        self.used_review(state)
            .map_or(&self.base.pictures, |reviewed| &reviewed.pictures)
    }

    fn changes(&self, state: &ClipState) -> Vec<ClipChange> {
        changes(
            (&self.base.state, &self.base.pictures),
            (state, self.pictures(state)),
        )
    }

    fn document(&self) -> ClipDocument {
        let state = &self.edit.state;
        let pictures = self.pictures(state);
        let base = |base: &Base| track(&base.state, &base.pictures, base.revision);
        ClipDocument {
            target: self.target,
            name: self.name.clone(),
            origin: self.origin,
            picture_size: pictures.size,
            version: self.edit.version,
            base: base(&self.base),
            previous: self.previous.as_ref().map(base),
            edit: track(state, pictures, None),
            changes: self.changes(state),
            unsaved: self.failure.map(|reason| Unsaved {
                reason,
                changes: changes(
                    (&self.saved.state, self.pictures(&self.saved.state)),
                    (state, pictures),
                ),
                saved: self.changes(&self.saved.state),
            }),
            edit_unreadable: self.edit_unreadable,
            can_undo: !self.edit.undo.is_empty(),
            can_redo: !self.edit.redo.is_empty(),
            loop_note: self.edit.loop_note.as_ref().map(|judged| judged.note),
        }
    }

    fn opened(&self) -> OpenedClip {
        let document = self.document();
        let named: std::collections::BTreeSet<_> = [&document.base, &document.edit]
            .into_iter()
            .chain(&document.previous)
            .flat_map(|track| &track.frames)
            .map(|frame| frame.picture.as_str())
            .collect();
        let pictures = std::iter::once(&self.base.pictures)
            .chain(self.previous.as_ref().map(|base| &base.pictures))
            .chain(self.reviewed.as_ref().map(|reviewed| &reviewed.pictures))
            .flat_map(|pictures| pictures.poses.iter().flatten())
            .filter(|picture| named.contains(picture.sha256.as_str()))
            .map(|picture| (picture.sha256.clone(), picture.png.clone()))
            .collect();
        OpenedClip { document, pictures }
    }

    fn drop_outdated_note(&mut self) {
        let state = &self.edit.state;
        let judged = self.edit.loop_note.as_ref();
        if judged.is_some_and(|judged| {
            LoopJudgement::new(judged.note, state, self.pictures(state)).as_ref() != Some(judged)
        }) {
            self.edit.loop_note = None;
        }
    }

    /// Applies one action in memory. False when nothing changed.
    fn apply(&mut self, action: ClipAction) -> Result<bool, ClipError> {
        let next = match action {
            ClipAction::Save => return Ok(false),
            ClipAction::DropUnsaved => {
                if self.failure.take().is_some() {
                    let version = self.edit.version + 1;
                    self.edit = WorkingEdit {
                        version,
                        ..self.saved.clone()
                    };
                }
                return Ok(false);
            }
            ClipAction::SetLoopNote { note } => {
                let state = &self.edit.state;
                let judged = note
                    .map(|note| {
                        LoopJudgement::new(note, state, self.pictures(state))
                            .ok_or(ClipError::EditInvalid)
                    })
                    .transpose()?;
                let changed = judged != self.edit.loop_note;
                self.edit.loop_note = judged;
                self.edit.version += u32::from(changed);
                return Ok(changed);
            }
            ClipAction::Undo => {
                let state = self.edit.undo.pop().ok_or(ClipError::EditInvalid)?;
                let undone = std::mem::replace(&mut self.edit.state, state);
                self.edit.redo.push(undone);
                None
            }
            ClipAction::Redo => {
                let state = self.edit.redo.pop().ok_or(ClipError::EditInvalid)?;
                let done = std::mem::replace(&mut self.edit.state, state);
                self.edit.undo.push(done);
                None
            }
            ClipAction::Discard => {
                if self.changes(&self.edit.state).is_empty() {
                    return Ok(false);
                }
                Some(ClipState {
                    next_frame: self.edit.state.next_frame,
                    declined: self
                        .reviewed
                        .as_ref()
                        .map_or(self.base.state.declined, |reviewed| {
                            Some(reviewed.replacements)
                        }),
                    ..self.base.state.clone()
                })
            }
            action => {
                let state = &self.edit.state;
                let next = state.edited(action, &self.base.state, self.pictures(state))?;
                if next == *state {
                    return Ok(false);
                }
                Some(next)
            }
        };
        if let Some(next) = next {
            let before = std::mem::replace(&mut self.edit.state, next);
            self.edit.undo.push(before);
            if self.edit.undo.len() > MAX_STEPS {
                self.edit.undo.remove(0);
            }
            self.edit.redo.clear();
        }
        self.edit.version += 1;
        self.drop_outdated_note();
        Ok(true)
    }
}

fn clip_id(target: ClipTarget) -> Uuid {
    match target {
        ClipTarget::Candidate { result_id, .. } => result_id,
        ClipTarget::Asset { asset_id } => asset_id,
    }
}

impl From<JobError> for ClipError {
    fn from(error: JobError) -> Self {
        match error {
            JobError::ProjectRequired => Self::ProjectRequired,
            _ => Self::ClipUnavailable,
        }
    }
}

impl From<ClipWriteError> for ClipError {
    fn from(error: ClipWriteError) -> Self {
        match error {
            ClipWriteError::Closed => Self::ProjectRequired,
            ClipWriteError::Io(error) => match WriteFailure::from(&error) {
                WriteFailure::DiskFull => Self::DiskFull,
                WriteFailure::WriteFailed => Self::WriteFailed,
            },
        }
    }
}

fn read_poses(poses: [Option<Vec<u8>>; 4]) -> Result<Pictures, JobError> {
    let mut read = [const { None }; 4];
    for (slot, png) in read.iter_mut().zip(poses) {
        *slot = png.map(Picture::read).transpose()?;
    }
    Pictures::new(read)
}

fn revision_id(revision: &ClipRevision) -> ClipRevisionId {
    ClipRevisionId {
        revision_id: revision.revision_id,
        number: revision.number,
    }
}

/// Holds the Project's write ownership while clips are read, edited and
/// approved. A closed Project ends every operation.
pub struct ClipEditor {
    project: Arc<OwnedProject>,
    journal: Arc<JobJournal>,
}

impl ClipEditor {
    pub(crate) fn new(project: Arc<OwnedProject>, journal: Arc<JobJournal>) -> Self {
        Self { project, journal }
    }

    fn run<T>(
        &self,
        operation: &'static str,
        target: Option<ClipTarget>,
        work: impl FnOnce(&mut ClipSessions) -> Result<T, ClipError>,
    ) -> Result<T, ClipError> {
        let mut sessions = self
            .project
            .clip_edits
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        let closed = || self.project.cancellation.is_cancelled();
        let result = if closed() {
            Err(ClipError::ProjectRequired)
        } else {
            work(&mut sessions)
        };
        let result = if closed() {
            Err(ClipError::ProjectRequired)
        } else {
            result
        };
        result.inspect_err(|error| {
            tracing::warn!(
                project_id = %self.project.project.id,
                clip_id = ?target.map(clip_id),
                operation,
                ?error,
                "Clip operation failed"
            );
        })
    }

    pub fn list(&self) -> Result<ClipList, ClipError> {
        self.run("list", None, |sessions| {
            let catalog = Catalog::read(&self.project.project.folder)?;
            let mut clips: Vec<_> = catalog
                .clips
                .iter()
                .map(|clip| self.listed(clip, &catalog, sessions.get(&clip.asset_id)))
                .collect();
            clips.sort_by(|a, b| (&a.name, a.asset_id).cmp(&(&b.name, b.asset_id)));
            Ok(ClipList {
                clips,
                damaged: catalog.damaged(),
            })
        })
    }

    fn listed(&self, clip: &SavedClip, catalog: &Catalog, session: Option<&Session>) -> ClipAsset {
        let active = &clip.active;
        let state = match session {
            Some(session) if session.edit_unreadable => Err(ClipError::EditUnreadable),
            Some(session) => Ok(Some(session.edit.state.clone())),
            None => self
                .saved_edit(clip.asset_id, Some(active.revision_id), catalog)
                .map(|edit| edit.map(|edit| edit.state)),
        };
        ClipAsset {
            asset_id: clip.asset_id,
            name: active.name.clone(),
            origin: active.origin,
            separate: active.separate,
            active: ActiveClipRevision {
                revision_id: active.revision_id,
                number: active.number,
                frames: u32::try_from(active.state.visible().count()).unwrap_or(u32::MAX),
                length_ms: active.state.length_ms(),
            },
            edit_unreadable: state.is_err(),
            edited: self.differs(
                active,
                &state.ok().flatten().unwrap_or(active.state.clone()),
            ),
        }
    }

    /// Answers without decoding the generated sheet, so a long list stays fast.
    fn differs(&self, active: &ClipRevision, state: &ClipState) -> bool {
        let reviewed = !active.separate
            && self
                .review_choices(active.origin.result_id)
                .is_some_and(|choices| {
                    choices != active.replacements && state.declined != Some(choices)
                });
        reviewed
            || state.frames != active.state.frames
            || state.ground_y != active.state.ground_y
            || state.plays != active.state.plays
    }

    /// The working edit the Project holds for a clip. An edit an approval has
    /// taken is left out; only removing its file was interrupted.
    fn saved_edit(
        &self,
        clip_id: Uuid,
        active: Option<Uuid>,
        catalog: &Catalog,
    ) -> Result<Option<WorkingEdit>, ClipError> {
        let edit = project_files::read_clip_edit(&self.project.project.folder, clip_id).map_err(
            |error| {
                tracing::warn!(%clip_id, kind = ?error.kind(), "Clip edit unreadable; left alone");
                ClipError::EditUnreadable
            },
        )?;
        Ok(edit.filter(|edit| {
            !catalog.has_approved(edit.id)
                && match (&edit.base, active) {
                    (EditBase::Revision(edited), Some(active)) => *edited == active,
                    (EditBase::Generated(_), Some(_)) => false,
                    (_, None) => true,
                }
        }))
    }

    /// None when the review cannot be read.
    fn review_choices(&self, result_id: Uuid) -> Option<Replacements> {
        project_files::read_clip_review(&self.project.project.folder, result_id)
            .inspect_err(|error| {
                tracing::warn!(%result_id, kind = ?error.kind(), "Clip review unavailable; approved pictures used");
            })
            .ok()
            .map(|(state, _)| state.map(|state| state.replacements).unwrap_or_default())
    }

    pub fn open(&self, target: ClipTarget) -> Result<OpenedClip, ClipError> {
        self.run("open", Some(target), |sessions| {
            Ok(self.reload(target, sessions)?.opened())
        })
    }

    /// Reads the clip from the Project again. An edit still in memory stays.
    fn reload<'a>(
        &self,
        target: ClipTarget,
        sessions: &'a mut ClipSessions,
    ) -> Result<&'a mut Session, ClipError> {
        let catalog = Catalog::read(&self.project.project.folder)?;
        let saved = catalog.find(target)?;
        let id = saved.map_or_else(|| clip_id(target), |clip| clip.asset_id);
        let kept = sessions
            .get(&id)
            .filter(|open| !open.edit_unreadable)
            .map_or(EditSource::Disk, EditSource::Session);
        let session = self.load(target, &catalog, kept)?;
        sessions.remove(&id);
        Ok(sessions.entry(id).or_insert(session))
    }

    /// The clip as the user last saw it, or read from the Project.
    fn session<'a>(
        &self,
        target: ClipTarget,
        sessions: &'a mut ClipSessions,
    ) -> Result<&'a mut Session, ClipError> {
        let id = clip_id(target);
        if sessions.get(&id).is_some_and(|open| open.target == target) {
            return sessions.get_mut(&id).ok_or(ClipError::ClipUnavailable);
        }
        let catalog = Catalog::read(&self.project.project.folder)?;
        if let Some(asset_id) = catalog.find(target)?.map(|clip| clip.asset_id)
            && sessions.contains_key(&asset_id)
        {
            return sessions
                .get_mut(&asset_id)
                .ok_or(ClipError::ClipUnavailable);
        }
        self.reload(target, sessions)
    }

    fn load(
        &self,
        target: ClipTarget,
        catalog: &Catalog,
        source: EditSource<'_>,
    ) -> Result<Session, ClipError> {
        let saved = catalog.find(target)?;
        let (mut session, note) = match (saved, target) {
            (Some(clip), _) => (self.approved_clip(clip)?, clip.active.loop_note),
            (None, ClipTarget::Candidate { job_id, result_id }) => {
                (self.generated_clip(job_id, result_id)?, None)
            }
            (None, ClipTarget::Asset { .. }) => return Err(ClipError::ClipUnavailable),
        };
        // The approved judgement belongs to the approved pictures.
        session.edit.loop_note = note
            .and_then(|note| LoopJudgement::new(note, &session.base.state, &session.base.pictures));
        session.saved = session.edit.clone();
        match source {
            EditSource::Approved { version } => {
                session.edit.version = version;
                session.saved.version = version;
            }
            EditSource::Disk => {
                let active = session.base.revision.map(|active| active.revision_id);
                let adopted = self
                    .saved_edit(session.clip_id(), active, catalog)
                    .and_then(|edit| edit.map_or(Ok(()), |edit| session.adopt(edit.clone(), edit)));
                session.edit_unreadable = adopted.is_err();
            }
            EditSource::Session(open) => {
                session.adopt(open.edit.clone(), open.saved.clone())?;
                session.failure = open.failure;
                // The user has not reviewed the clip with these pictures.
                let state = &session.edit.state;
                if !open.pictures(state).same(session.pictures(state)) {
                    session.edit.version += 1;
                }
            }
        }
        session.drop_outdated_note();
        Ok(session)
    }

    fn revision_base(&self, revision: &ClipRevision) -> Result<Base, ClipError> {
        let folder = &self.project.project.folder;
        let poses = project_files::read_revision_pictures(folder, revision)
            .map_err(|_| ClipError::ClipUnavailable)?;
        Ok(Base {
            revision: Some(revision_id(revision)),
            state: revision.state.clone(),
            pictures: read_poses(poses)?,
            replacements: revision.replacements,
        })
    }

    fn approved_clip(&self, clip: &SavedClip) -> Result<Session, ClipError> {
        let active = self.revision_base(&clip.active)?;
        let edit = WorkingEdit::new(
            0,
            EditBase::Revision(clip.active.revision_id),
            active.state.clone(),
        );
        Ok(Session {
            target: ClipTarget::Asset {
                asset_id: clip.asset_id,
            },
            name: clip.active.name.clone(),
            origin: clip.active.origin,
            separate: clip.active.separate,
            previous: clip
                .previous()
                .map(|revision| self.revision_base(revision))
                .transpose()?,
            reviewed: self.reviewed(&clip.active, &active.pictures),
            base: active,
            saved: edit.clone(),
            edit,
            failure: None,
            edit_unreadable: false,
        })
    }

    pub fn sprite_sheet(
        &self,
        input: SpriteSheetInput,
    ) -> Result<(SpriteSheet, Vec<u8>), ClipError> {
        let target = ClipTarget::Asset {
            asset_id: input.asset_id,
        };
        self.run("sprite_sheet", Some(target), |_| {
            if input.project_id != self.project.project.id {
                return Err(ClipError::ProjectRequired);
            }
            let catalog = Catalog::read(&self.project.project.folder)?;
            let clip = catalog.find(target)?.ok_or(ClipError::ClipUnavailable)?;
            let revision = match input.revision_id {
                None => &clip.active,
                Some(id) => clip.revisions().find(|revision| revision.revision_id == id)
                    .ok_or(ClipError::ClipUnavailable)?,
            };
            let base = self.revision_base(revision)?;
            let track = track(&base.state, &base.pictures, base.revision);
            let check_open = || {
                if self.project.cancellation.is_cancelled() {
                    Err(ClipError::ProjectRequired)
                } else {
                    Ok(())
                }
            };
            let raster = Raster::pack(&base.state, &base.pictures, &track, check_open)?;
            check_open()?;
            let png = raster.encode()?;
            check_open()?;
            raster.verify(&png)?;
            check_open()?;
            let reference_revision_id = revision.origin.reference_revision_id;
            let character = self.character_name(reference_revision_id);
            let name = super::super::clip_display_name(&revision.name);
            let file_name = file_name(character.as_deref().unwrap_or_default(), &revision.name);
            let asset_id = clip.asset_id;
            let path = project_files::sprite_sheet_path(asset_id, revision.revision_id, &file_name);
            let written = project_files::write_sprite_sheet(
                &self.project, asset_id, revision.revision_id, &file_name, &png,
            );
            let (picture, failure) = match written {
                Ok(bytes) => (bytes, None),
                Err(ClipWriteError::Closed) => return Err(ClipError::ProjectRequired),
                Err(ClipWriteError::Io(error)) => {
                    let reason = WriteFailure::from(&error);
                    let revision_id = revision.revision_id;
                    tracing::warn!(project_id = %input.project_id, %asset_id, %revision_id, ?reason, kind = ?error.kind(), "Sprite sheet write failed");
                    (png, Some(reason))
                }
            };
            Ok((SpriteSheet {
                asset_id,
                name: name.to_owned(),
                reference_revision_id,
                revisions: clip.revisions().map(revision_id).collect(),
                track,
                width: raster.pixels.width(),
                height: raster.pixels.height(),
                colours: raster.colours,
                hard_edges: raster.hard_edges,
                file: SpriteSheetFile { name: file_name, path },
                failure,
            }, picture))
        })
    }

    fn character_name(&self, reference_revision_id: Uuid) -> Option<String> {
        self.project
            .known_approvals
            .read(&self.project.project.folder, &self.project.cancellation)
            .inspect_err(|error| {
                tracing::warn!(project_id = %self.project.project.id, %reference_revision_id, ?error, "Character name read failed; the sprite sheet is named after the clip");
            })
            .ok()?
            .into_iter()
            .find(|entry| {
                entry
                    .approved_revision
                    .as_ref()
                    .is_some_and(|revision| revision.revision_id == reference_revision_id)
            })?
            .asset_name
    }

    /// Pictures applied in clip review since the approval. Without a readable
    /// review or generated sheet the Revision's own pictures stay in use.
    fn reviewed(&self, active: &ClipRevision, approved: &Pictures) -> Option<Reviewed> {
        let ClipOrigin {
            job_id, result_id, ..
        } = active.origin;
        if active.separate || self.review_choices(result_id)? == active.replacements {
            return None;
        }
        let read = || -> Result<Reviewed, JobError> {
            let generated = self.candidate(job_id, result_id).generated_clip()?;
            let mut pictures = approved.clone();
            for (pose, frame) in generated.clip.poses.into_iter().enumerate() {
                if generated.replacements[pose] != active.replacements[pose]
                    && approved.has(pose)
                    && let Some(frame) = frame
                {
                    pictures.poses[pose] = Some(Picture::read(frame.png)?);
                }
            }
            Ok(Reviewed {
                pictures: Pictures::new(pictures.poses)?,
                replacements: generated.replacements,
            })
        };
        read()
            .inspect_err(|error| {
                tracing::warn!(%result_id, ?error, "Reviewed clip unavailable; approved pictures used");
            })
            .ok()
    }

    fn candidate(&self, job_id: Uuid, result_id: Uuid) -> CandidatePreview {
        CandidatePreview::new(
            self.project.clone(),
            self.journal.clone(),
            job_id,
            result_id,
        )
    }

    fn generated_clip(&self, job_id: Uuid, result_id: Uuid) -> Result<Session, ClipError> {
        let generated = self.candidate(job_id, result_id).generated_clip()?;
        let clip = generated.clip;
        if clip
            .playback_cells
            .iter()
            .any(|pose| clip.poses[*pose].is_none())
        {
            return Err(ClipError::ClipUnfinished);
        }
        let pictures = read_poses(clip.poses.map(|pose| pose.map(|pose| pose.png)))?;
        let state = ClipState::generated(&clip.playback_cells, clip.plays, &pictures);
        let edit = WorkingEdit::new(0, EditBase::Generated(state.clone()), state.clone());
        Ok(Session {
            target: ClipTarget::Candidate { job_id, result_id },
            name: generated.title,
            origin: ClipOrigin {
                job_id,
                result_id,
                reference_revision_id: generated.reference_revision_id,
            },
            separate: false,
            base: Base {
                revision: None,
                state,
                pictures,
                replacements: generated.replacements,
            },
            previous: None,
            reviewed: None,
            saved: edit.clone(),
            edit,
            failure: None,
            edit_unreadable: false,
        })
    }

    /// A failed write still returns the edited document, marked `unsaved`.
    pub fn edit(&self, target: ClipTarget, action: ClipAction) -> Result<ClipDocument, ClipError> {
        self.run("edit", Some(target), |sessions| {
            let session = self.session(target, sessions)?;
            if session.edit_unreadable {
                return Err(ClipError::EditUnreadable);
            }
            let changed = session.apply(action)?;
            if changed || (action == ClipAction::Save && session.failure.is_some()) {
                self.save(session)?;
            }
            Ok(session.document())
        })
    }

    fn save(&self, session: &mut Session) -> Result<(), ClipError> {
        let clip_id = session.clip_id();
        match project_files::save_clip_edit(&self.project, clip_id, &session.edit) {
            Ok(()) => {
                session.saved = session.edit.clone();
                session.failure = None;
                Ok(())
            }
            Err(ClipWriteError::Closed) => Err(ClipError::ProjectRequired),
            Err(ClipWriteError::Io(error)) => {
                let reason = WriteFailure::from(&error);
                tracing::warn!(project_id = %self.project.project.id, %clip_id, kind = ?error.kind(), ?reason, "Clip edit kept in memory");
                session.failure = Some(reason);
                Ok(())
            }
        }
    }

    /// Saves the working edit as an immutable Revision and clears it.
    pub fn approve(&self, input: ApproveClipInput) -> Result<ClipDocument, ClipError> {
        let target = input.target;
        self.run("approve", Some(target), |sessions| {
            self.approve_clip(input, sessions)
        })
    }

    fn approve_clip(
        &self,
        input: ApproveClipInput,
        sessions: &mut ClipSessions,
    ) -> Result<ClipDocument, ClipError> {
        let new_name = match &input.approve_as {
            ApproveAs::Revision => None,
            ApproveAs::Asset { name } => {
                Some(valid_asset_name(Some(name)).map_err(|_| ClipError::NameInvalid)?)
            }
        };
        // Clip review may have replaced a picture since the clip was opened.
        let session = self.reload(input.target, sessions)?;
        let catalog = Catalog::read(&self.project.project.folder)?;
        if let Some(saved) = catalog.saved_by(input.operation_id) {
            if saved.active.origin != session.origin {
                return Err(ClipError::EditInvalid);
            }
            let asset_id = saved.asset_id;
            return Ok(self
                .session(ClipTarget::Asset { asset_id }, sessions)?
                .document());
        }
        if session.edit_unreadable {
            return Err(ClipError::EditUnreadable);
        }
        if session.edit.version != input.version {
            return Err(ClipError::EditStale);
        }
        let approved = session.base.revision;
        if new_name.is_none() && approved.is_none() {
            return Err(ClipError::EditInvalid);
        }
        if approved.is_some() && session.changes(&session.edit.state).is_empty() {
            return Err(ClipError::NothingToApprove);
        }
        let separate = new_name.is_some() && approved.is_some();
        let revision = session.revision(input.operation_id, new_name);
        self.publish(session, &revision)?;
        tracing::info!(
            project_id = %self.project.project.id,
            asset_id = %revision.asset_id,
            revision_id = %revision.revision_id,
            operation_id = %revision.operation_id,
            number = revision.number,
            separate,
            "Clip Revision approved"
        );

        let (edited, edited_target) = (session.clip_id(), session.target);
        let version = session.edit.version + 1;
        // The Revision names this edit, so a file that stays is never adopted.
        if let Err(error) = project_files::clear_clip_edit(&self.project, edited) {
            tracing::warn!(clip_id = %edited, ?error, "Approved clip edit could not be cleared");
        }
        sessions.remove(&edited);
        let catalog = Catalog::read(&self.project.project.folder)?;
        let mut reopen = |target, version| -> Result<ClipDocument, ClipError> {
            let session = self.load(target, &catalog, EditSource::Approved { version })?;
            let document = session.document();
            sessions.insert(session.clip_id(), session);
            Ok(document)
        };
        if separate {
            reopen(edited_target, version)?;
        }
        let asset_id = revision.asset_id;
        reopen(
            ClipTarget::Asset { asset_id },
            if separate { 0 } else { version },
        )
    }

    fn publish(&self, session: &Session, revision: &ClipRevision) -> Result<(), ClipError> {
        let pictures = session.pictures(&session.edit.state);
        let files: Vec<_> = revision
            .pictures
            .iter()
            .filter_map(|saved| {
                let picture = pictures.poses[saved.pose].as_ref()?;
                Some((saved.pose, picture.png.as_slice()))
            })
            .collect();
        Ok(project_files::publish_clip_revision(
            &self.project,
            revision,
            &files,
        )?)
    }
}

impl Session {
    /// Takes over a working edit, checked against this clip's pictures.
    fn adopt(&mut self, edit: WorkingEdit, saved: WorkingEdit) -> Result<(), ClipError> {
        if !edit.valid(&self.base.pictures) || !saved.valid(&self.base.pictures) {
            return Err(ClipError::ClipUnavailable);
        }
        if let EditBase::Generated(state) = &edit.base {
            self.base.state = state.clone();
        }
        (self.edit, self.saved) = (edit, saved);
        Ok(())
    }

    /// The Revision an approval of this edit publishes. A new name makes it
    /// the first Revision of a new Asset.
    fn revision(&self, operation_id: Uuid, new_name: Option<String>) -> ClipRevision {
        let state = &self.edit.state;
        let pictures = self.pictures(state);
        let separate = self.separate || (new_name.is_some() && self.base.revision.is_some());
        let parent = self.base.revision.filter(|_| new_name.is_none());
        let shown = |pose| state.frames.iter().any(|frame| frame.pose == pose);
        ClipRevision {
            schema_version: ClipRevision::SCHEMA_VERSION,
            revision_id: Uuid::new_v4(),
            asset_id: match (self.target, parent) {
                (ClipTarget::Asset { asset_id }, Some(_)) => asset_id,
                _ => Uuid::new_v4(),
            },
            number: parent.map_or(1, |parent| parent.number + 1),
            parent_revision_id: parent.map(|parent| parent.revision_id),
            operation_id,
            edit_id: self.edit.id,
            name: new_name.unwrap_or_else(|| self.name.clone()),
            separate,
            origin: self.origin,
            state: ClipState {
                frames: state
                    .frames
                    .iter()
                    .cloned()
                    .map(|mut frame| {
                        frame.repeats = None;
                        frame
                    })
                    .collect(),
                ..state.clone()
            },
            pictures: (0..4)
                .filter(|pose| shown(*pose))
                .filter_map(|pose| {
                    let sha256 = pictures.poses[pose].as_ref()?.sha256.clone();
                    Some(SavedPicture { pose, sha256 })
                })
                .collect(),
            replacements: self
                .used_review(state)
                .map_or(self.base.replacements, |reviewed| reviewed.replacements),
            loop_note: self.edit.loop_note.as_ref().map(|judged| judged.note),
            created_at: OffsetDateTime::now_utc(),
        }
    }
}
