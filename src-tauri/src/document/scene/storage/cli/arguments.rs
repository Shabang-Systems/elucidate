use std::{ffi::OsString, path::PathBuf};

const HELP: &str = "elucidator validate [DECK]
elucidator status [DECK [SLIDE [BUILD]]]
elucidator render [DECK [SLIDE [BUILD]]] [-o FILE.png]
elucidator render DECK SLIDE FROM..TO -o DIRECTORY [--fps 1..60]

DECK defaults to the current directory. SLIDE is a number (from 1),
exact title or UUID. BUILD is a number (from 0), UUID or last.
Render defaults to slide 1, build 0 and PNG on stdout.
A range creates numbered PNGs and a playable index.html in a new directory.";

pub(super) struct Arguments {
    pub command: String,
    pub root: PathBuf,
    pub selection: Vec<String>,
    pub output: Option<PathBuf>,
    pub fps: Option<u8>,
}

impl Arguments {
    pub fn parse(mut args: impl Iterator<Item = OsString>) -> Result<Option<Self>, String> {
        let command = args
            .next()
            .unwrap_or_default()
            .into_string()
            .map_err(|_| HELP)?;
        match command.as_str() {
            "" | "-h" | "--help" | "help" => {
                println!("{HELP}");
                return Ok(None);
            }
            "-V" | "--version" => {
                println!("elucidator {}", env!("CARGO_PKG_VERSION"));
                return Ok(None);
            }
            "validate" | "status" | "render" => {}
            _ => return Err(HELP.into()),
        }
        let mut positional = Vec::new();
        let mut output = None;
        let mut fps = None;
        while let Some(arg) = args.next() {
            match arg.to_str() {
                Some("--help" | "-h") => {
                    println!("{HELP}");
                    return Ok(None);
                }
                Some("-o" | "--output") if command == "render" && output.is_none() => {
                    output = Some(PathBuf::from(args.next().ok_or(HELP)?))
                }
                Some("--fps") if command == "render" && fps.is_none() => {
                    fps = Some(
                        args.next()
                            .and_then(|s| s.to_str()?.parse::<u8>().ok())
                            .filter(|n| (1..=60).contains(n))
                            .ok_or("Expected --fps between 1 and 60")?,
                    )
                }
                Some("--") => {
                    positional.extend(args);
                    break;
                }
                Some(option) if option.starts_with('-') => {
                    return Err(format!("Unexpected option: {option}\n{HELP}"));
                }
                _ => positional.push(arg),
            }
        }
        let mut positional = positional.into_iter();
        let root = positional
            .next()
            .map_or_else(|| PathBuf::from("."), PathBuf::from);
        if positional.len() > 2 || (command == "validate" && positional.len() > 0) {
            return Err(HELP.into());
        }
        let selection = positional
            .map(OsString::into_string)
            .collect::<Result<_, _>>()
            .map_err(|_| HELP)?;
        Ok(Some(Self {
            command,
            root,
            selection,
            output,
            fps,
        }))
    }
}

#[test]
fn paths_and_options_are_unambiguous() {
    let parse = |args: &str| Arguments::parse(args.split_whitespace().map(OsString::from));
    assert!(parse("status . 1 2 --fps 6").is_err());
    assert!(parse("validate . 1").is_err());
    assert!(parse("render . 1 0..2 --fps 0").is_err());
    assert!(parse("render --fps 61").is_err());
    assert!(parse("render -o file -o file").is_err());
    assert_eq!(parse("validate").unwrap().unwrap().root, PathBuf::from("."));
    let job = parse("render --fps 24 -o frames -- -example 2 1..last")
        .unwrap()
        .unwrap();
    assert_eq!(job.selection, ["2", "1..last"]);
    assert_eq!(job.root, PathBuf::from("-example"));
    assert_eq!(job.fps, Some(24));
}
