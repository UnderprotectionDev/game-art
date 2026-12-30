//! Recolors one direction's clip on this computer to the colors of the approved
//! directions of its action. The result is another clip to review; nothing that
//! is saved already changes.

use super::{
    ClipDirectionError, Facing, ProjectCharacters,
    clips::{ClipSet, StoredClip, check_source},
};
use crate::{
    animations::{
        clip_editor::{
            ClipDirection, ClipTarget, ClipTrack, Pictures, SeenClip, read_poses, track,
        },
        decode,
    },
    editing::{
        ColorFamily, ColorMapping, ColorMatch, count_colors, deserialize_seed, encode_verified_png,
        match_colors, parse_seed, recolor,
    },
    jobs::Jobs,
    storage::project_files::{
        self, ClipMatchRecipe, ClipMatchRecord, ClipMaterialRecipe, ClipRevision, RecordLookup,
        SavedPicture, png_hash,
    },
};
use image::{DynamicImage, RgbaImage};
use serde::{Deserialize, Serialize};
use time::OffsetDateTime;
use uuid::Uuid;

const MAX_MATERIAL_NAME: usize = 40;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipMatchInput {
    pub project_id: Uuid,
    pub character_asset_id: Uuid,
    pub action: String,
    pub facing: Facing,
    #[serde(deserialize_with = "deserialize_seed")]
    pub seed: String,
    /// The color groups to match; none for every one that is not shared.
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub families: Option<Vec<ColorFamily>>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipMaterialName {
    pub family: ColorFamily,
    pub name: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SaveClipMatchInput {
    pub input: ClipMatchInput,
    /// Of the preview the user looked at.
    pub expected_sha256: String,
    pub names: Vec<ClipMaterialName>,
    /// The same ID returns what an earlier attempt already saved.
    pub operation_id: Uuid,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipMatchGroup {
    pub family: ColorFamily,
    /// The approved colors it takes.
    pub to: ColorFamily,
    pub selected: bool,
    /// An approved direction has a little of these colors too.
    pub shared: bool,
    /// The most used color first.
    pub mappings: Vec<ColorMapping>,
    /// The pictures of the clip that show the group.
    pub pictures: Vec<String>,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipMatchReference {
    pub facing: Facing,
    pub asset_id: Uuid,
    pub revision_id: Uuid,
}

/// Measured on the recolored pictures, not promised.
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipMatchChecks {
    /// Every pixel outside the matched colors is the same, on the same canvas.
    pub shape: bool,
    pub transparency: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipMatch {
    pub source: ClipTarget,
    /// Of everything a save would write.
    pub sha256: String,
    pub track: ClipTrack,
    /// The picture names of the track. The PNGs come in this order, first as
    /// they are and then matched.
    pub pictures: Vec<String>,
    pub groups: Vec<ClipMatchGroup>,
    pub matching: Vec<ColorFamily>,
    /// Whether another Local Seed can give another result.
    pub seed_matters: bool,
    pub references: Vec<ClipMatchReference>,
    pub checks: ClipMatchChecks,
}

#[derive(Debug)]
pub struct ClipMatchPreview {
    pub clip_match: ClipMatch,
    pub pngs: Vec<Vec<u8>>,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SavedClipMatch {
    pub job_id: Uuid,
    pub result_id: Uuid,
}

struct Matched {
    stored: StoredClip,
    seen: SeenClip,
    source: ClipTarget,
    found: ColorMatch,
    selected: Vec<ColorFamily>,
    references: Vec<ClipMatchReference>,
    checks: ClipMatchChecks,
    /// By pose, as they are and matched.
    before: Vec<(usize, RgbaImage)>,
    after: Vec<(usize, Vec<u8>)>,
}

impl ProjectCharacters {
    pub fn preview_clip_match(
        self,
        input: &ClipMatchInput,
        jobs: &Jobs,
    ) -> Result<ClipMatchPreview, ClipDirectionError> {
        self.clip_work(|| {
            let preview = self.matched(input, jobs)?.preview()?;
            self.ensure_open()?;
            Ok(preview)
        })
        .inspect_err(
            |error| tracing::warn!(project_id = %input.project_id, facing = ?input.facing, ?error, "Clip match failed"),
        )
    }

    pub fn save_clip_match(
        self,
        input: &SaveClipMatchInput,
        jobs: &Jobs,
    ) -> Result<SavedClipMatch, ClipDirectionError> {
        let SaveClipMatchInput {
            input: request,
            operation_id,
            ..
        } = input;
        self.clip_work(|| self.save_open_match(input, jobs))
            .inspect(|saved| tracing::info!(project_id = %request.project_id, result_id = %saved.result_id, %operation_id, "Clip match saved"))
            .inspect_err(|error| tracing::warn!(project_id = %request.project_id, facing = ?request.facing, %operation_id, ?error, "Clip match save failed"))
    }

    fn save_open_match(
        &self,
        save: &SaveClipMatchInput,
        jobs: &Jobs,
    ) -> Result<SavedClipMatch, ClipDirectionError> {
        let input = &save.input;
        // An approval or a request of the same direction takes this lock too.
        let _approval = self
            .project
            .approval
            .lock()
            .map_err(|_| ClipDirectionError::WriteFailed)?;
        let earlier = project_files::read_clip_matches(&self.project.project.folder)
            .map_err(|_| ClipDirectionError::ClipUnavailable)?
            .into_iter()
            .find(|matched| matched.operation_id == save.operation_id);
        if let Some(earlier) = earlier {
            return if save.asked_for(&earlier) {
                Ok(SavedClipMatch {
                    job_id: earlier.job_id,
                    result_id: earlier.result_id,
                })
            } else {
                Err(ClipDirectionError::ActionConflict)
            };
        }
        let matched = self.matched(input, jobs)?;
        let preview = matched.preview()?.clip_match;
        if preview.sha256 != save.expected_sha256
            || !preview.groups.iter().any(|group| group.selected)
        {
            return Err(ClipDirectionError::ClipChanged);
        }
        let ClipMatchChecks {
            shape,
            transparency,
        } = preview.checks;
        if !(shape && transparency) {
            return Err(ClipDirectionError::ClipUnavailable);
        }
        let Matched {
            stored,
            seen,
            after,
            ..
        } = matched;
        let mut state = seen.state;
        state.declined = None;
        let record = ClipMatchRecord {
            schema_version: ClipMatchRecord::SCHEMA_VERSION,
            result_id: Uuid::new_v4(),
            job_id: seen.origin.job_id,
            operation_id: save.operation_id,
            motion: stored.motion,
            reference_revision_id: stored.reference_revision_id,
            palette: stored.palette,
            recipe: ClipMatchRecipe {
                algorithm_version: ClipMatchRecipe::ALGORITHM_VERSION,
                source_result_id: seen.origin.result_id,
                source_revision_id: seen.revision.map(|revision| revision.revision_id),
                local_seed: input.seed.clone(),
                materials: preview
                    .groups
                    .into_iter()
                    .filter(|group| group.selected)
                    .map(|group| ClipMaterialRecipe {
                        name: save.name_of(group.family),
                        family: group.family,
                        mappings: group.mappings,
                    })
                    .collect(),
                reference_revision_ids: preview
                    .references
                    .iter()
                    .map(|reference| reference.revision_id)
                    .collect(),
            },
            state,
            pictures: after
                .iter()
                .map(|(pose, png)| SavedPicture {
                    pose: *pose,
                    sha256: png_hash(png),
                })
                .collect(),
            loop_note: seen.loop_note,
            created_at: OffsetDateTime::now_utc(),
        };
        let pictures: Vec<_> = after
            .iter()
            .map(|(pose, png)| (*pose, png.as_slice()))
            .collect();
        project_files::publish_clip_match(&self.project, &record, &pictures)
            .map_err(crate::animations::clip_editor::ClipError::from)?;
        Ok(SavedClipMatch {
            job_id: record.job_id,
            result_id: record.result_id,
        })
    }

    fn matched(&self, input: &ClipMatchInput, jobs: &Jobs) -> Result<Matched, ClipDirectionError> {
        let folder = &self.project.project.folder;
        let records = RecordLookup::disk(folder);
        let set = ClipSet::read(&records, &self.project, input.character_asset_id)?;
        let here =
            |direction: &ClipDirection| direction.is_of(input.character_asset_id, &input.action);
        let place =
            |direction: &ClipDirection| here(direction) && direction.view.facing == input.facing;
        let approved: Vec<_> = set
            .catalog
            .clips
            .iter()
            .filter_map(|clip| Some((clip, clip.active.direction.as_ref().filter(|d| here(d))?)))
            .collect();
        let own = approved.iter().find(|(_, direction)| place(direction));
        let waiting = set
            .candidates
            .iter()
            .rfind(|clip| place(&clip.direction))
            .and_then(|clip| set.pending(&clip.direction))
            .filter(|clip| !set.set_aside.contains_key(&clip.result_id));
        let (source, job_id, result_id) = match (waiting, own) {
            (Some(clip), _) if !clip.completed => return Err(ClipDirectionError::ClipBeingMade),
            (Some(clip), _) => {
                let (job_id, result_id) = (clip.job_id, clip.result_id);
                let target = ClipTarget::Candidate { job_id, result_id };
                (target, job_id, result_id)
            }
            (None, Some((clip, _))) => {
                let asset_id = clip.asset_id;
                let origin = clip.active.origin;
                let target = ClipTarget::Asset { asset_id };
                (target, origin.job_id, origin.result_id)
            }
            (None, None) => return Err(ClipDirectionError::ClipMissing),
        };
        let stored = self.stored_clip(job_id, result_id)?;
        // A match of an outdated clip could never be approved.
        check_source(
            &self.project,
            &records,
            &stored.direction,
            Some(stored.reference_revision_id),
            stored.palette.as_ref(),
        )?;
        let seen = jobs
            .project_clip_editor(self.project.clone())
            .seen(source)?;

        let mut others: Vec<_> = approved
            .iter()
            .filter(|(_, direction)| {
                direction.view.facing != input.facing
                    && direction.view.plan.camera == stored.direction.view.plan.camera
            })
            .map(|(clip, direction)| (direction.view.facing, &clip.active))
            .collect();
        others.sort_by_key(|(facing, _)| *facing);
        let references = others
            .iter()
            .map(|(facing, revision)| ClipMatchReference {
                facing: *facing,
                asset_id: revision.asset_id,
                revision_id: revision.revision_id,
            })
            .collect();
        let approved_colors = others
            .iter()
            .map(|(_, revision)| {
                let pictures = self.approved_pictures(revision)?;
                Ok(count_colors(
                    self.decoded(&pictures)?.iter().map(|(_, image)| image),
                ))
            })
            .collect::<Result<Vec<_>, ClipDirectionError>>()?;

        let before = self.decoded(&seen.pictures)?;
        let seed = parse_seed(&input.seed).ok_or(ClipDirectionError::ClipUnavailable)?;
        let own_colors = count_colors(before.iter().map(|(_, image)| image));
        let decided = self.decided_mappings(approved.iter().map(|(clip, _)| &clip.active))?;
        let found = match_colors(&own_colors, &approved_colors, &decided, seed);
        let selected: Vec<_> = found
            .groups
            .iter()
            .filter(|group| match &input.families {
                Some(families) => families.contains(&group.family),
                None => !group.shared,
            })
            .map(|group| group.family)
            .collect();
        let mappings: Vec<_> = found
            .groups
            .iter()
            .filter(|group| selected.contains(&group.family))
            .flat_map(|group| group.mappings.iter().copied())
            .collect();
        let mut checks = ClipMatchChecks {
            shape: true,
            transparency: true,
        };
        let mut after = Vec::new();
        for (pose, image) in &before {
            self.ensure_open()?;
            let mut recolored = image.clone();
            recolor(&mappings, &mut recolored);
            let png = if recolored == *image {
                seen.pictures.poses[*pose]
                    .as_ref()
                    .map(|picture| picture.png.clone())
                    .ok_or(ClipDirectionError::ClipUnavailable)?
            } else {
                encode_verified_png(&DynamicImage::ImageRgba8(recolored))
                    .map_err(|_| ClipDirectionError::WriteFailed)?
            };
            let written = decode(&png).map_err(|_| ClipDirectionError::ClipUnavailable)?;
            checks.shape &= same_outside(&mappings, image, &written);
            checks.transparency &= same_alpha(image, &written);
            after.push((*pose, png));
        }
        Ok(Matched {
            stored,
            seen,
            source,
            found,
            selected,
            references,
            checks,
            before,
            after,
        })
    }

    /// What the approved matches among these clips replaced, the newest last
    /// so that it wins.
    fn decided_mappings<'a>(
        &self,
        clips: impl Iterator<Item = &'a ClipRevision>,
    ) -> Result<Vec<ColorMapping>, ClipDirectionError> {
        let mut matches = Vec::new();
        for revision in clips {
            let origin = revision.origin;
            matches.extend(
                project_files::read_clip_match(
                    &self.project.project.folder,
                    origin.job_id,
                    origin.result_id,
                )
                .map_err(|_| ClipDirectionError::ClipUnavailable)?,
            );
        }
        matches.sort_by_key(|matched| matched.created_at);
        Ok(matches
            .into_iter()
            .flat_map(|matched| matched.recipe.materials)
            .flat_map(|material| material.mappings)
            .collect())
    }

    fn approved_pictures(&self, revision: &ClipRevision) -> Result<Pictures, ClipDirectionError> {
        let poses = project_files::read_revision_pictures(&self.project.project.folder, revision)
            .map_err(|_| ClipDirectionError::ClipUnavailable)?;
        read_poses(poses).map_err(|_| ClipDirectionError::ClipUnavailable)
    }

    fn decoded(&self, pictures: &Pictures) -> Result<Vec<(usize, RgbaImage)>, ClipDirectionError> {
        pictures
            .poses
            .iter()
            .enumerate()
            .filter_map(|(pose, picture)| Some((pose, picture.as_ref()?)))
            .map(|(pose, picture)| {
                self.ensure_open()?;
                let image =
                    decode(&picture.png).map_err(|_| ClipDirectionError::ClipUnavailable)?;
                Ok((pose, image))
            })
            .collect()
    }

    fn ensure_open(&self) -> Result<(), ClipDirectionError> {
        if self.project.cancellation.is_cancelled() {
            Err(ClipDirectionError::ProjectRequired)
        } else {
            Ok(())
        }
    }
}

fn same_outside(mappings: &[ColorMapping], before: &RgbaImage, after: &RgbaImage) -> bool {
    before.dimensions() == after.dimensions()
        && before.pixels().zip(after.pixels()).all(|(before, after)| {
            before == after
                || (after[3] != 0
                    && mappings
                        .iter()
                        .any(|mapping| before.0[..3] == mapping.source))
        })
}

fn same_alpha(before: &RgbaImage, after: &RgbaImage) -> bool {
    before
        .pixels()
        .map(|pixel| pixel[3])
        .eq(after.pixels().map(|pixel| pixel[3]))
}

impl Matched {
    fn preview(&self) -> Result<ClipMatchPreview, ClipDirectionError> {
        let picture = |pose: usize| self.seen.pictures.poses[pose].as_ref();
        let shown: Vec<_> = self
            .after
            .iter()
            .filter_map(|(pose, matched)| Some((picture(*pose)?, matched)))
            .collect();
        let track = track(&self.seen.state, &self.seen.pictures, self.seen.revision);
        let hashes: Vec<_> = shown.iter().map(|(_, matched)| png_hash(matched)).collect();
        let mut clip_match = ClipMatch {
            source: self.source,
            sha256: String::new(),
            pictures: shown
                .iter()
                .map(|(picture, _)| picture.sha256.clone())
                .collect(),
            groups: self
                .found
                .groups
                .iter()
                .map(|group| ClipMatchGroup {
                    family: group.family,
                    to: group.to,
                    shared: group.shared,
                    selected: self.selected.contains(&group.family),
                    mappings: group.mappings.clone(),
                    pictures: self
                        .before
                        .iter()
                        .filter(|(_, image)| {
                            image.pixels().any(|pixel| {
                                pixel[3] != 0
                                    && group
                                        .mappings
                                        .iter()
                                        .any(|mapping| pixel.0[..3] == mapping.source)
                            })
                        })
                        .filter_map(|(pose, _)| Some(picture(*pose)?.sha256.clone()))
                        .collect(),
                })
                .collect(),
            matching: self.found.matching.clone(),
            seed_matters: self.found.seed_matters,
            references: self.references.clone(),
            checks: self.checks,
            track,
        };
        let content = serde_json::to_vec(&(&clip_match, hashes))
            .map_err(|_| ClipDirectionError::ClipUnavailable)?;
        clip_match.sha256 = png_hash(&content);
        Ok(ClipMatchPreview {
            clip_match,
            pngs: shown
                .iter()
                .map(|(picture, _)| picture.png.clone())
                .chain(shown.iter().map(|(_, matched)| (*matched).clone()))
                .collect(),
        })
    }
}

impl SaveClipMatchInput {
    fn name_of(&self, family: ColorFamily) -> Option<String> {
        self.names
            .iter()
            .find(|material| material.family == family)
            .map(|material| material.name.trim())
            .filter(|name| !name.is_empty() && name.chars().count() <= MAX_MATERIAL_NAME)
            .map(str::to_owned)
    }

    fn asked_for(&self, earlier: &ClipMatchRecord) -> bool {
        let families = || {
            earlier
                .recipe
                .materials
                .iter()
                .map(|material| material.family)
        };
        let selected = self
            .input
            .families
            .as_ref()
            .is_none_or(|asked| families().all(|family| asked.contains(&family)));
        let place = earlier.motion.clip_direction().is_some_and(|direction| {
            direction.is_of(self.input.character_asset_id, &self.input.action)
                && direction.view.facing == self.input.facing
        });
        place && selected && earlier.recipe.local_seed == self.input.seed
    }
}
