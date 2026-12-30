#!/usr/bin/env bash
# Build the engine for the browser into web/engine/. Needs the wasm32-unknown-unknown
# target and wasm-bindgen 0.2.130; uses wasm-opt when there is one (or WASM_OPT=path).
set -euo pipefail
cd "$(dirname "$0")/.."
# Panic messages name source files; leave this machine's folders out of them.
export CARGO_TARGET_WASM32_UNKNOWN_UNKNOWN_RUSTFLAGS="--remap-path-prefix=$PWD=. --remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}=cargo --remap-path-prefix=$HOME=home"
cargo rustc --lib --crate-type cdylib --target wasm32-unknown-unknown --profile web
target=${CARGO_TARGET_DIR:-target}
wasm-bindgen --target web --no-typescript --out-name revelatio --out-dir web/engine \
    "$target/wasm32-unknown-unknown/web/revelatio_noetica.wasm"
opt=${WASM_OPT:-$(command -v wasm-opt || true)}
if [ -n "$opt" ]; then
    "$opt" -O3 --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext \
        --enable-mutable-globals --enable-reference-types --enable-multivalue web/engine/revelatio_bg.wasm -o web/engine/revelatio_bg.wasm
fi
ls -l web/engine
