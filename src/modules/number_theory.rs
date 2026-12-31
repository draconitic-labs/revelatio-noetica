//! Number theory made visible: prime constellations, modular string art,
//! and a walk along the critical line.

use std::f64::consts::{PI, TAU};

use glam::Vec3;

use crate::engine::camera::Camera;
use crate::engine::draw::{LineLayer, Renderers, Scene};
use crate::engine::gpu::GpuContext;
use crate::engine::module::*;
use crate::engine::params::Params;
use crate::modules::util::{phase_color, with_alpha};
use crate::theme::Branch;

const PRIME_GREEN: [f32; 4] = [0.65, 0.95, 0.50, 1.0];
const GOLD_N: [f32; 4] = [0.90, 0.76, 0.42, 1.0];
const WALK_BLUE: [f32; 4] = [0.42, 0.60, 0.95, 1.0];

/// How fast the zeta view climbs the critical line, and how much of the line it shows.
const CLIMB: f64 = 4.0;
const CLIMB_SHOWN: f64 = 56.0;
/// The zeta curve is worked out once, at this spacing, up to this height.
const CURVE_STEP: f64 = 0.02;
const CURVE_TOP: f64 = 180.0;

const N_ULAM: usize = 40_000;

fn sieve(n: usize) -> Vec<bool> {
    let mut is_p = vec![true; n + 1];
    is_p[0] = false;
    if n >= 1 {
        is_p[1] = false;
    }
    let mut i = 2;
    while i * i <= n {
        if is_p[i] {
            let mut j = i * i;
            while j <= n {
                is_p[j] = false;
                j += i;
            }
        }
        i += 1;
    }
    is_p
}

/// Ulam spiral coordinate of n (1 at origin, counter-clockwise square spiral).
fn ulam_xy(n: usize) -> (i32, i32) {
    if n == 1 {
        return (0, 0);
    }
    let m = n as i64 - 1;
    let k = (((m as f64).sqrt() as i64 + 1) / 2).max(1);
    let side = 2 * k;
    let start = (2 * k - 1) * (2 * k - 1); // last number of previous ring
    let off = m + 1 - start - 1; // 0-based position along the ring
    let leg = off / side;
    let pos = off % side;
    let (x, y) = match leg {
        0 => (k, -k + 1 + pos),
        1 => (k - 1 - pos, k),
        2 => (-k, k - 1 - pos),
        _ => (-k + 1 + pos, -k),
    };
    (x as i32, y as i32)
}

/// zeta(re + i im) for re > 0, by Euler-Maclaurin summation: the terms below N, then
/// ten corrections with the Bernoulli numbers. N past |im| keeps them shrinking fast.
fn zeta(re: f64, im: f64) -> (f64, f64) {
    // B_2k / (2k)!
    const B: [f64; 10] = [
        1.0 / 12.0,
        -1.0 / 720.0,
        1.0 / 30_240.0,
        -1.0 / 1_209_600.0,
        1.0 / 47_900_160.0,
        -691.0 / 1_307_674_368_000.0,
        1.0 / 74_724_249_600.0,
        -3617.0 / 10_670_622_842_880_000.0,
        43_867.0 / 5_109_094_217_170_944_000.0,
        -174_611.0 / 802_857_662_698_291_200_000.0,
    ];
    let mul = |a: (f64, f64), b: (f64, f64)| (a.0 * b.0 - a.1 * b.1, a.0 * b.1 + a.1 * b.0);
    // n^-(re + i im)
    let power = |n: f64| {
        let (sin, cos) = (-im * n.ln()).sin_cos();
        (n.powf(-re) * cos, n.powf(-re) * sin)
    };
    let n = 20.0 + im.abs().ceil();
    let mut sum = (0.0, 0.0);
    for k in 1..n as usize {
        let p = power(k as f64);
        sum = (sum.0 + p.0, sum.1 + p.1);
    }
    let last = power(n);
    // n^(1-s) / (s-1)
    let d = (re - 1.0) * (re - 1.0) + im * im;
    let tail = mul(last, (n * (re - 1.0) / d, -n * im / d));
    sum.0 += tail.0 + 0.5 * last.0;
    sum.1 += tail.1 + 0.5 * last.1;
    let mut term = mul((re / n, im / n), last);
    for (k, b) in B.iter().enumerate() {
        sum.0 += b * term.0;
        sum.1 += b * term.1;
        let j = 2.0 * k as f64;
        term = mul(term, ((re + j + 1.0) / n, im / n));
        term = mul(term, ((re + j + 2.0) / n, im / n));
    }
    sum
}

