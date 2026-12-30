//! One view of the atlas on a canvas in a web page. JavaScript owns the page, the
//! controls and the clock; this owns the engine and what is drawn.

use serde_json::{json, Value};
use wasm_bindgen::prelude::*;
use web_sys::HtmlCanvasElement;

use crate::atlas::{catalog, guides};
use crate::engine::camera::CamKind;
use crate::engine::gpu::{GpuContext, ViewTarget, FORMAT};
use crate::engine::module::{Engine, InsRole, Labels, PointerEvent, ViewRef};
use crate::engine::params::PValue;
use crate::modules;
use crate::theme;

fn fail(e: impl std::fmt::Display) -> JsError {
    JsError::new(&e.to_string())
}

/// A page's canvas may be a thumbnail or a wall: strokes keep their share of it.
fn stroke(height: u32) -> f32 {
    (height as f32 / 900.0).clamp(0.3, 6.0)
}

#[wasm_bindgen]
pub struct View {
    engine: Engine,
    at: ViewRef,
    surface: wgpu::Surface<'static>,
    config: wgpu::SurfaceConfiguration,
    target: ViewTarget,
}

#[wasm_bindgen]
impl View {
    /// Open `view` of `chamber` on `canvas`, whose width and height are in device pixels.
    pub async fn open(
        canvas: HtmlCanvasElement,
        chamber: String,
        view: String,
    ) -> Result<View, JsError> {
        console_error_panic_hook::set_once();
        let (width, height) = (canvas.width().max(8), canvas.height().max(8));
        let instance = wgpu::Instance::new(&wgpu::InstanceDescriptor {
            backends: wgpu::Backends::GL,
            ..Default::default()
        });
        let surface = instance
            .create_surface(wgpu::SurfaceTarget::Canvas(canvas))
            .map_err(fail)?;
        let adapter = instance
            .request_adapter(&wgpu::RequestAdapterOptions {
                power_preference: wgpu::PowerPreference::HighPerformance,
                compatible_surface: Some(&surface),
                force_fallback_adapter: false,
            })
            .await
            .map_err(fail)?;
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor {
                label: Some("revelatio-web"),
                required_features: wgpu::Features::empty(),
                required_limits: wgpu::Limits::downlevel_webgl2_defaults()
                    .using_resolution(adapter.limits()),
                memory_hints: wgpu::MemoryHints::default(),
                trace: wgpu::Trace::Off,
            })
            .await
            .map_err(fail)?;
        let config = wgpu::SurfaceConfiguration {
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT,
            format: FORMAT,
            width,
            height,
            present_mode: wgpu::PresentMode::Fifo,
            desired_maximum_frame_latency: 2,
            alpha_mode: wgpu::CompositeAlphaMode::Auto,
            view_formats: vec![],
        };
        surface.configure(&device, &config);

