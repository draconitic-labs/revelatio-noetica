//! Everything written about the atlas, as one JSON document: `revelatio --catalog`.
//! The browser pages are made from it, so they say what the program says.

use serde_json::{json, Value};

use super::links::LinkKind;
use super::presets::V;
use super::{guides, links, presets, trails, DOMAINS};
use crate::engine::camera::CamKind;
use crate::engine::module::{ConceptModule, InsRole};
use crate::engine::params::{PValue, Param, ParamKind};

fn pvalue(v: PValue) -> Value {
    match v {
        PValue::F(v) => json!(v),
        PValue::I(v) => json!(v),
        PValue::B(v) => json!(v),
        PValue::C(v) => json!(v),
    }
}

/// One control: what it is called, what it can be, and what it is now.
pub fn param(p: &Param) -> Value {
    let mut out = json!({
        "key": p.key, "label": p.label, "group": p.group, "value": pvalue(p.value),
    });
    let kind = match &p.kind {
        ParamKind::Slider { min, max, unit } => {
            json!({ "kind": "slider", "min": min, "max": max, "unit": unit })
        }
        ParamKind::IntSlider { min, max } => json!({ "kind": "int", "min": min, "max": max }),
        ParamKind::Toggle => json!({ "kind": "toggle" }),
        ParamKind::Choice(options) => json!({ "kind": "choice", "options": options }),
    };
    if let (Some(out), Some(kind)) = (out.as_object_mut(), kind.as_object()) {
        out.extend(kind.clone());
    }
    out
}

pub fn catalog(modules: &[Box<dyn ConceptModule>]) -> Value {
    let hex = |c: egui::Color32| format!("#{:02x}{:02x}{:02x}", c.r(), c.g(), c.b());
    let chambers: Vec<Value> = modules
        .iter()
        .map(|m| {
            let info = m.info();
            let style = info.branch.style();
            let views: Vec<Value> = m
                .modes()
                .iter()
                .enumerate()
                .map(|(i, v)| {
                    let g = guides::guide(info.id, v.id);
                    json!({
                        "id": v.id,
                        "name": v.name,
                        "desc": v.desc,
                        "flat": matches!(v.cam, CamKind::Plane { .. }),
                        "method": m.approx(i),
                        "hint": m.pointer_hint(i),
                        "read": g.map(|g| g.read),
                        "try": g.map(|g| g.try_this),
                        "params": g.map(|g| g.params).unwrap_or_default(),
                    })
                })
                .collect();
            let formulas: Vec<Value> = m
                .inspector(0.0)
                .iter()
                .filter(|l| l.role == InsRole::Formula)
                .map(|l| json!({ "text": l.text, "tex": l.tex }))
                .collect();
            let presets: Vec<Value> = presets::for_chamber(info.id)
                .map(|(_, p)| {
                    let values: serde_json::Map<String, Value> = p
                        .values
                        .iter()
                        .map(|&(k, v): &(&str, V)| (k.to_string(), pvalue(v.value())))
                        .collect();
                    json!({ "name": p.name, "view": p.view, "note": p.note, "values": values })
                })
                .collect();
            json!({
                "id": info.id,
                "name": info.name,
                "tagline": info.tagline,
                "description": info.description,
                "epigraph": info.epigraph.map(|e| json!({
                    "text": e.text, "source": e.source, "verbatim": e.verbatim,
                })),
                "branch": style.name,
                "accent": hex(style.accent),
                "accent2": hex(style.accent2),
                "views": views,
                "params": m.params_ref().items.iter().map(param).collect::<Vec<_>>(),
                "formulas": formulas,
                "presets": presets,
            })
        })
        .collect();
    json!({
        "shelves": DOMAINS.iter().map(|d| json!({
            "name": d.name, "chambers": d.chambers,
        })).collect::<Vec<_>>(),
        "chambers": chambers,
        "links": links::LINKS.iter().map(|l| json!({
            "from": l.from, "from_view": l.from_view, "to": l.to, "to_view": l.to_view,
            "kind": if l.kind == LinkKind::BuildsOn { "builds" } else { "related" },
            "why": l.why,
        })).collect::<Vec<_>>(),
        "trails": trails::TRAILS.iter().map(|t| json!({
            "name": t.name, "summary": t.summary,
            "steps": t.steps.iter().map(|s| json!({
                "chamber": s.module, "view": s.view, "say": s.say,
            })).collect::<Vec<_>>(),
        })).collect::<Vec<_>>(),
    })
}