/// Hardy's Z: zeta(1/2 + it) turned to lie along the real axis, so a zero is a change
/// of sign. The angle is the Riemann-Siegel theta, by Stirling's series.
fn hardy(t: f64, z: (f64, f64)) -> f64 {
    let theta = 0.5 * t * (t / TAU).ln() - 0.5 * t - PI / 8.0
        + 1.0 / (48.0 * t)
        + 7.0 / (5760.0 * t.powi(3));
    let (sin, cos) = theta.sin_cos();
    z.0 * cos - z.1 * sin
}

/// The curve zeta(1/2 + it) up to `CURVE_TOP`, and the height of every zero on it.
fn critical_line() -> (Vec<Vec3>, Vec<f64>) {
    let steps = (CURVE_TOP / CURVE_STEP).round() as usize;
    let values: Vec<(f64, f64)> = (0..=steps)
        .map(|i| zeta(0.5, i as f64 * CURVE_STEP))
        .collect();
    let mut zeros = Vec::new();
    // Stirling's series needs some height, and the first zero is above 14.
    for i in (5.0 / CURVE_STEP) as usize..steps {
        let (mut lo, mut hi) = (i as f64 * CURVE_STEP, (i + 1) as f64 * CURVE_STEP);
        let below = hardy(lo, values[i]);
        if below * hardy(hi, values[i + 1]) < 0.0 {
            for _ in 0..40 {
                let mid = 0.5 * (lo + hi);
                if below * hardy(mid, zeta(0.5, mid)) > 0.0 {
                    lo = mid;
                } else {
                    hi = mid;
                }
            }
            zeros.push(0.5 * (lo + hi));
        }
    }
    let curve = values
        .iter()
        .map(|z| Vec3::new(z.0 as f32, z.1 as f32, 0.0))
        .collect();
    (curve, zeros)
}

pub struct ArithmeticRotunda {
    params: Params,
    primes: Vec<bool>,
    ulam_pts: Vec<(Vec3, bool)>,
    /// Empty until the zeta view is first drawn.
    zeta_curve: Vec<Vec3>,
    zeta_zeros: Vec<f64>,
}

impl ArithmeticRotunda {
    pub fn new() -> Self {
        let mut p = Params::new();
        p.int("modn", "Circle points N", "Symbolic", 40, 400, 210);
        p.slider("mulk", "Multiplier k", "Symbolic", 2.0, 7.0, 2.0, "");
        p.toggle("sweepk", "Sweep k with time", "Observer", true);
        p.slider(
            "zeta_t",
            "Critical-line start t",
            "Symbolic",
            0.0,
            120.0,
            0.0,
            "",
        );
        Self {
            params: p,
            primes: Vec::new(),
            ulam_pts: Vec::new(),
            zeta_curve: Vec::new(),
            zeta_zeros: Vec::new(),
        }
    }

    /// Height on the critical line at time `t`.
    fn height(&self, t: f64) -> f64 {
        (self.params.f("zeta_t") + t * CLIMB).min(CURVE_TOP)
    }

    /// Where height `h` sits on the drawn piece of the critical line.
    fn on_line(&self, h: f64) -> Vec3 {
        let up = (h - self.params.f("zeta_t")) / CLIMB_SHOWN;
        Vec3::new(-2.55, (up * 5.4 - 2.7) as f32, 0.0)
    }

    fn k_now(&self, t: f64) -> f64 {
        if self.params.b("sweepk") {
            2.0 + (t / 12.0) * 3.0
        } else {
            self.params.f("mulk")
        }
    }
}

