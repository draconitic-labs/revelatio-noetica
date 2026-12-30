# Revelatio Noetica

*A Living Atlas of Mathematics and Natural Philosophy*

Drag a charge and watch the field lines move. Strike a membrane, then compare its displacement and energy on the same clock. Revelatio Noetica is a desktop atlas of mathematics and theoretical physics with [114 interactive views in 23 chambers](#the-23-chambers-and-114-views).

Each view shows how it computes the picture, which approximations it makes and which parameters you can change.

![The Field Forge at 1600×900, running at 238 fps on an RTX 4060](docs/screenshot.png)

## In the browser

Every view runs live at its own address: **[draconitic.com/revelatio](https://draconitic.com/revelatio)**. You can also [walk through all of them](https://draconitic.com/revelatio/walk), [run them on a wall](https://draconitic.com/revelatio/screen) or [print a poster](https://draconitic.com/revelatio/posters).
To put one in a page of yours:

```html
<iframe src="https://draconitic.com/revelatio/embed/lorenz-attractor" title="Lorenz attractor"
        width="100%" height="440" frameborder="0" loading="lazy" allow="fullscreen"></iframe>
```

Settings go in the address, as in `embed/lorenz-attractor?rho=20`. Each view's page writes the line for you with the settings you have now.

## Download

**Any computer:** [`revelatio-noetica.html`](https://draconitic.com/revelatio/revelatio-noetica.html) holds the whole atlas in one 2 MB file. Open it in a browser. It works without the internet.

Choose a 64-bit archive from [GitHub Releases](https://github.com/draconitic-labs/revelatio-noetica/releases). The binary includes the atlas content and fonts.

**Linux** needs a Vulkan driver and glibc 2.35 or newer (Ubuntu 22.04, Fedora 36, Debian 12 or later). Extract `revelatio-noetica-<version>-x86_64-linux.tar.gz` and run `./revelatio` in the extracted folder. For a menu entry, run `./install-desktop.sh` there. It copies the binary, icon and entry under `~/.local`. Use `./install-desktop.sh --uninstall` to remove them.

**Windows** users can extract `revelatio-noetica-<version>-x86_64-windows.zip` and run `revelatio.exe`.

## Finding your way around

Press `Ctrl K` and search for `hands-on`. Choose a view with a hand icon. The instructions beneath the canvas describe the gesture. The right panel explains what to look for and lets you change the parameters. Drag its edge to resize it.

The filmstrip below the timeline previews the other views in the chamber. The left rail shows a point for each chamber. A ring marks one you haven't visited yet.

![The map of the atlas](docs/map.png)

## Ways to explore

| Key | What to try |
| --- | --- |
| `Ctrl K` | Search names, explanations, controls, presets, paths, saved views or actions. Accents are optional. Try `schrodinger` or `rossler`. |
| `M` | Open the map. Solid lines show prerequisites, dashed lines show parallels. The panel explains each link. Points around a star light up as you visit its views. |
| `N` / `P` | Step through one of six guided paths. Start from the map, the panel or search. |
| `C` | Compare views on a shared clock. Use `+` on a thumbnail or `Ctrl`-click to add one. Two views split the canvas evenly. With three or four, one stays larger. |
| `R` | Randomise the current controls. Use Reset to return to the defaults. |
| `B` | Save the current view or remove its bookmark. |
| `Alt+Left` / `Alt+Right` | Go back or forward. |
| `F` | Keep only the visual and its calculation label on screen. |
| `?` | See all shortcuts. |

Presets include Lorenz's 1963 parameters and the critical Ising temperature. The wave button beside a slider sweeps that parameter back and forth through its range.

### Save or share a scene

Choose **Export → Copy link**. Paste with `Ctrl V` in an atlas window or pass the link on the command line. It preserves the views, cameras, time, parameters and positions of dragged charges and events. Running simulation state stays behind, including painted spins, struck waves and curves traced through a slope field.

The app saves your place, bookmarks and visit history in `$XDG_CONFIG_HOME/revelatio-noetica/session.json` (normally under `~/.config`). Window exports go to `~/Pictures/Revelatio Noetica` unless you set `$REVELATIO_EXPORT_DIR`.

## Command line

Run `revelatio --list` to find chamber IDs and numbered views. For example, export the first view of the Fluxion Chamber from the extracted Linux directory.

```sh
./revelatio --export newton.fluxions --mode 0 --size 320x180 --out ci-export
```

Open `ci-export/newton_fluxions_fluent.png`. To export a sequence, use `--frames`. Only the first two commands in this reference open a window.

```
revelatio                                               # open the atlas
revelatio <file.scene.json | revelatio:scene?...>       # open at a scene
revelatio --list                                        # chambers and views
revelatio --export <id|all> [--mode N] [--size WxH] [--t sec] [--out dir]
revelatio --frames <id> [--mode N] [--n 150] [--fps 30] [--out dir]
revelatio --scene <file.scene.json> [--size WxH] [--out png]
revelatio --film <file.scene.json> [--size WxH] [--n 240] [--dt 0.0333]   # raw RGBA frames on standard output
revelatio --catalog                                     # the atlas as JSON
```

Headless rendering still needs a graphics driver. On a machine without a GPU, Mesa's lavapipe can render in software. On Fedora x86_64, set the following environment variables.

```sh
export VK_ICD_FILENAMES=/usr/share/vulkan/icd.d/lvp_icd.x86_64.json
export WGPU_BACKEND=vulkan
```

## How to read the calculations

- **Closed forms** include eigenstates, Kepler solutions, hydrogen wavefunctions, 2×2 SVD, Fourier coefficients, Lorentz geometry and field-line angles for a boosted charge.
- **Numerical views** identify the method under the canvas. Examples include an FDTD lattice, RK4 with energy drift, quadrature step counts and the known error of the lensing integrator.
- **Quantum views** show amplitudes, density, phase, nodes and measurement statistics.

## The 23 chambers and 114 views

<details>
<summary>Browse all views by shelf and chamber</summary>

| Shelf | Chamber | Views |
|---|---|---|
| Calculus and analysis | **The Fluxion Chamber** | Fluent Generation, Fluxion Vectors, Moment Pulse, Inverse Fluxion, Newton · Leibniz, Principia Motion, Generation of Solids, Fluxion Cathedral, Brachistochrone Race, Tautochrone Chorus |
| Calculus and analysis | **The Approximation Atelier** | Taylor Stage, Newton Fractal, The Microscope, The Euler Spiral, The Chaos Game, The Hilbert Curve |
| Calculus and analysis | **The Harmonic Loom** | Epicycle Loom, Harmonic Stack, Amplitude Spectrum, Gibbs Lens, Lissajous Chamber, The Drawing Machine |
| Calculus and analysis | **Chromatic Plane** | Domain Coloring, Analytic Landscape, Conformal Grid Flow, Riemann Sphere, Julia Frontier, Mandelbrot Atlas, Möbius Ballet |
| Fields and forms | **The Field Chamber** | Field & Flow, Divergence · Curl Heat, Flux & Circulation Probe, Streamline Weave |
| Fields and forms | **The Boundary Oratory** | Surface & Boundary, Telescoping Cells, 1-Form as Level Stack |
| Space and shape | **The Shear Atelier** | Grid Deformation, Eigen-directions, SVD Stage |
| Space and shape | **The Atlas Room** | Tangent Space, Parallel Transport, Gaussian Curvature, The Poincaré Disk, Voronoi Bloom |
| Space and shape | **The Knot Reliquary** | Tube Gallery, Crossing Diagram, The Winding Loom |
| Equations of change | **The Integrator's Workshop** | Slope Field, Euler vs Runge–Kutta, Van der Pol Cycle, Predator & Prey, Resonance, The SIR Epidemic |
| Equations of change | **The Field Equations Hall** | The Cooling Rod, Laplace Equilibrium, Burgers Shock, String Eigenmodes, Gray–Scott Garden, Spiral Hearts |
| Equations of change | **The Phase Portrait Hall** | Phase Portrait, The Swing, Energy Landscape, Double-Pendulum Fan, The Infinite Pendulum Wave |
| Equations of change | **The Strange Attractor Observatory** | Particle Swarm, Twin Trajectories, Logistic Bifurcation, The Figure-Eight Waltz |
| Waves and light | **The Singing Membrane** | Amplitude Field, Standing Relief, Energy Density, Wavefronts, Chladni Figure, Doppler Wake |
| Waves and light | **The Spherical Choir** | Breathing Mode, Nodal Atlas |
| Waves and light | **The Field Forge** | Charges & Field Lines, Hertzian Dipole, The Plane Wave, Cyclotron Dance, The Teacup Caustic |
| Quantum | **The Amplitude Hall** | Wavefunction, Probability River, Phase Clocks, Measurement Rain |
| Quantum | **The Hydrogen Sanctum** | Amplitude Cloud, Electron Cloud (Trembling), Nodal Chambers, Radial Distribution, Born Accumulation |
| Spacetime | **The Simultaneity Theatre** | Minkowski Diagram, Light Clock & Rod, Boosted Coulomb Field, The Twin Wager |
| Spacetime | **The Schwarzschild Court** | Gravitational Lensing, Precessing Geodesic, Effective Potential, Flamm's Paraboloid |
| Chance and number | **The Monte Carlo Casino** | Dartboard π, Buffon's Needle, Integration by Rain, The Galton Board |
| Chance and number | **The Ensemble Gallery** | Ising Lattice, Gas in a Box, The Drunkard's Cloud, Percolation Threshold, Conway's Colony |
| Chance and number | **The Arithmetic Rotunda** | Ulam Spiral, Modular Strings, Zeta Walk, The Prime Staircase, Phyllotaxis, Collatz Coral, The Prime Galaxy |

</details>

## Build and run on Linux

Install [Rust](https://rustup.rs), a Vulkan driver and the windowing headers for your distribution. Run only the package command for your system, then build from the repository root.

```sh
# Fedora
sudo dnf install vulkan-loader-devel libxkbcommon-devel wayland-devel \
    libX11-devel libXcursor-devel libXi-devel libXrandr-devel

# Debian, Ubuntu
sudo apt install libvulkan-dev libxkbcommon-dev libwayland-dev \
    libx11-dev libxcursor-dev libxi-dev libxrandr-dev

cargo build --release
./target/release/revelatio
```

For a per-user install from source, run [`scripts/install-desktop.sh`](scripts/install-desktop.sh). It builds the release, registers `revelatio:` links and installs under `~/.local`. It refuses to overwrite an unrelated `~/.local/bin/revelatio`.

`scripts/install-desktop.sh --uninstall` removes recorded files only if unchanged. It refreshes shared desktop caches, keeps entries for other apps and leaves sessions and exports alone.

The Windows release workflow also uses `cargo build --release`. Tests run on Linux.

## Build the pages

You need the `wasm32-unknown-unknown` target, wasm-bindgen
0.2.130, Node and, for a smaller file, `wasm-opt`:

```sh
scripts/build-web.sh                 # the engine, into web/engine
npm install --no-save katex esbuild
node web/build.mjs                   # a page for every view, into web/dist
ESBUILD=node_modules/.bin/esbuild node web/one.mjs atlas.html   # all of them in one file, for use offline
```

`web/names.tsv` holds the names and `web/formulas.tsv` the formulas. `web/catalog.json` is
what `revelatio --catalog` prints.

## Architecture

Each chamber implements `ConceptModule`. It defines its controls, camera, solver, inspector, approximation labels and optional annotations. On each frame, `update` advances the solver and `render` describes the scene. The engine draws it with shared Rust and wgpu pipelines for both the canvas and exports.

```
src/
  main.rs        CLI and GUI dispatch
  app/           the shell: panes, navigator, side panel, dock, palette, map
  atlas/         the atlas as data: shelves, links, guided paths, guides, presets, search
  session.rs     what persists between runs, and scene links
  theme.rs       true black, three text brightnesses, one light per branch
  widgets.rs     quiet buttons, chips, sliders, vector icons
  engine/
    gpu.rs       GpuContext and offscreen ViewTargets (MSAA 4x, readback)
    draw.rs      shared luminous renderers: lines, points, meshes, field shaders
    mesh.rs      parametric surfaces, parallel-transport tubes
    camera.rs    plane and orbit observer frames
    module.rs    the ConceptModule plugin trait and the Engine host
    params.rs    typed, serializable parameter sets
    timeline.rs  the generating time
    export.rs    PNG stills, frame sequences, scene files
  modules/       one file per concept family (the plugins)
  web.rs         the same engine as a browser module
web/             the pages: generator, player, walk
shaders/         shared WGSL: complex arithmetic, OKLab phase wheel,
                 viridis/inferno/aurum, camera rays, grid engraving
```

### Typeset mathematics

Edit [the LaTeX manifest](assets/math/manifest.txt), then run [`tools/render_math.sh`](tools/render_math.sh). Its header lists the required packages. The script uses `pdflatex` and `pdftocairo` to generate transparent PNGs and rebuilds `src/mathimg_gen.rs`. The app tints each image using its alpha channel. Live values remain text.

[The MiKTeX script for Windows](tools/render_math.ps1) has not been run since the Linux script was added.

### Verification

`cargo test` checks guides, links, paths, prerequisite order and preset ranges against the modules. With a Vulkan driver, including lavapipe, it renders all 114 views. Each must contain a `#000000` pixel except the three whose data fills the canvas. Physics checks include mean radii of hydrogen states and field lines of a Hertzian dipole.

## Fonts and licence

The code uses the [MIT licence](LICENSE). The app embeds Cormorant Garamond, Inter and Noto Sans Math under the [SIL Open Font License 1.1](assets/fonts/OFL.txt). See [NOTICE](NOTICE) for credits. Release archives include `THIRD-PARTY-LICENSES.html` for the compiled Rust crates.
