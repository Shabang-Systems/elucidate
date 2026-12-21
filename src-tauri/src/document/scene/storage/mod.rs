mod agents;
pub(crate) mod assets;
pub(crate) mod powerpoint;
pub(crate) use assets::valid_asset;
pub(crate) mod cli;
pub(crate) mod clipboard;
mod comments;
mod constraints;
mod diagnostic;
use constraints::Constraints;
mod files;
mod keyframes;
mod kind;
mod layer;
mod layout;
mod lists;
mod notes;
mod outline;
mod sexp;
mod warp;

use super::{Content, Object, Point, Scene, Slide, path, style};
use crate::document::{Change, Document, History};
use files::Files;
use layout::Layout;
use outline::Outline;
use std::{collections::HashMap, fs, path::PathBuf, sync::Arc};
use warp::Warp;

pub(crate) struct Session {
    pub history: History,
    pub issue: Option<String>,
    pub positions: HashMap<String, String>,
    root: PathBuf,
    files: Option<Files>,
    stamp: Option<files::Stamp>,
    preamble: String,
    saved: Document,
}

impl Session {
    fn new(root: PathBuf, width: f64) -> Self {
        let initial = Document::new(width);
        Self {
            positions: fs::read(root.join("playheads.json"))
                .ok()
                .and_then(|bytes| serde_json::from_slice(&bytes).ok())
                .unwrap_or_default(),
            root,
            files: None,
            stamp: None,
            history: History::new(initial.clone()),
            saved: initial,
            issue: None,
            preamble: outline::HEADER.into(),
        }
    }

    pub fn open(root: PathBuf, width: f64) -> Self {
        let mut session = Self::new(root, width);
        session.refresh();
        session.history = History::new(session.history.current().clone());
        session
    }

    pub fn remember(&mut self, positions: HashMap<String, String>) -> std::io::Result<()> {
        if positions == self.positions {
            return Ok(());
        }
        let temp = self.root.join(format!(".{}.tmp", uuid::Uuid::new_v4()));
        let bytes = serde_json::to_vec_pretty(&positions)?;
        fs::write(&temp, bytes)
            .and_then(|_| fs::rename(&temp, self.root.join("playheads.json")))
            .inspect_err(|_| {
                let _ = fs::remove_file(&temp);
            })?;
        self.positions = positions;
        Ok(())
    }

    pub fn refresh(&mut self) -> bool {
        // Sample before reading so a rename during a read is noticed on the next tick.
        let stamp = Files::stamp(&self.root).ok();
        if stamp.is_some()
            && stamp == self.stamp
            && self.issue.is_none()
            && self.history.current() == &self.saved
        {
            return false;
        }
        self.stamp = stamp;
        let before = self.history.current().clone();
        let issue = self.sync(true).err();
        let changed = self.issue != issue || before != *self.history.current();
        self.issue = issue;
        changed
    }