/// The zeta view: the sum behind, the curve it circles, and the line being climbed.
impl ArithmeticRotunda {
    /// The partial sums of n^-(1/2 + ih), drawn until they have circled zeta a few times.
    fn draw_sum(&self, scene: &mut Scene, h: f64) {
        let terms = 1.6 * h.powf(1.5);
        let mut from = Vec3::ZERO;
        let mut sum = (0.0f64, 0.0f64);
        for n in 1..=terms.ceil() as usize {
            let (sin, cos) = (-h * (n as f64).ln()).sin_cos();
            let size = 1.0 / (n as f64).sqrt();
            sum = (sum.0 + size * cos, sum.1 + size * sin);
            let to = Vec3::new(sum.0 as f32, sum.1 as f32, 0.0);
            let left = (1.0 - n as f64 / terms).clamp(0.0, 1.0);
            let fade = (left * 2.5).min(1.0) * (0.16 + 6.0 / (h + 12.0));
            scene.line(
                LineLayer::WorldAdd,
                from,
                to,
                1.2,
                with_alpha(WALK_BLUE, fade as f32),
            );
            from = to;
        }
    }

    /// The curve so far, brightest where it is newest, and a ring at 0 after each zero.
    fn draw_curve(&self, scene: &mut Scene, h: f64, now: Vec3) {
        for end in [Vec3::X, Vec3::Y] {
            let (a, b) = if end == Vec3::X {
                (-1.9, 4.2)
            } else {
                (-2.7, 2.7)
            };
            scene.line(
                LineLayer::World,
                end * a,
                end * b,
                1.0,
                [0.55, 0.60, 0.55, 0.22],
            );
        }
        let first = self.params.f("zeta_t");
        let (a, b) = (
            (first / CURVE_STEP).ceil() as usize,
            (h / CURVE_STEP) as usize,
        );
        let end = (b + 1).min(self.zeta_curve.len());
        let mut path = self.zeta_curve[a.min(end)..end].to_vec();
        path.push(now);
        let count = path.len();
        for (i, pair) in path.windows(2).enumerate() {
            let age = (count - i) as f64 * CURVE_STEP;
            let new = (-age / 5.0).exp() as f32;
            // Dimmer rather than see-through, so the joins don't show as beads.
            let dim = 0.30 + 0.62 * new;
            let color = [
                PRIME_GREEN[0] * dim,
                PRIME_GREEN[1] * dim,
                PRIME_GREEN[2] * dim,
                1.0,
            ];
            scene.line(LineLayer::World, pair[0], pair[1], 1.7 + 1.0 * new, color);
        }
        let mut flash = 0.0f32;
        for z in &self.zeta_zeros {
            let age = ((h - z) / 5.0) as f32;
            if *z >= first && (0.0..1.0).contains(&age) {
                let radius = 0.08 + 0.5 * age.sqrt();
                let ring: Vec<Vec3> = (0..=64)
                    .map(|i| {
                        let (sin, cos) = (i as f32 / 64.0 * std::f32::consts::TAU).sin_cos();
                        Vec3::new(cos * radius, sin * radius, 0.01)
                    })
                    .collect();
                let fade = (1.0 - age) * (1.0 - age);
                scene.polyline(
                    LineLayer::WorldAdd,
                    &ring,
                    1.8,
                    with_alpha(GOLD_N, 0.8 * fade),
                );
                flash = flash.max(fade);
            }
        }
        scene.point(
            Vec3::new(0.0, 0.0, 0.03),
            3.6 + 2.0 * flash,
            GOLD_N,
            1.6 + 2.4 * flash,
        );
        scene.point(now, 4.4, [0.95, 0.98, 1.0, 1.0], 2.2);
    }

