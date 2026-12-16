mod files;
mod kind;
mod layer;
mod layout;
mod lists;
mod outline;
mod sexp;

use super::{Content, Object, Point, Scene, Slide, path, style};
use crate::document::{Change, Document, History};
use files::Files;
use layout::Layout;
use outline::Outline;
use std::{fs, path::PathBuf, sync::Arc};

pub(crate) struct Session {
    pub history: History,
    pub issue: Option<String>,
    root: PathBuf,
    files: Option<Files>,
    stamp: Option<files::Stamp>,
    preamble: String,
    saved: Document,
}

impl Session {
    pub fn open(root: PathBuf, width: f64) -> Self {
        let initial = Document::new(width);
        let mut session = Self {
            root,
            files: None,
            stamp: None,
            history: History::new(initial.clone()),
            saved: initial,
            issue: None,
            preamble: outline::HEADER.into(),
        };
        session.refresh();
        session.history = History::new(session.history.current().clone());
        session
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
        let issue = self.sync().err();
        let changed = self.issue != issue || before != *self.history.current();
        self.issue = issue;
        changed
    }

    fn sync(&mut self) -> Result<(), String> {
        let io = |e: std::io::Error| e.to_string();
        if self.files.is_none() {
            fs::create_dir_all(&self.root).map_err(io)?;
            if fs::read_dir(&self.root).map_err(io)?.next().is_none() {
                let files = Files {
                    org: self.saved.scene.outline(&self.preamble),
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
        let layout: Layout = sexp::decode(&raw.lisp)?;
        let mut doc = local.clone();
        let mut org = raw.org.clone();
        if external {
            let outline = Outline::parse(&raw.org, &self.saved.scene)?;
            doc = layout.document(&outline)?;
            if dirty {
                doc = self.saved.merge(local, &doc)?;
            }
            self.preamble = outline.preamble;
            if outline.generated || dirty {
                org = doc.scene.outline(&self.preamble);
            }
        } else if !Arc::ptr_eq(&doc.scene, &self.saved.scene)
            && doc.scene.outline("") != self.saved.scene.outline("")
        {
            org = doc.scene.outline(&self.preamble);
        }
        let output = Layout::from(&doc);
        let lisp = if layout == output {
            raw.lisp.clone()
        } else {
            output.source()?
        };
        let next = Files { org, lisp };
        next.save(&self.root, Some(&raw)).map_err(io)?;
        if external && &doc != local {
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
        layout.document(&Outline::parse(&org, &self.scene)?)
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
