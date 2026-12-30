mod app;
mod mathimg;
mod session;
mod widgets;

use revelatio_noetica::{atlas, engine, modules, theme};

use std::path::PathBuf;

use engine::gpu::GpuContext;
use engine::module::{Engine, PointerEvent, ViewRef};

fn main() {
    env_logger::init();
    let args: Vec<String> = std::env::args().skip(1).collect();
    let result = match opening_scene(&args) {
        Some(Ok(scene)) => app::run(Some(scene)),
        Some(Err(e)) => Err(e),
        None if args.is_empty() => app::run(None),
        None => run_cli(&args),
    };
    if let Err(e) = result {
        eprintln!("error: {e:#}");
        std::process::exit(1);
    }
}

/// `revelatio <link>` and `revelatio <file.scene.json>` open the window at that
/// scene, so links work from a shell or a desktop launcher.
fn opening_scene(args: &[String]) -> Option<anyhow::Result<serde_json::Value>> {
    let first = args.first()?;
    if first.starts_with("--") {
        return None;
    }
    if session::is_link(first) {
        return Some(session::decode_link(first));
    }
    Some(
        std::fs::read_to_string(first)
            .map_err(anyhow::Error::from)
            .and_then(|text| serde_json::from_str(&text).map_err(anyhow::Error::from))
            .map_err(|e| e.context(format!("could not open scene {first}"))),
    )
}

fn flag(args: &[String], name: &str) -> Option<String> {
    args.iter()
        .position(|a| a == name)
        .and_then(|i| args.get(i + 1).cloned())
}

fn parse_size(s: &str) -> (u32, u32) {
    let mut it = s.split(['x', 'X']);
    let w = it.next().and_then(|v| v.parse().ok()).unwrap_or(1280);
    let h = it.next().and_then(|v| v.parse().ok()).unwrap_or(720);
    (w, h)
}

/// `--stroke 2.4` draws lines and points 2.4 times as thick, for large pictures.
fn stroke_scale(args: &[String]) -> f32 {
    flag(args, "--stroke")
        .and_then(|v| v.parse().ok())
        .filter(|v: &f32| v.is_finite())
        .map_or(1.0, |v| v.clamp(0.1, 20.0))
}

fn headless_engine() -> anyhow::Result<Engine> {
    let gpu = GpuContext::headless()?;
    Ok(Engine::new(gpu, modules::all()))
}

fn warmup(e: &mut Engine, t: f64) {
    let steps = 90;
    for i in 1..=steps {
        let tt = t * i as f64 / steps as f64;
        e.timeline.t = tt;
        let gpu = e.gpu.clone();
        for m in e.open_modules() {
            e.modules[m].update(&gpu, tt, t / steps as f64);
        }
    }
}

