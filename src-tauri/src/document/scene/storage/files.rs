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
    pub warp: String,
}

pub(super) type Stamp = [(SystemTime, u64); 3];

impl Files {
    pub fn stamp(root: &Path) -> io::Result<Stamp> {
        let stat = |name: &str| -> io::Result<_> {
            let info = fs::metadata(root.join(name))?;
            Ok((info.modified()?, info.len()))
        };
        let warp = match stat("warp.lisp") {
            Err(e) if e.kind() == io::ErrorKind::NotFound => (SystemTime::UNIX_EPOCH, 0),
            result => result?,
        };
        Ok([stat("slides.org")?, stat("layout.lisp")?, warp])
    }

    pub fn read(root: &Path) -> io::Result<Self> {
        Ok(Self {
            warp: match fs::read_to_string(root.join("warp.lisp")) {
                Err(e) if e.kind() == io::ErrorKind::NotFound => String::new(),
                Ok(text) if text.is_empty() => {
                    return Err(io::Error::new(
                        io::ErrorKind::InvalidData,
                        "warp.lisp: empty file",
                    ));
                }
                result => result?,
            },
            org: fs::read_to_string(root.join("slides.org"))?,
            lisp: fs::read_to_string(root.join("layout.lisp"))?,
        })
    }

    pub fn save(&self, root: &Path, expected: Option<&Self>) -> io::Result<()> {
        let mut pending = vec![];
        let result = (|| {
            for (name, body, old) in [
                ("layout.lisp", &self.lisp, expected.map(|f| &f.lisp)),
                ("warp.lisp", &self.warp, expected.map(|f| &f.warp)),
                ("slides.org", &self.org, expected.map(|f| &f.org)),
            ] {
                if Some(body) == old || old.is_none() && body.is_empty() {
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