    /// The critical line itself, with its zeros, and how far up it the picture is.
    fn draw_line(&self, scene: &mut Scene, h: f64) {
        let first = self.params.f("zeta_t");
        let top = self.on_line(first + CLIMB_SHOWN);
        scene.line(
            LineLayer::World,
            self.on_line(first),
            top,
            1.2,
            [0.55, 0.60, 0.55, 0.45],
        );
        let here = self.on_line(h.min(first + CLIMB_SHOWN));
        scene.line(
            LineLayer::World,
            self.on_line(first),
            here,
            2.2,
            with_alpha(PRIME_GREEN, 0.85),
        );
        for z in self
            .zeta_zeros
            .iter()
            .filter(|z| (first..=first + CLIMB_SHOWN).contains(z))
        {
            let lit = if *z <= h { 1.0 } else { 0.6 };
            let new = (1.0 - (h - z) / 5.0).clamp(0.0, 1.0) as f32 * f32::from(*z <= h);
            scene.point(
                self.on_line(*z),
                3.4 + 1.8 * new,
                with_alpha(GOLD_N, lit),
                0.9 + 2.4 * new,
            );
        }
        scene.point(here + Vec3::Z * 0.03, 4.0, [0.95, 0.98, 1.0, 1.0], 1.8);
    }
}

impl ConceptModule for ArithmeticRotunda {
    fn info(&self) -> ModuleInfo {
        ModuleInfo {
            id: "number.rotunda",
            name: "The Arithmetic Rotunda",
            tagline: "The integers, seen from far away",
            branch: Branch::NumberTheory,
            description: "Individually the integers are trivial; collectively they conspire. Primes fall into diagonal constellations no one predicted; multiplication tables wound on a circle draw cardioids; and the partial sums of \u{03A3} n^{\u{2212}(\u{00BD}+it)} trace a drunken spiral at each point of the critical line. That series diverges there and \u{03B6} itself comes from analytic continuation, but every nontrivial zero computed so far lies on this line.",
            epigraph: Some(Epigraph::unquoted(
"Mathematics is the queen of the sciences, and arithmetic the queen of mathematics.",
"Gauss's own words, as reported by Sartorius von Waltershausen, 1856, translated",
)),
        }
    }

    fn modes(&self) -> Vec<RenderMode> {
        vec![
            RenderMode::plane(
                "ulam",
                "Ulam Spiral",
                "40,000 integers coiled; primes glow, odd composites stay faint, even ones are left out",
                105.0,
            ),
            RenderMode::plane(
                "cardioid",
                "Modular Strings",
                "Chords n \u{2192} kn mod N; k = 2 draws the cardioid",
                1.35,
            ),
            RenderMode::plane(
                "zeta",
                "Zeta Walk",
                "\u{03B6}(\u{00BD} + it) as t climbs the critical line, through its zeros",
                3.35,
            )
            .look_at(0.55, 0.0, 0.0),
            RenderMode::plane(
                "staircase",
                "The Prime Staircase",
                "\u{03C0}(x) against x/ln x: chaos up close, law from afar",
                1.35,
            )
            .look_at(2.4, 1.1, 0.0),
            RenderMode::plane(
                "phyllo",
                "Phyllotaxis",
                "Seeds placed one golden angle apart \u{2014} the sunflower's theorem",
                2.4,
            ),
            RenderMode::plane(
                "collatz",
                "Collatz Coral",
                "Hailstone paths bending by parity; nobody knows if every path reaches 1",
                2.6,
            )
            .look_at(0.0, 1.4, 0.0),
            RenderMode::plane(
                "primepolar",
                "The Prime Galaxy",
                "Each prime p at angle p radians and radius proportional to \u{221A}p: curved arms, then patches",
                2.6,
            ),
        ]
    }

    fn default_modes(&self) -> Vec<usize> {
        vec![0, 1]
    }
    fn params(&mut self) -> &mut Params {
        &mut self.params
    }
    fn params_ref(&self) -> &Params {
        &self.params
    }

    fn init(&mut self, _gpu: &GpuContext, _rend: &mut Renderers) {
        self.primes = sieve(N_ULAM);
        self.ulam_pts = (1..=N_ULAM)
            .map(|n| {
                let (x, y) = ulam_xy(n);
                (Vec3::new(x as f32, y as f32, 0.0), self.primes[n])
            })
            .collect();
    }

    fn update(&mut self, _gpu: &GpuContext, _t: f64, _dt: f64) {}