    fn sync(&mut self, persist: bool) -> Result<(), String> {
        let io = |e: std::io::Error| e.to_string();
        if persist && self.files.is_none() {
            fs::create_dir_all(&self.root).map_err(io)?;
            if fs::read_dir(&self.root).map_err(io)?.next().is_none() {
                let files = Files {
                    templates: sexp::encode(&self.saved.scene.library)?,
                    org: self.saved.scene.outline(&self.preamble),
                    notes: String::new(),
                    warp: String::new(),
                    constraints: String::new(),
                    lisp: Layout::from(&self.saved).source()?,
                };
                files.save(&self.root, None).map_err(io)?;
                self.files = Some(files);
                return Ok(());
            }
        }
        let raw = Files::read(&self.root).map_err(io)?;
        let external = self.files.as_ref() != Some(&raw);
        let local = self.history.current();
        let dirty = local != &self.saved;
        if !external && !dirty {
            return Ok(());
        }
        // Camera history shares the same immutable scene. Preserve the validated
        // entry bytes and retain the normal stale-write check on atomic save.
        if !external
            && Arc::ptr_eq(&local.scene, &self.saved.scene)
            && let Some(entries) = raw
                .lisp
                .strip_prefix(&Layout::viewport_prefix(self.saved.viewport)?)
        {
            let mut lisp = Layout::viewport_prefix(local.viewport)?;
            lisp.push_str(entries);
            let next = Files { lisp, ..raw };
            next.save(&self.root, self.files.as_ref()).map_err(io)?;
            self.saved = local.clone();
            self.files = Some(next);
            return Ok(());
        }
        let layout: Layout = sexp::decode(&raw.lisp)?;
        let mut doc = local.clone();
        let mut notes = raw.notes.clone();
        let rewrite;
        let mut annotations = comments::Comments::default();
        let mut warp = raw.warp.clone();
        let disk_constraints = Constraints::read(&raw.constraints)?;
        let mut disk_warp = None;
        let mut positions = self.positions.clone();
        if external {
            let outline = Outline::parse(&raw.org, &self.saved.scene)?.resolve()?;
            doc = layout.document(&outline)?;
            let scene = Arc::make_mut(&mut doc.scene);
            if scene.load_notes(&raw.notes, &outline.copies, &self.saved.scene)? {
                notes = scene.notes_source();
            }
            if !raw.templates.is_empty() {
                let mut library: super::templates::Library = sexp::decode(&raw.templates)
                    .map_err(|e| e.replacen("layout.lisp", "template.lisp", 1))?;
                for template in &mut library.templates {
                    if let Some(animation) = &mut template.animation {
                        animation.expand_style_keys(&mut HashMap::new());
                    }
                }
                library.validate()?;
                Arc::make_mut(&mut doc.scene).library = Arc::new(library);
            }
            let transitions = Warp::read(&raw.warp)?;
            transitions.apply(&mut doc, &outline.copies, &disk_constraints)?;
            let scene = Arc::make_mut(&mut doc.scene);
            let mut migrated = scene.migrate_group_tracks(&mut positions)?;
            migrated |= scene.animation.expand_style_keys(&mut positions);
            if migrated {
                scene.validate_animation()?;
            }
            disk_warp = Some(transitions);
            if dirty {
                let before = doc.scene.notes_source();
                doc = self.saved.merge(local, &doc)?;
                let after = doc.scene.notes_source();
                if before != after {
                    notes = after;
                }
            }
            annotations = outline.annotations;
            self.preamble = outline.preamble;
            rewrite = outline.generated || dirty || migrated;
        } else {
            rewrite = !Arc::ptr_eq(&doc.scene, &self.saved.scene)
                && doc.scene.outline("") != self.saved.scene.outline("");
        }
        // Inspection stops before link repair, migrations and playheads reach disk.
        if !persist {
            self.history = History::new(doc);
            return Ok(());
        }
        if !external && !doc.scene.note_entries().eq(self.saved.scene.note_entries()) {
            notes = doc.scene.notes_source();
        }
        if notes.is_empty() && !raw.notes.is_empty() {
            notes = notes::HEADER.into();
        }
        let mut output = Layout::from(&doc);
        // When a layout run becomes Org markup, save both halves together.
        let rewrite = rewrite || (external && !layout.runs().eq(output.runs()));
        if !external && (rewrite || layout.entries.len() > output.entries.len()) {
            annotations = comments::Comments::split(&raw.org)?.1;
        }
        let org = if rewrite {
            annotations.restore(doc.scene.outline(&self.preamble))
        } else {
            raw.org.clone()
        };
        if !annotations.inactive.is_empty() {
            output.entries.extend(
                layout
                    .entries
                    .iter()
                    .filter(|(id, _)| {
                        annotations.inactive.contains(id)
                            && !doc.scene.objects.contains_key(id)
                            && !doc.scene.slides.contains_key(id)
                    })
                    .cloned(),
            );
            output.entries.sort_by(|a, b| a.0.cmp(&b.0));
        }
        let lisp = if layout == output {
            raw.lisp.clone()
        } else {
            output.source()?
        };
        if let Some(transitions) = disk_warp {
            let output = Warp::from(&doc);
            if output != transitions {
                warp = output.source()?;
            }
        } else if doc.scene.animation != self.saved.scene.animation {
            warp = Warp::from(&doc).source()?;
        }
        let constraints = Constraints::from(&doc);
        let constraints = if constraints == disk_constraints {
            raw.constraints.clone()
        } else {
            constraints.source()?
        };
        let templates = if !raw.templates.is_empty()
            && doc.scene.library == self.saved.scene.library
            && !external
        {
            raw.templates.clone()
        } else {
            sexp::encode(&doc.scene.library)?
        };
        let next = Files {
            templates,
            notes,
            org,
            lisp,
            warp,
            constraints,
        };
        next.save(&self.root, Some(&raw)).map_err(io)?;
        if positions != self.positions {
            self.remember(positions).map_err(io)?;
        }
        if external && &doc != self.history.current() {
            self.history
                .edit(Change::ExternalEdit, |current| *current = doc.clone());
        }
        self.saved = doc;
        self.files = Some(next);
        Ok(())
    }
}

impl Document {
    // Only needed when another writer saved between command intake and commit.
    fn merge(&self, local: &Self, disk: &Self) -> Result<Self, String> {
        let org = merge_file(
            self.scene.outline(""),
            local.scene.outline(""),
            disk.scene.outline(""),
        )?;
        let layout = merge_file(Layout::from(self), Layout::from(local), Layout::from(disk))?;
        let warp = merge_file(Warp::from(self), Warp::from(local), Warp::from(disk))?;
        let mut doc = layout.document(&Outline::parse(&org, &self.scene)?.resolve()?)?;
        let constraints = merge_file(
            Constraints::from(self),
            Constraints::from(local),
            Constraints::from(disk),
        )?;
        Arc::make_mut(&mut doc.scene).library = merge_file(
            self.scene.library.clone(),
            local.scene.library.clone(),
            disk.scene.library.clone(),
        )?;
        for (id, slide) in &mut Arc::make_mut(&mut doc.scene).slides {
            let notes = |scene: &Scene| scene.slides.get(id).and_then(|s| s.notes.clone());
            Arc::make_mut(slide).notes =
                merge_file(notes(&self.scene), notes(&local.scene), notes(&disk.scene))?;
        }
        warp.apply(&mut doc, &[], &constraints)?;
        Ok(doc)
    }
}

fn merge_file<T: PartialEq>(base: T, local: T, disk: T) -> Result<T, String> {
    if local == base {
        Ok(disk)
    } else if disk == base || disk == local {
        Ok(local)
    } else {
        Err("Concurrent changes. Restore the last disk version to retry.".into())
    }
}

#[cfg(test)]
mod tests;
