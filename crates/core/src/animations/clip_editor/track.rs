//! Placement, clip canvas and loop measurement of one clip state.
use super::{
    model::{
        Canvas, ClipFrame, ClipLoopMeasure, ClipRevisionId, ClipTrack, EdgeContact, EdgeSide, Point,
    },
    picture::{Picture, Pictures},
    state::{ClipState, FrameState},
};

/// A movement of this many px at the loop point is visible as a jump.
const JUMP_PX: u32 = 2;

/// The top left corner of a Frame's picture, on a stage where the root stands
/// at the middle column of the ground line.
fn stage_position(state: &ClipState, frame: &FrameState, pictures: &Pictures) -> Point {
    let placement = &frame.placement;
    Point {
        x: pictures.size.cast_signed() / 2 - placement.pivot.x,
        y: state.ground_y - placement.pivot.y - placement.lift,
    }
}

/// The first edge a picture touches when its corner lies at `position`.
fn edge_contact(picture: &Picture, position: Point, canvas: Canvas) -> Option<EdgeContact> {
    let size = picture.size.cast_signed();
    let (width, height) = (canvas.width.cast_signed(), canvas.height.cast_signed());
    let (right, bottom) = (position.x + picture.right, position.y + picture.bottom);
    let (left, top) = (position.x + picture.left, position.y + picture.top);
    [
        (
            EdgeSide::Right,
            right,
            picture.right == size || right >= width,
        ),
        (EdgeSide::Left, left, picture.left == 0 || left <= 0),
        (EdgeSide::Top, top, picture.top == 0 || top <= 0),
        (
            EdgeSide::Bottom,
            bottom,
            picture.bottom == size || bottom >= height,
        ),
    ]
    .into_iter()
    .find(|(_, _, touches)| *touches)
    .map(|(side, at, _)| {
        let along = match side {
            EdgeSide::Right | EdgeSide::Left => position.y,
            EdgeSide::Top | EdgeSide::Bottom => position.x,
        };
        let span = picture.outer(side);
        EdgeContact {
            side,
            at,
            from: along + span.start,
            to: along + span.end,
        }
    })
}

pub(crate) fn track(
    state: &ClipState,
    pictures: &Pictures,
    revision: Option<ClipRevisionId>,
) -> ClipTrack {
    let size = pictures.size.cast_signed();
    let (mut left, mut top, mut right, mut bottom) = (0, 0, size, size);
    for frame in state.visible() {
        let picture = pictures.of(frame);
        let at = stage_position(state, frame, pictures);
        let [picture_left, picture_top, picture_right, picture_bottom] = picture.visible_bounds;
        left = left.min(at.x + picture_left);
        top = top.min(at.y + picture_top);
        right = right.max(at.x + picture_right);
        bottom = bottom.max(at.y + picture_bottom);
    }
    let canvas = Canvas {
        width: (right - left).cast_unsigned(),
        height: (bottom - top).cast_unsigned(),
    };
    let frames = state
        .frames
        .iter()
        .map(|frame| {
            let picture = pictures.of(frame);
            let at = stage_position(state, frame, pictures);
            let position = Point {
                x: at.x - left,
                y: at.y - top,
            };
            ClipFrame {
                id: frame.id,
                picture: picture.sha256.clone(),
                duration_ms: frame.duration_ms,
                hidden: frame.hidden,
                pivot: frame.placement.pivot,
                root_offset: frame.placement.root_offset,
                feet: frame.placement.feet(picture),
                feet_x: picture.feet_x(frame.placement.pivot.x),
                position,
                edge: edge_contact(picture, position, canvas),
            }
        })
        .collect();
    ClipTrack {
        revision,
        plays: state.plays,
        frames,
        ground_y: state.ground_y,
        root: Point {
            x: size / 2 - left,
            y: state.ground_y - top,
        },
        canvas,
        length_ms: state.length_ms(),
        loop_point: measure_loop(state, pictures),
    }
}

/// How far the body moves from one Frame to the next, in whole px.
struct Shift {
    x: i32,
    y: i32,
    length: u32,
}

fn body_shift(state: &ClipState, from: &FrameState, to: &FrameState, pictures: &Pictures) -> Shift {
    let body = |frame: &FrameState| {
        let at = stage_position(state, frame, pictures);
        let (x, y) = pictures.of(frame).body;
        (f64::from(at.x) + x, f64::from(at.y) + y)
    };
    let (from, to) = (body(from), body(to));
    let (x, y) = (to.0 - from.0, to.1 - from.1);
    #[allow(
        clippy::cast_possible_truncation,
        clippy::cast_sign_loss,
        reason = "Positions are bounded to a few thousand px"
    )]
    Shift {
        x: x.round() as i32,
        y: y.round() as i32,
        length: x.hypot(y).round() as u32,
    }
}

/// Whether the loop point moves the body clearly further along one axis than
/// any step inside the clip does. A high step must not hide a sideways jump.
fn jumps(at_loop: i32, inside: impl Iterator<Item = i32>) -> bool {
    let shift = at_loop.unsigned_abs();
    let largest = inside.map(i32::unsigned_abs).max().unwrap_or_default();
    shift >= JUMP_PX && shift * 2 > largest * 3
}

/// Whether the loop point takes back one step inside the clip, so that less than
/// half of the Frames stand out of line at its start or end. That step is as
/// long as the jump, so only the other steps tell the jump from even motion.
fn jumps_back(at_loop: i32, steps: &[i32]) -> bool {
    steps.iter().enumerate().any(|(index, step)| {
        let out_of_line = (index + 1).min(steps.len() - index);
        let others = steps[..index].iter().chain(&steps[index + 1..]);
        (at_loop + step).unsigned_abs() < JUMP_PX
            && out_of_line * 2 < steps.len() + 1
            && jumps(at_loop, others.copied())
    })
}

/// Compares the last and the first visible Frame. It informs the user and
/// never decides whether the motion is right.
fn measure_loop(state: &ClipState, pictures: &Pictures) -> Option<ClipLoopMeasure> {
    let visible: Vec<_> = state.visible().collect();
    let [first, inner @ .., last] = visible.as_slice() else {
        return None;
    };
    let shift = body_shift(state, last, first, pictures);
    let (across, up): (Vec<_>, Vec<_>) = visible
        .windows(2)
        .map(|pair| body_shift(state, pair[0], pair[1], pictures))
        .map(|step| (step.x, step.y))
        .unzip();
    let (held, other) = if first.duration_ms > last.duration_ms {
        (first, last)
    } else {
        (last, first)
    };
    let neighbour_ms =
        median(inner.iter().map(|frame| frame.duration_ms).collect()).unwrap_or(other.duration_ms);
    Some(ClipLoopMeasure {
        last: last.id,
        first: first.id,
        shift_x: shift.x,
        shift_y: shift.y,
        shift: shift.length,
        held_frame: held.id,
        held_ms: held.duration_ms,
        neighbour_ms,
        jump: [(shift.x, across), (shift.y, up)]
            .iter()
            .any(|(at_loop, steps)| {
                jumps(*at_loop, steps.iter().copied()) || jumps_back(*at_loop, steps)
            }),
        hold: held.duration_ms >= neighbour_ms * 2,
    })
}

fn median(mut values: Vec<u32>) -> Option<u32> {
    values.sort_unstable();
    let middle = values.len() / 2;
    let upper = *values.get(middle)?;
    Some(if values.len().is_multiple_of(2) {
        u32::midpoint(values[middle - 1], upper)
    } else {
        upper
    })
}