fn run_cli(args: &[String]) -> anyhow::Result<()> {
    match args[0].as_str() {
        "--list" => {
            let e = headless_engine()?;
            for i in 0..e.modules.len() {
                let info = e.modules[i].info();
                println!("{}  \u{2014}  {} ({})", info.id, info.name, info.tagline);
                for (j, m) in e.modules[i].modes().iter().enumerate() {
                    println!("    [{j}] {} ({}): {}", m.id, m.name, m.desc);
                }
            }
            Ok(())
        }
        "--catalog" => {
            let e = headless_engine()?;
            println!("{}", serde_json::to_string_pretty(&atlas::catalog(&e.modules))?);
            Ok(())
        }
        "--export" => {
            let which = args.get(1).map(String::as_str).unwrap_or("all");
            let (w, h) = parse_size(&flag(args, "--size").unwrap_or_default());
            let t = flag(args, "--t").and_then(|v| v.parse().ok()).unwrap_or(2.5);
            let out = PathBuf::from(flag(args, "--out").unwrap_or_else(|| "exports".into()));
            let mode_sel: Option<usize> = flag(args, "--mode").and_then(|v| v.parse().ok());
            let mut e = headless_engine()?;
            e.stroke = stroke_scale(args);
            let ids: Vec<(usize, String)> = (0..e.modules.len())
                .map(|i| (i, e.modules[i].info().id.to_string()))
                .filter(|(_, id)| which == "all" || id == which)
                .collect();
            anyhow::ensure!(!ids.is_empty(), "no module matches '{which}' (try --list)");
            for (idx, id) in ids {
                e.set_active(idx);
                warmup(&mut e, t);
                let n_modes = e.modules[idx].modes().len();
                for m in 0..n_modes {
                    if let Some(sel) = mode_sel {
                        if m != sel {
                            continue;
                        }
                    }
                    let mode_id = e.modules[idx].modes()[m].id;
                    let path = out.join(format!("{}_{}.png", id.replace('.', "_"), mode_id));
                    e.export_png(ViewRef { module: idx, mode: m }, w, h, &path)?;
                    println!("wrote {}", path.display());
                }
            }
            Ok(())
        }
        "--frames" => {
            let which = args.get(1).cloned().unwrap_or_default();
            let (w, h) = parse_size(&flag(args, "--size").unwrap_or_default());
            let n: usize = flag(args, "--n").and_then(|v| v.parse().ok()).unwrap_or(150);
            let fps: u32 = flag(args, "--fps").and_then(|v| v.parse().ok()).unwrap_or(30);
            let mode: usize = flag(args, "--mode").and_then(|v| v.parse().ok()).unwrap_or(0);
            let out = PathBuf::from(
                flag(args, "--out").unwrap_or_else(|| format!("exports/frames_{which}")),
            );
            let mut e = headless_engine()?;
            e.stroke = stroke_scale(args);
            let idx = (0..e.modules.len())
                .find(|&i| e.modules[i].info().id == which)
                .ok_or_else(|| anyhow::anyhow!("unknown module '{which}' (try --list)"))?;
            e.set_active(idx);
            e.export_frames(ViewRef { module: idx, mode }, (w, h), n, fps, &out)?;
            println!("wrote {n} frames to {}", out.display());
            Ok(())
        }
        "--film" => {
            // Raw RGBA frames of a scene on standard output, for ffmpeg to encode.
            let path = PathBuf::from(args.get(1).cloned().unwrap_or_default());
            let number = |name: &str, or: f64| -> f64 {
                flag(args, name).and_then(|v| v.parse().ok()).unwrap_or(or)
            };
            let (w, h) = parse_size(&flag(args, "--size").unwrap_or_default());
            let (n, dt) = (number("--n", 360.0) as usize, number("--dt", 1.0 / 30.0));
            let mut e = headless_engine()?;
            e.stroke = stroke_scale(args);
            e.load_scene(&path)?;
            let from = e.timeline.t;
            e.timeline.t = 0.0;
            e.timeline.span = f64::MAX;
            e.timeline.playing = true;
            // Simulations have to live through the time before the first frame. Speed is
            // applied by `tick`, so a scene at half speed takes twice the frames.
            while e.timeline.t + 1e-9 < from {
                let step = (from - e.timeline.t).min(1.0 / 60.0 * e.timeline.speed);
                e.tick(step / e.timeline.speed);
            }
            let spin = number("--spin", 0.0) as f32;
            let view = e.focused();
            let motion = Motion::new(
                &flag(args, "--move").unwrap_or_default(),
                number("--over", n as f64 * dt),
                *e.camera(view.module, view.mode),
            );
            let mut out = std::io::BufWriter::new(std::io::stdout().lock());
            for i in 0..n {
                motion.apply(&mut e, view, i as f64 * dt);
                if i > 0 {
                    // Small steps, as on screen, whatever the film's own rate.
                    let steps = (dt * 60.0).ceil().max(1.0);
                    for _ in 0..steps as usize {
                        e.tick(dt / steps);
                    }
                }
                if spin != 0.0 {
                    let cam = e.camera(view.module, view.mode);
                    if let engine::camera::CamKind::Orbit { yaw, .. } = &mut cam.kind {
                        *yaw += if i > 0 { spin * dt as f32 } else { 0.0 };
                    }
                }
                std::io::Write::write_all(&mut out, &e.render_still(view, w, h)?)?;
            }
            Ok(())
        }
        "--scene" => {
            let path = PathBuf::from(args.get(1).cloned().unwrap_or_default());
            let mut e = headless_engine()?;
            e.stroke = stroke_scale(args);
            e.load_scene(&path)?;
            let (w, h) = parse_size(&flag(args, "--size").unwrap_or_default());
            let out = PathBuf::from(flag(args, "--out").unwrap_or_else(|| "exports/scene.png".into()));
            let t = e.timeline.t;
            warmup(&mut e, t.max(0.01));
            e.timeline.t = t;
            e.export_png(e.focused(), w, h, &out)?;
            println!("wrote {}", out.display());
            Ok(())
        }
        other => anyhow::bail!(
            "unknown command '{other}'. Usage:\n  revelatio                      launch the atlas\n  revelatio <file.scene.json>    launch at a saved scene\n  revelatio '<revelatio:scene?...>'  launch at a copied scene link\n  revelatio --list               list modules & representations\n  revelatio --export <id|all> [--mode N] [--size WxH] [--t sec] [--out dir]\n  revelatio --frames <id> [--mode N] [--n 150] [--fps 30] [--size WxH] [--out dir]\n  revelatio --scene <file.json> [--size WxH] [--out png]\n  revelatio --film <file.json> [--size WxH] [--n frames] [--dt sec] [--spin rad/s] [--move 'key=lo~hi;key=a,b;zoom=x,y,factor;tip=rad;hold=x,y,r'] [--over sec]   raw RGBA to stdout\n  revelatio --catalog            everything written about the atlas, as JSON"
        ),
    }
}