    fn render(&mut self, _gpu: &GpuContext, mode: usize, t: f64, _cam: &Camera, scene: &mut Scene) {
        match mode {
            0 => {
                // Reveal outward with time.
                let reveal = ((t / 12.0).clamp(0.02, 1.0) * N_ULAM as f64) as usize;
                for (i, (p, is_prime)) in self.ulam_pts.iter().enumerate().take(reveal) {
                    if *is_prime {
                        scene.point(*p, 1.6, with_alpha(PRIME_GREEN, 0.85), 1.2);
                    } else if i % 2 == 0 {
                        scene.point(*p, 0.7, [0.20, 0.24, 0.20, 0.16], 0.0);
                    }
                }
                scene.point(Vec3::ZERO, 3.0, GOLD_N, 1.6);
            }
            1 => {
                let n = self.params.i("modn") as usize;
                let k = self.k_now(t);
                // The circle.
                let ring: Vec<Vec3> = (0..=180)
                    .map(|i| {
                        let a = i as f32 / 180.0 * std::f32::consts::TAU;
                        Vec3::new(a.cos(), a.sin(), 0.0)
                    })
                    .collect();
                scene.polyline(LineLayer::World, &ring, 1.3, [0.45, 0.50, 0.42, 0.5]);
                let pt = |idx: f64| -> Vec3 {
                    let a = idx / n as f64 * std::f64::consts::TAU - std::f64::consts::FRAC_PI_2;
                    Vec3::new(a.cos() as f32, -a.sin() as f32, 0.0)
                };
                for i in 0..n {
                    let from = pt(i as f64);
                    let to = pt((i as f64 * k) % n as f64);
                    let hue = phase_color(i as f32 / n as f32 * std::f32::consts::TAU);
                    scene.line(LineLayer::WorldAdd, from, to, 1.0, with_alpha(hue, 0.22));
                }
            }
            3 => {
                // pi(x) staircase, revealed with time, vs x/ln x.
                let x_max = 40.0 + (t / 12.0).clamp(0.0, 1.0) * 1960.0;
                let sc_x = 4.6 / x_max;
                let sc_y = 2.2 / (x_max / (x_max.ln().max(1.5)));
                let mut count = 0u32;
                let mut pts = vec![Vec3::new(0.0, 0.0, 0.0)];
                for n in 2..=(x_max as usize) {
                    if self.primes[n] {
                        let x = n as f64 * sc_x;
                        let y0 = count as f64 * sc_y;
                        count += 1;
                        pts.push(Vec3::new(x as f32, y0 as f32, 0.0));
                        pts.push(Vec3::new(x as f32, (count as f64 * sc_y) as f32, 0.0));
                    }
                }
                scene.polyline(
                    LineLayer::WorldAdd,
                    &pts,
                    1.5,
                    with_alpha(PRIME_GREEN, 0.85),
                );
                // The smooth law.
                let law: Vec<Vec3> = (2..=220)
                    .map(|i| {
                        let x = x_max * i as f64 / 220.0;
                        Vec3::new((x * sc_x) as f32, (x / x.ln().max(1.2) * sc_y) as f32, 0.0)
                    })
                    .collect();
                scene.polyline(LineLayer::World, &law, 1.3, with_alpha(GOLD_N, 0.75));
                scene.line(
                    LineLayer::World,
                    Vec3::ZERO,
                    Vec3::new(4.8, 0.0, 0.0),
                    1.0,
                    [0.4, 0.45, 0.4, 0.5],
                );
            }
            4 => {
                // Golden-angle placement; deviation animates around 137.508.
                let dev = ((t / 12.0) * std::f64::consts::TAU).sin() * 0.25;
                let alpha = (137.50776 + dev).to_radians();
                let n_seeds = 1100;
                for n_i in 1..=n_seeds {
                    let r = 0.055 * (n_i as f64).sqrt();
                    let th = n_i as f64 * alpha;
                    let hue = phase_color((n_i % 34) as f32 / 34.0 * std::f32::consts::TAU);
                    scene.point(
                        Vec3::new((r * th.cos()) as f32, (r * th.sin()) as f32, 0.0),
                        1.4 + 0.9 * (n_i as f32 / n_seeds as f32),
                        with_alpha(hue, 0.75),
                        0.8,
                    );
                }
            }
            5 => {
                // Hailstone paths as turtle walks: odd turns left, even right.
                let reveal = (t / 12.0).clamp(0.05, 1.0);
                for s in 0..46 {
                    let mut n: u64 = 27 + s * 173;
                    let mut pos = glam::Vec2::new(0.0, -1.2);
                    let mut ang = std::f32::consts::FRAC_PI_2;
                    let mut pts = vec![Vec3::new(pos.x, pos.y, 0.0)];
                    for _ in 0..(220.0 * reveal) as usize {
                        if n <= 1 {
                            break;
                        }
                        if n.is_multiple_of(2) {
                            n /= 2;
                            ang -= 0.16;
                        } else {
                            n = 3 * n + 1;
                            ang += 0.27;
                        }
                        pos += glam::Vec2::new(ang.cos(), ang.sin()) * 0.035;
                        pts.push(Vec3::new(pos.x, pos.y, 0.0));
                    }
                    let hue = phase_color(s as f32 * 0.4);
                    scene.polyline(LineLayer::WorldAdd, &pts, 1.1, with_alpha(hue, 0.22));
                }
            }
            6 => {
                let reveal = ((t / 12.0).clamp(0.02, 1.0) * N_ULAM as f64) as usize;
                for n in 2..reveal.min(N_ULAM) {
                    if !self.primes[n] {
                        continue;
                    }
                    let r = (n as f64).sqrt() * 0.0122;
                    let th = n as f64;
                    scene.point(
                        Vec3::new((r * th.cos()) as f32, (r * th.sin()) as f32, 0.0),
                        1.1,
                        with_alpha(PRIME_GREEN, 0.6),
                        0.6,
                    );
                }
                scene.point(Vec3::ZERO, 2.6, GOLD_N, 1.4);
            }
            _ => {
                if self.zeta_curve.is_empty() {
                    (self.zeta_curve, self.zeta_zeros) = critical_line();
                }
                let h = self.height(t);
                let (re, im) = zeta(0.5, h);
                let now = Vec3::new(re as f32, im as f32, 0.02);
                self.draw_sum(scene, h);
                self.draw_curve(scene, h, now);
                self.draw_line(scene, h);
            }
        }
    }

