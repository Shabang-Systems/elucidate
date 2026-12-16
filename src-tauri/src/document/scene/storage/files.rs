use std::{
    fs,
    io::{self, Write},
    path::Path,
    time::SystemTime,
};
use uuid::Uuid;

#[derive(PartialEq, Default)]
pub(super) struct Files {
    pub org: String,
    pub lisp: String,
}

pub(super) type Stamp = [(SystemTime, u64); 2];

impl Files {
    pub fn stamp(root: &Path) -> io::Result<Stamp> {
        let stat = |name: &str| -> io::Result<_> {
            let info = fs::metadata(root.join(name))?;
            Ok((info.modified()?, info.len()))
        };
        Ok([stat("slides.org")?, stat("layout.lisp")?])
    }

    pub fn read(root: &Path) -> io::Result<Self> {
        Ok(Self {
            org: fs::read_to_string(root.join("slides.org"))?,
            lisp: fs::read_to_string(root.join("layout.lisp"))?,
        })
    }

    pub fn save(&self, root: &Path, expected: Option<&Self>) -> io::Result<()> {
        let mut pending = vec![];
        let result = (|| {
            for (name, body, old) in [
                ("layout.lisp", &self.lisp, expected.map(|f| &f.lisp)),
                ("slides.org", &self.org, expected.map(|f| &f.org)),
            ] {
                if Some(body) == old {
                    continue;
                }
                let temp = root.join(format!(".{}.tmp", Uuid::new_v4()));
                let mut file = fs::File::create_new(&temp)?;
                pending.push((temp, root.join(name)));
                file.write_all(body.as_bytes())?;
                file.sync_all()?;
            }
            if pending.is_empty() {
                return Ok(());
            }
            if let Some(old) = expected
                && &Self::read(root)? != old
            {
                return Err(io::Error::other("Files changed while saving"));
            }
            for (temp, target) in &pending {
                if expected.is_none() {
                    fs::hard_link(temp, target)?;
                } else {
                    fs::rename(temp, target)?;
                }
            }
            Ok(())
        })();
        for (temp, _) in pending {
            let _ = fs::remove_file(temp);
        }
        result
    }
}