        let gpu = GpuContext { device, queue };
        // Only the chamber asked for: the others would cost start-up time unseen.
        let chambers: Vec<_> = modules::all()
            .into_iter()
            .filter(|m| m.info().id == chamber)
            .collect();
        let mode = chambers
            .first()
            .and_then(|m| m.modes().iter().position(|v| v.id == view))
            .ok_or_else(|| JsError::new("no such view"))?;
        let mut engine = Engine::new(gpu, chambers);
        let at = ViewRef { module: 0, mode };
        engine.open_view(at);
        engine.stroke = stroke(height);
        let target = ViewTarget::new(&engine.gpu, &engine.rend.view_bgl, width, height);
        Ok(View {
            engine,
            at,
            surface,
            config,
            target,
        })
    }

    pub fn resize(&mut self, width: u32, height: u32) {
        let (width, height) = (width.max(8), height.max(8));
        if (width, height) == (self.config.width, self.config.height) {
            return;
        }
        (self.config.width, self.config.height) = (width, height);
        self.surface
            .configure(&self.engine.gpu.device, &self.config);
        self.engine.stroke = stroke(height);
        let gpu = &self.engine.gpu;
        self.target = ViewTarget::new(gpu, &self.engine.rend.view_bgl, width, height);
    }

    /// Advance by `dt` real seconds and draw.
    pub fn frame(&mut self, dt: f64) -> Result<(), JsError> {
        self.engine.tick(dt);
        self.draw()
    }

    pub fn draw(&mut self) -> Result<(), JsError> {
        let frame = match self.surface.get_current_texture() {
            Ok(f) => f,
            Err(_) => {
                self.surface
                    .configure(&self.engine.gpu.device, &self.config);
                self.surface.get_current_texture().map_err(fail)?
            }
        };
        self.target.resolve_view = frame.texture.create_view(&Default::default());
        self.engine.render_view(self.at, &self.target);
        frame.present();
        Ok(())
    }

    /// Words over the picture as `[x, y, across, down, text, size, colour, face]`, for a
    /// box of `width` by `height`. `across` and `down` are 0 at the start, 1 at the end.
    pub fn labels(&mut self, width: f32, height: f32) -> String {
        let mut labels = Labels::default();
        let mut cam = *self.engine.camera(self.at.module, self.at.mode);
        cam.aspect = width / height.max(1.0);
        let rect = egui::Rect::from_min_size(egui::Pos2::ZERO, egui::vec2(width, height));
        let t = self.engine.timeline.t;
        self.engine.modules[self.at.module].overlay(&mut labels, rect, &cam, self.at.mode, t);
        let list: Vec<Value> = labels
            .0
            .iter()
            .map(|l| {
                let c = l.color;
                json!([
                    l.pos.x,
                    l.pos.y,
                    l.align.x().to_factor(),
                    l.align.y().to_factor(),
                    l.text,
                    l.font.size,
                    format!("rgb({} {} {})", c.r(), c.g(), c.b()),
                    if l.font.family == theme::math() {
                        "math"
                    } else {
                        "ui"
                    },
                ])
            })
            .collect();
        Value::from(list).to_string()
    }

    /// The controls that change this view right now, with their values.
    pub fn controls(&self) -> String {
        let m = &self.engine.modules[self.at.module];
        let keys = m
            .modes()
            .get(self.at.mode)
            .and_then(|v| guides::guide(m.info().id, v.id))
            .map(|g| g.params)
            .unwrap_or_default();
        let list: Vec<Value> = keys
            .iter()
            .filter(|k| m.param_in_use(k))
            .filter_map(|k| m.params_ref().param(k))
            .map(catalog::param)
            .collect();
        Value::from(list).to_string()
    }

    /// Set a control from a number, whatever its kind. False if there is no such control.
    pub fn set(&mut self, key: &str, value: f64) -> bool {
        let params = self.engine.modules[self.at.module].params();
        let Some(current) = params.param(key).map(|p| p.value) else {
            return false;
        };
        let value = match current {
            PValue::F(_) => PValue::F(value),
            PValue::I(_) => PValue::I(value.round() as i64),
            PValue::B(_) => PValue::B(value != 0.0),
            PValue::C(_) => PValue::C(value.max(0.0) as usize),
        };
        params.set(key, value)
    }

    /// Run a slider back and forth across its range, or stop it.
    pub fn sweep(&mut self, key: &str) -> bool {
        let params = self.engine.modules[self.at.module].params_ref();
        let Some(key) = params.param(key).map(|p| p.key) else {
            return false;
        };
        self.engine.toggle_sweep(self.at.module, key);
        self.engine.is_sweeping(self.at.module, key)
    }

    /// What the chamber says about itself at this moment: `[role, text]` lines.
    pub fn values(&self) -> String {
        let lines: Vec<Value> = self.engine.modules[self.at.module]
            .inspector(self.engine.timeline.t)
            .iter()
            .filter(|l| l.role == InsRole::Value)
            .map(|l| json!(l.text))
            .collect();
        Value::from(lines).to_string()
    }

    pub fn reset(&mut self) {
        self.engine.reset_params(self.at.module);
        self.engine.reset_camera(self.at.module, self.at.mode);
        self.engine.timeline.restart();
    }

    pub fn reset_camera(&mut self) {
        self.engine.reset_camera(self.at.module, self.at.mode);
    }

    /// True if a primary drag belongs to the mathematics rather than the camera.
    pub fn touches(&mut self) -> bool {
        self.flat() && self.engine.modules[self.at.module].wants_pointer(self.at.mode)
    }

    pub fn flat(&mut self) -> bool {
        let cam = self.engine.camera(self.at.module, self.at.mode);
        matches!(cam.kind, CamKind::Plane { .. })
    }

    /// A press (0), drag (1) or release (2) at `x`, `y` across a box of `w` by `h`.
    pub fn touch(&mut self, stage: u8, x: f32, y: f32, w: f32, h: f32) {
        let mut cam = *self.engine.camera(self.at.module, self.at.mode);
        cam.aspect = w / h.max(1.0);
        let p = cam.unproject_plane(glam::vec2(x / w * 2.0 - 1.0, 1.0 - y / h * 2.0));
        let ev = match stage {
            0 => PointerEvent::Down(p),
            1 => PointerEvent::Drag(p),
            _ => PointerEvent::Up,
        };
        self.engine.modules[self.at.module].pointer(self.at.mode, ev);
    }

    /// Turn a solid view, or slide a flat one.
    pub fn drag(&mut self, dx: f32, dy: f32, w: f32, h: f32) {
        let cam = self.engine.camera(self.at.module, self.at.mode);
        cam.aspect = w / h.max(1.0);
        cam.drag(dx, dy, (w, h));
    }

    pub fn pan(&mut self, dx: f32, dy: f32, w: f32, h: f32) {
        let cam = self.engine.camera(self.at.module, self.at.mode);
        cam.aspect = w / h.max(1.0);
        cam.pan(dx, dy, (w, h));
    }

    pub fn zoom(&mut self, amount: f32) {
        self.engine
            .camera(self.at.module, self.at.mode)
            .zoom(amount);
    }

    /// Where the camera is, as numbers: `x,y,z,half height` for a flat view and
    /// `x,y,z,distance,pitch,yaw` for a solid one. Empty until somebody moves it.
    pub fn camera(&mut self) -> Vec<f32> {
        if !self.engine.camera_moved(self.at.module, self.at.mode) {
            return Vec::new();
        }
        let cam = *self.engine.camera(self.at.module, self.at.mode);
        let mut out = cam.target.to_array().to_vec();
        match cam.kind {
            CamKind::Plane { half_h } => out.push(half_h),
            CamKind::Orbit { dist, pitch, yaw } => out.extend([dist, pitch, yaw]),
        }
        out
    }

    /// Put the camera where `camera` said it was. Anything malformed is ignored.
    pub fn look(&mut self, at: &[f32]) {
        let state = match (self.flat(), at) {
            (true, &[x, y, z, h]) => json!({ "target": [x, y, z], "half_h": h }),
            (false, &[x, y, z, d, p, w]) => {
                json!({ "target": [x, y, z], "dist": d, "pitch": p, "yaw": w })
            }
            _ => return,
        };
        self.engine
            .camera(self.at.module, self.at.mode)
            .apply_json(&state);
    }

    pub fn time(&self) -> f64 {
        self.engine.timeline.t
    }

    pub fn span(&self) -> f64 {
        self.engine.timeline.span
    }

    pub fn seek(&mut self, t: f64) {
        self.engine.timeline.seek(t);
        // A paused view still has to catch up with the time it was given.
        let playing = std::mem::replace(&mut self.engine.timeline.playing, true);
        self.engine.tick(0.0);
        self.engine.timeline.playing = playing;
    }

    pub fn playing(&self) -> bool {
        self.engine.timeline.playing
    }

    pub fn play(&mut self, on: bool) {
        self.engine.timeline.playing = on;
    }

    /// Camera, controls, time and what was placed by hand, to come back to.
    pub fn scene(&mut self) -> String {
        self.engine.scene_json().to_string()
    }

    pub fn restore(&mut self, scene: &str) -> bool {
        serde_json::from_str(scene).is_ok_and(|v| self.engine.apply_scene(&v).is_ok())
    }
}
