use super::Session;
use std::{
    fs,
    io::{self, Write},
    path::Path,
};

impl Session {
    // This file belongs to the author once created. Never truncate a custom
    // prompt or follow an existing destination symlink.
    pub(crate) fn guide_agents(&self, resources: &Path, editor: &Path) -> io::Result<()> {
        let path = self.root.join("AGENTS.md");
        if path.try_exists()? || self.root.join("agents.md").try_exists()? {
            return Ok(());
        }
        let docs = resources.join("docs/reference");
        let cli = editor.with_file_name(format!("elucidator{}", std::env::consts::EXE_SUFFIX));
        let command = cli.display().to_string().replace('\'', "'\\''");
        let instruction = format!(
            "You’re inside an Elucidate presentation. Read `{}/storage.md` and `{}/elucidator.md`. Inspect the files and ask what to make. Edit in place, preserve unrelated content, IDs and links, then run `'{command}' validate .`.\n",
            docs.display(),
            docs.display()
        );
        if instruction.lines().count() != 1 {
            return Ok(());
        }
        fs::File::create_new(path)?.write_all(instruction.as_bytes())
    }
}

#[test]
fn one_line_points_at_the_installed_copy_and_preserves_author_instructions() {
    let root = std::env::temp_dir().join(format!("{}.elucidation", uuid::Uuid::new_v4()));
    let session = Session::open(root.clone(), 800.);
    let resources = Path::new("/Apps With Spaces/Elucidate.app/Contents/Resources");
    let editor = Path::new("/Apps With Spaces/Elucidate.app/Contents/MacOS/elucidate");
    session.guide_agents(resources, editor).unwrap();
    let path = root.join("AGENTS.md");
    let instructions = fs::read_to_string(&path).unwrap();
    assert_eq!(instructions.lines().count(), 1);
    assert!(instructions.contains("Resources/docs/reference/storage.md"));
    assert!(instructions.contains("MacOS/elucidator"));
    fs::write(&path, "my own instructions").unwrap();
    session.guide_agents(resources, editor).unwrap();
    assert_eq!(fs::read_to_string(path).unwrap(), "my own instructions");
    fs::remove_dir_all(root).unwrap();
}