    fn inspector(&self, t: f64) -> Vec<InsLine> {
        let n_primes = self.primes.iter().filter(|&&p| p).count();
        let k = self.k_now(t);
        let h = self.height(t);
        let (re, im) = zeta(0.5, h);
        let passed = self.zeta_zeros.iter().filter(|&&z| z <= h).count();
        let latest = match passed {
            0 => "none passed yet".to_owned(),
            n => format!("zero no. {n} at t = {:.6}", self.zeta_zeros[n - 1]),
        };
        vec![
            title("Structures in \u{2115}"),
            ftex("number.zeta", "S(t) = \u{03A3} n^{\u{2212}s} for n \u{2264} N,  s = \u{00BD} + it"),
            ftex("number.cardioid", "n \u{21A6} kn mod N"),
            value(format!("primes below {N_ULAM}: {n_primes}  (density ~ 1/ln n)")),
            value(format!("k = {k:.2}")),
            value(format!("\u{03B6}(\u{00BD} + {h:.2}i) = {re:.3} {} {:.3}i   \u{00B7}   {latest}", if im < 0.0 { '\u{2212}' } else { '+' }, im.abs())),
            note("k = 2 draws the cardioid, k = 3 the nephroid: the same envelopes as light caustics in a teacup \u{2014} multiplication is a folding map."),
            note("The sum itself never settles on the critical line: S(t) circles \u{03B6}(\u{00BD} + it) in ever wider turns. The Riemann hypothesis, that all nontrivial zeros lie on this line, is unproved; no exception has been found."),
        ]
    }

