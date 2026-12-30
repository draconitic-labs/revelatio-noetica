//! The atlas without its window: the engine, the chambers, and what is written about
//! them. The desktop program and the browser build both stand on this.

// A crate for those two only, so `new()` needs no `Default` beside it.
#![allow(clippy::new_without_default)]

pub mod atlas;
pub mod engine;
pub mod modules;
pub mod theme;
#[cfg(target_arch = "wasm32")]
pub mod web;
