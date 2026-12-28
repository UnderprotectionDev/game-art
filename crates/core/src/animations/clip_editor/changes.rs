//! What an edit changed, in the words the approval review shows.
use super::{
    model::ClipChange,
    picture::Pictures,
    state::{ClipState, FrameState},
};
use std::collections::BTreeSet;

/// The changes from `base` to `edit`, by Frame number and then for the clip.
pub(crate) fn changes(
    (base, base_pictures): (&ClipState, &Pictures),
    (edit, edit_pictures): (&ClipState, &Pictures),
) -> Vec<ClipChange> {
    let ids: BTreeSet<_> = base
        .frames
        .iter()
        .chain(&edit.frames)
        .map(|frame| frame.id)
        .collect();
    let moved = moved(base, edit);
    let mut changes = Vec::new();
    for id in ids {
        let Some(frame) = edit.frame(id) else {
            changes.push(ClipChange::Deleted { frame: id });
            continue;
        };
        if let Some(before) = base.frame(id) {
            frame_changes(before, base_pictures, frame, edit_pictures, &mut changes);
        } else if let Some(repeated) = frame.repeats {
            changes.push(ClipChange::Repeated {
                frame: id,
                of: repeated.frame,
            });
            // Only what the user changed after repeating the Frame.
            let before = FrameState {
                duration_ms: repeated.duration_ms,
                placement: repeated.placement,
                hidden: false,
                ..frame.clone()
            };
            frame_changes(&before, edit_pictures, frame, edit_pictures, &mut changes);
        }
        if moved.contains(&id) {
            let index = edit.frames.iter().position(|frame| frame.id == id);
            changes.push(ClipChange::Moved {
                frame: id,
                after: index
                    .and_then(|index| index.checked_sub(1))
                    .map(|index| edit.frames[index].id),
            });
        }
    }
    if base.ground_y != edit.ground_y {
        changes.push(ClipChange::Ground {
            from: base.ground_y,
            to: edit.ground_y,
        });
    }
    if base.plays != edit.plays {
        changes.push(ClipChange::Plays { to: edit.plays });
    }
    changes
}

fn frame_changes(
    before: &FrameState,
    before_pictures: &Pictures,
    after: &FrameState,
    after_pictures: &Pictures,
    changes: &mut Vec<ClipChange>,
) {
    let frame = after.id;
    if before.duration_ms != after.duration_ms {
        changes.push(ClipChange::Duration {
            frame,
            from: before.duration_ms,
            to: after.duration_ms,
        });
    }
    match (before.hidden, after.hidden) {
        (false, true) => changes.push(ClipChange::Hidden { frame }),
        (true, false) => changes.push(ClipChange::Shown { frame }),
        _ => {}
    }
    let (old, new) = (&before.placement, &after.placement);
    if old.pivot != new.pivot {
        changes.push(ClipChange::Pivot {
            frame,
            from: old.pivot,
            to: new.pivot,
        });
    }
    let (old_picture, new_picture) = (before_pictures.of(before), after_pictures.of(after));
    let (from, to) = (old.feet(old_picture), new.feet(new_picture));
    // A new pivot or picture moves the feet too; that is not a second change.
    if old.root_offset != new.root_offset || (old.lift != new.lift && from != to) {
        changes.push(ClipChange::Height {
            frame,
            from,
            to,
            in_air: new.root_offset > 0,
        });
    }
    if old_picture.sha256 != new_picture.sha256 {
        changes.push(ClipChange::Picture { frame });
    }
}

/// The smallest set of Frames whose move explains the new order: all but the
/// longest run that kept its order. New Frames start at the end of the clip.
fn moved(base: &ClipState, edit: &ClipState) -> BTreeSet<u32> {
    let mut expected: Vec<_> = base.frames.iter().map(|frame| frame.id).collect();
    let mut added: Vec<_> = edit
        .frames
        .iter()
        .map(|frame| frame.id)
        .filter(|id| base.frame(*id).is_none())
        .collect();
    added.sort_unstable();
    expected.extend(added);
    let ranks: Vec<_> = edit
        .frames
        .iter()
        .filter_map(|frame| expected.iter().position(|id| *id == frame.id))
        .collect();
    // For each Frame, the longest kept run that ends with it.
    let mut runs: Vec<Vec<usize>> = Vec::with_capacity(ranks.len());
    for (index, rank) in ranks.iter().enumerate() {
        let mut run = (0..index)
            .filter(|earlier| ranks[*earlier] < *rank)
            .map(|earlier| &runs[earlier])
            .max_by_key(|run| run.len())
            .cloned()
            .unwrap_or_default();
        run.push(*rank);
        runs.push(run);
    }
    let kept = runs.into_iter().max_by_key(Vec::len).unwrap_or_default();
    ranks
        .into_iter()
        .filter(|rank| !kept.contains(rank))
        .map(|rank| expected[rank])
        .collect()
}
