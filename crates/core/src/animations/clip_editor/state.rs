//! What a clip stores, and the edits that change it. Everything the user sees
//! about placement and playback is measured from this in `track`.
use super::{
    model::{ClipAction, ClipError, Point},
    picture::{Picture, Pictures},
};
use crate::animations::{ApprovedReplacement, ClipPlays};
use serde::{Deserialize, Serialize};
use std::ops::RangeInclusive;

/// An 8-frame loop takes 640 ms, as in the approved clip editor design.
const DEFAULT_DURATION_MS: u32 = 80;
const DURATION_MS: RangeInclusive<u32> = 1..=60_000;
const PIXEL: RangeInclusive<i32> = -256..=256;
/// Keeps the undo history of a clip within the project file limit.
const MAX_FRAMES: usize = 128;

/// The pose replacements a clip's pictures include.
pub(crate) type Replacements = [Option<ApprovedReplacement>; 4];

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct FrameState {
    pub id: u32,
    /// Which of the clip's four pose pictures this Frame shows.
    pub pose: usize,
    pub duration_ms: u32,
    pub hidden: bool,
    pub placement: FramePlacement,
    /// The Frame this one repeated, as it was then.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub repeats: Option<Repeated>,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct FramePlacement {
    pub pivot: Point,
    pub root_offset: i32,
    /// How far the picture is raised from its pivot on the ground line.
    pub lift: i32,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Repeated {
    pub frame: u32,
    pub duration_ms: u32,
    pub placement: FramePlacement,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ClipState {
    pub plays: ClipPlays,
    pub ground_y: i32,
    pub frames: Vec<FrameState>,
    /// Never handed out twice, so a deleted Frame's number stays its own.
    pub next_frame: u32,
    /// Reviewed replacements this clip does without, because the user went
    /// back to the approved pictures.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub declined: Option<Replacements>,
}

impl FramePlacement {
    fn standing(picture_size: u32, ground_y: i32) -> Self {
        Self {
            pivot: Point {
                x: picture_size.cast_signed() / 2,
                y: ground_y,
            },
            root_offset: 0,
            lift: 0,
        }
    }

    /// Height of the lowest opaque row above the ground line.
    pub(crate) fn feet(&self, picture: &Picture) -> i32 {
        self.pivot.y + self.lift - picture.solid_bounds.bottom
    }

    fn valid(&self) -> bool {
        [self.pivot.x, self.pivot.y, self.root_offset]
            .iter()
            .all(|value| PIXEL.contains(value))
            && self.lift.unsigned_abs() <= 1024
    }
}

impl ClipState {
    pub(crate) fn generated(cells: &[usize], plays: ClipPlays, pictures: &Pictures) -> Self {
        let mut state = Self {
            plays,
            ground_y: 0,
            next_frame: 1,
            frames: Vec::with_capacity(cells.len()),
            declined: None,
        };
        for &pose in cells {
            state.frames.push(FrameState {
                id: state.next_frame,
                pose,
                duration_ms: DEFAULT_DURATION_MS,
                hidden: false,
                placement: FramePlacement::standing(0, 0),
                repeats: None,
            });
            state.next_frame += 1;
        }
        state.ground_y = state.lowest_row(pictures);
        for frame in &mut state.frames {
            frame.placement = FramePlacement::standing(pictures.size, state.ground_y);
        }
        state
    }

    /// The line under the lowest opaque row of the clip's pictures.
    fn lowest_row(&self, pictures: &Pictures) -> i32 {
        self.frames
            .iter()
            .map(|frame| pictures.of(frame).solid_bounds.bottom)
            .max()
            .unwrap_or_default()
    }

    /// Whether a saved state can be drawn with the clip's pictures.
    pub(crate) fn valid(&self, has_pose: impl Fn(usize) -> bool) -> bool {
        let mut ids: Vec<_> = self.frames.iter().map(|frame| frame.id).collect();
        ids.sort_unstable();
        ids.dedup();
        ids.len() == self.frames.len()
            && self.frames.len() <= MAX_FRAMES
            && self.visible().next().is_some()
            && PIXEL.contains(&self.ground_y)
            && self.frames.iter().all(|frame| {
                (1..self.next_frame).contains(&frame.id)
                    && frame.pose < 4
                    && has_pose(frame.pose)
                    && DURATION_MS.contains(&frame.duration_ms)
                    && frame.placement.valid()
            })
    }

    /// The state a save keeps, without what only the working edit needs.
    pub(crate) fn settled(&self) -> Self {
        let mut settled = self.clone();
        for frame in &mut settled.frames {
            frame.repeats = None;
        }
        settled
    }

    pub(crate) fn visible(&self) -> impl Iterator<Item = &FrameState> {
        self.frames.iter().filter(|frame| !frame.hidden)
    }

    pub(crate) fn length_ms(&self) -> u32 {
        self.visible().map(|frame| frame.duration_ms).sum()
    }

    pub(crate) fn frame(&self, id: u32) -> Option<&FrameState> {
        self.frames.iter().find(|frame| frame.id == id)
    }

    fn index(&self, id: u32) -> Result<usize, ClipError> {
        self.frames
            .iter()
            .position(|frame| frame.id == id)
            .ok_or(ClipError::EditInvalid)
    }

    fn frame_mut(&mut self, id: u32) -> Result<&mut FrameState, ClipError> {
        let index = self.index(id)?;
        Ok(&mut self.frames[index])
    }

    /// The state after one edit of the clip itself. History, saving and the
    /// loop note belong to the session.
    pub(crate) fn edited(
        &self,
        action: ClipAction,
        base: &Self,
        pictures: &Pictures,
    ) -> Result<Self, ClipError> {
        let mut next = self.clone();
        match action {
            ClipAction::Move { frame, to } => {
                let from = next.index(frame)?;
                if to >= next.frames.len() {
                    return Err(ClipError::EditInvalid);
                }
                let moved = next.frames.remove(from);
                next.frames.insert(to, moved);
            }
            ClipAction::SetDuration { frame, duration_ms } => {
                next.frame_mut(frame)?.duration_ms = duration_ms;
            }
            ClipAction::SetHidden { frame, hidden } => next.frame_mut(frame)?.hidden = hidden,
            ClipAction::Delete { frame } => {
                let index = next.index(frame)?;
                next.frames.remove(index);
            }
            ClipAction::Repeat { frame } => {
                let source = next.frame_mut(frame)?.clone();
                next.frames.push(FrameState {
                    id: next.next_frame,
                    hidden: false,
                    repeats: Some(Repeated {
                        frame,
                        duration_ms: source.duration_ms,
                        placement: source.placement,
                    }),
                    ..source
                });
                next.next_frame += 1;
            }
            ClipAction::SetPivot { frame, pivot } => {
                next.frame_mut(frame)?.placement.pivot = pivot;
            }
            ClipAction::PivotToAll { frame } => {
                let pivot = next.frame_mut(frame)?.placement.pivot;
                for frame in &mut next.frames {
                    frame.placement.pivot = pivot;
                }
            }
            ClipAction::SetRootOffset { frame, root_offset } => {
                let frame = next.frame_mut(frame)?;
                if !PIXEL.contains(&root_offset) {
                    return Err(ClipError::EditInvalid);
                }
                let feet = frame.placement.feet(pictures.of(frame));
                frame.placement.lift += root_offset - feet;
                frame.placement.root_offset = root_offset;
            }
            ClipAction::SetGround { y } => next.ground_y = y,
            ClipAction::ResetFrame { frame } => {
                let ground = base.lowest_row(pictures);
                let frame = next.frame_mut(frame)?;
                let (duration_ms, hidden, placement) = match (base.frame(frame.id), frame.repeats) {
                    (Some(base), _) => (base.duration_ms, base.hidden, base.placement),
                    (None, Some(repeated)) => (repeated.duration_ms, false, repeated.placement),
                    (None, None) => {
                        let placement = FramePlacement::standing(pictures.size, ground);
                        (DEFAULT_DURATION_MS, false, placement)
                    }
                };
                frame.duration_ms = duration_ms;
                frame.hidden = hidden;
                frame.placement = placement;
            }
            ClipAction::SetPlays { plays } => next.plays = plays,
            ClipAction::SetLoopNote { .. }
            | ClipAction::Undo
            | ClipAction::Redo
            | ClipAction::Discard
            | ClipAction::Save
            | ClipAction::DropUnsaved => return Err(ClipError::EditInvalid),
        }
        if next.valid(|pose| pictures.has(pose)) {
            Ok(next)
        } else {
            Err(ClipError::EditInvalid)
        }
    }
}