/// What moves during a film, coming back to where it began after `over` seconds.
struct Motion {
    moves: Vec<(String, Vec<f64>, bool)>,
    over: f64,
    from: engine::camera::Camera,
}

impl Motion {
    /// `key=lo~hi` swings a control there and back, `key=a,b,c` takes its values in turn.
    /// `zoom=x,y,factor` closes in on a point, `tip=angle` nods a solid view, and
    /// `hold=x,y,radius` takes hold at a point and leads it round a circle.
    fn new(text: &str, over: f64, from: engine::camera::Camera) -> Self {
        let moves = text
            .split(';')
            .filter_map(|m| m.split_once('='))
            .map(|(key, v)| {
                let numbers = v.split([',', '~']).filter_map(|x| x.trim().parse().ok());
                (key.trim().to_owned(), numbers.collect(), v.contains('~'))
            })
            .collect();
        Self { moves, over, from }
    }

    fn apply(&self, e: &mut Engine, view: ViewRef, at: f64) {
        use engine::camera::CamKind;
        let u = (at / self.over).fract();
        let (sin, cos) = (u * std::f64::consts::TAU).sin_cos();
        let there = 0.5 - 0.5 * cos;
        for (key, v, swing) in &self.moves {
            match (key.as_str(), v.as_slice()) {
                ("zoom", &[x, y, factor]) => {
                    let k = factor.powf(-there) as f32;
                    let p = glam::vec3(x as f32, y as f32, self.from.target.z);
                    let cam = e.camera(view.module, view.mode);
                    cam.target = p + (self.from.target - p) * k;
                    if let CamKind::Plane { half_h } = self.from.kind {
                        cam.kind = CamKind::Plane { half_h: half_h * k };
                    }
                }
                ("tip", &[angle]) => {
                    if let (CamKind::Orbit { pitch, .. }, CamKind::Orbit { pitch: now, .. }) =
                        (self.from.kind, &mut e.camera(view.module, view.mode).kind)
                    {
                        *now = pitch + (angle * sin) as f32;
                    }
                }
                ("hold", &[x, y, r]) => {
                    let p = glam::vec2((x + r * sin) as f32, (y + r * (1.0 - cos)) as f32);
                    let module = &mut e.modules[view.module];
                    if at == 0.0 {
                        module.pointer(view.mode, PointerEvent::Down(p));
                    }
                    module.pointer(view.mode, PointerEvent::Drag(p));
                }
                (key, &[lo, hi]) if *swing => {
                    let v = lo + (hi - lo) * there;
                    e.modules[view.module].params().set_number(key, v);
                }
                (key, v) if !v.is_empty() => {
                    let v = v[(u * v.len() as f64) as usize % v.len()];
                    e.modules[view.module].params().set_number(key, v);
                }
                _ => {}
            }
        }
    }
}