    fn approx(&self, mode: usize) -> Option<&'static str> {
        match mode {
            0 => Some("Sieve of Eratosthenes to 40,000; every dot is a genuine integer."),
            2 => Some("\u{03B6} by Euler\u{2013}Maclaurin summation; each zero by bisection where Hardy's Z changes sign."),
            _ => None,
        }
    }
    fn overlay(&self, labels: &mut Labels, rect: egui::Rect, cam: &Camera, mode: usize, t: f64) {
        if mode != 2 {
            return;
        }
        let font = || crate::theme::math_font(14.0);
        let mut write = |at: Vec3, align: egui::Align2, text: String, color: egui::Color32| {
            if let Some(p) = to_screen(cam, rect, at) {
                labels.text(p, align, text, font(), color);
            }
        };
        let dim = crate::theme::OVERLAY_DIM;
        let h = self.height(t);
        let first = self.params.f("zeta_t");
        write(
            self.on_line(first) + Vec3::new(0.0, -0.10, 0.0),
            egui::Align2::CENTER_TOP,
            format!("\u{00BD} + {first:.0}i"),
            dim,
        );
        write(
            Vec3::new(4.15, -0.08, 0.0),
            egui::Align2::RIGHT_TOP,
            "Re \u{03B6}".into(),
            dim,
        );
        write(
            Vec3::new(0.08, 2.68, 0.0),
            egui::Align2::LEFT_TOP,
            "Im \u{03B6}".into(),
            dim,
        );
        if h <= first + CLIMB_SHOWN {
            write(
                self.on_line(h) + Vec3::new(-0.14, 0.0, 0.0),
                egui::Align2::RIGHT_CENTER,
                format!("{h:.1}"),
                egui::Color32::WHITE,
            );
        }
        let gold = egui::Color32::from_rgb(230, 194, 107);
        // The heights fit beside their dots only when the picture is large enough.
        if rect.height() > 420.0 {
            for z in self.zeta_zeros.iter().filter(|z| (first..=h).contains(z)) {
                write(
                    self.on_line(*z) + Vec3::new(0.12, 0.0, 0.0),
                    egui::Align2::LEFT_CENTER,
                    format!("{z:.3}"),
                    gold,
                );
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Heights from A. M. Odlyzko's table of the first 100,000 zeros, accurate to 3e-9.
    const PUBLISHED: [f64; 30] = [
        14.134725142,
        21.022039639,
        25.010857580,
        30.424876126,
        32.935061588,
        37.586178159,
        40.918719012,
        43.327073281,
        48.005150881,
        49.773832478,
        52.970321478,
        56.446247697,
        59.347044003,
        60.831778525,
        65.112544048,
        67.079810529,
        69.546401711,
        72.067157674,
        75.704690699,
        77.144840069,
        79.337375020,
        82.910380854,
        84.735492981,
        87.425274613,
        88.809111208,
        92.491899271,
        94.651344041,
        95.870634228,
        98.831194218,
        101.317851006,
    ];

    #[test]
    fn zeta_has_its_known_values() {
        let close = |a: (f64, f64), b: f64| (a.0 - b).abs() < 1e-12 && a.1.abs() < 1e-12;
        assert!(close(zeta(2.0, 0.0), PI * PI / 6.0));
        assert!(close(zeta(4.0, 0.0), PI.powi(4) / 90.0));
        assert!(close(zeta(0.5, 0.0), -1.460_354_508_809_586_8));
    }

    #[test]
    fn the_zeros_are_the_published_ones() {
        let (curve, zeros) = critical_line();
        assert_eq!(curve.len(), 9001);
        for (ours, published) in zeros.iter().zip(PUBLISHED) {
            assert!(
                (ours - published).abs() < 1e-8,
                "{ours} against {published}"
            );
        }
        // The table has 69 zeros below 180, so none is missing and none is extra.
        assert_eq!(zeros.len(), 69);
    }

    #[test]
    fn the_sum_circles_zeta() {
        let (h, n) = (30.0f64, 4000usize);
        let mut sum = (0.0, 0.0);
        for k in 1..=n {
            let (sin, cos) = (-h * (k as f64).ln()).sin_cos();
            sum = (
                sum.0 + cos / (k as f64).sqrt(),
                sum.1 + sin / (k as f64).sqrt(),
            );
        }
        let z = zeta(0.5, h);
        let radius = (n as f64).sqrt() / (0.25 + h * h).sqrt();
        let distance = (sum.0 - z.0).hypot(sum.1 - z.1);
        assert!(
            (distance - radius).abs() < 0.01,
            "{distance} against {radius}"
        );
    }
}
