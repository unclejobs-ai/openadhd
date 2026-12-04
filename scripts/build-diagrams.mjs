#!/usr/bin/env node
// Builds the README diagrams (dark + light) into assets/. Monochrome, transparent background, no dependencies.
// Usage: node scripts/build-diagrams.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "assets");
const THEMES = { dark: { fg: "#fbfbfb", muted: "#b8b8b8", inv: "#252525" }, light: { fg: "#252525", muted: "#737373", inv: "#ffffff" } };
const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
const MONO = "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace";
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function kit(t) {
  const a = (o) => 'stroke="' + t.fg + '" stroke-opacity="' + o + '"';
  return {
    head: (x, y, s) => '<text x="' + x + '" y="' + y + '" font-family="' + MONO + '" font-size="11" letter-spacing="0.06em" fill="' + t.muted + '">' + esc(s) + "</text>",
    note: (x, y, s, anchor = "middle", mono = false) => '<text x="' + x + '" y="' + y + '" text-anchor="' + anchor + '" font-family="' + (mono ? MONO : SANS) + '" font-size="' + (mono ? 10.5 : 11.5) + '" fill="' + t.muted + '">' + esc(s) + "</text>",
    pill: (x, y, w, s, kind = "") => {
      const box = kind === "focal"
        ? '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="28" rx="14" fill="' + t.fg + '"/>'
        : '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="28" rx="14" fill="' + (kind === "hatch" ? "url(#hatch)" : t.fg) + '" fill-opacity="' + (kind === "hatch" ? 1 : 0.06) + '" ' + a(0.28) + ' stroke-width="1"/>';
      return box + '<text x="' + (x + w / 2) + '" y="' + (y + 18.5) + '" text-anchor="middle" font-family="' + SANS + '" font-size="12.5" font-weight="' + (kind === "focal" ? 600 : 500) + '" fill="' + (kind === "focal" ? t.inv : t.fg) + '">' + esc(s) + "</text>";
    },
    // straight arrow ending in an open chevron at (x2, y)
    arrow: (x1, y, x2) => '<path d="M' + x1 + " " + y + "H" + (x2 - 1) + '" fill="none" ' + a(0.5) + ' stroke-width="1.2"/>' + chev(x2, y, 0, a),
    curve: (x1, y1, x2, y2) => { const m = (x1 + x2) / 2; return '<path d="M' + x1 + " " + y1 + "C" + m + " " + y1 + " " + m + " " + y2 + " " + (x2 - 1) + " " + y2 + '" fill="none" ' + a(0.5) + ' stroke-width="1.2"/>' + chev(x2, y2, 0, a); },
    // right, then up into the bottom of a node at (x2, y2)
    elbowUp: (x1, y1, x2, y2) => '<path d="M' + x1 + " " + y1 + "H" + (x2 - 12) + "Q" + x2 + " " + y1 + " " + x2 + " " + (y1 - 12) + "V" + (y2 + 1) + '" fill="none" ' + a(0.5) + ' stroke-width="1.2"/>' + chev(x2, y2, -90, a),
    dash: (x1, y, x2) => '<path d="M' + x1 + " " + y + "H" + x2 + '" fill="none" ' + a(0.28) + ' stroke-width="1" stroke-dasharray="4 4"/>',
    rule: (x1, y, x2) => '<path d="M' + x1 + " " + y + "H" + x2 + '" fill="none" ' + a(0.28) + ' stroke-width="1"/>',
    defs: '<defs><pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V7" stroke="' + t.fg + '" stroke-opacity="0.13" stroke-width="2.5"/></pattern></defs>',
  };
}
function chev(x, y, rot, a) {
  return '<path d="M-8 -4L0 0L-8 4" transform="translate(' + x + " " + y + ") rotate(" + rot + ')" fill="none" ' + a(0.5) + ' stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>';
}
const svg = (h, label, k, body) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 ' + h + '" width="720" height="' + h + '" role="img" aria-label="' + esc(label) + '">\n' + k.defs + "\n" + body.join("\n") + "\n</svg>\n";

const DIAGRAMS = {
  "flow-loop": (k) => {
    const xs = [48, 180, 312, 444, 576], y = 80, names = ["aim", "probe", "stack", "trace", "deliver"];
    const notes = ["who · pain · promise", "test demand", "borrowed stack", "one thin slice", "last mile"];
    const b = [k.head(24, 28, "FIVE STEPS, IN ORDER")];
    [["frame", 48, 276], ["prove", 312, 540], ["ship", 576, 672]].forEach(([s, x1, x2]) => { b.push(k.rule(x1, 66, x2), k.note((x1 + x2) / 2, 56, s, "middle", true)); });
    xs.forEach((x, i) => { b.push(k.pill(x, y, 96, names[i]), k.note(x + 48, y + 50, notes[i])); if (i < 4) b.push(k.arrow(x + 102, y + 14, xs[i + 1] - 6)); });
    b.push(k.dash(24, 164, 696), k.head(24, 190, "ANY TIME"));
    b.push(k.pill(180, 180, 96, "triage"), k.note(228, 228, "NOW / NOT NOW / NEVER", "middle", true), k.pill(444, 180, 96, "learn"), k.note(492, 228, "predict first, then try"));
    return svg(250, "OpenAdhd workflow: aim, probe, stack, trace, deliver in order; triage and learn at any time", k, b);
  },
  "flow-triage": (k) => {
    const b = [k.head(24, 28, "WHEN SOMETHING NEW PULLS YOU")];
    b.push(k.pill(24, 116, 150, "new tool · idea · link"), k.arrow(180, 130, 208), k.pill(214, 116, 140, "30-second triage", "focal"));
    b.push(k.note(284, 166, "doubt · delete · simplify"), k.note(284, 182, "speed · automate"));
    [[56, "NOW", "replaces the current NOW", ""], [116, "NOT NOW", "parked in notnow.md", ""], [176, "NEVER", "dropped, reason recorded", "hatch"]].forEach(([y, s, n, kind]) => {
      b.push(k.curve(360, 130, 434, y + 14), k.pill(440, y, 92, s, kind), k.note(546, y + 18, n, "start"));
    });
    return svg(232, "A new pull goes through a 30-second triage and becomes NOW, NOT NOW, or NEVER", k, b);
  },
  "flow-guard": (k) => {
    const b = [k.head(24, 28, "BEFORE A COMMAND RUNS")];
    b.push(k.pill(24, 126, 88, "tool call"), k.arrow(118, 140, 142), k.pill(148, 126, 80, "guard", "focal"));
    b.push(k.curve(234, 140, 284, 70), k.pill(290, 56, 72, "safe"), k.arrow(368, 70, 594), k.pill(600, 56, 72, "runs"));
    b.push(k.arrow(234, 140, 284), k.pill(290, 126, 104, "irreversible"), k.arrow(400, 140, 420), k.pill(426, 126, 124, "show the target"), k.elbowUp(556, 140, 636, 84));
    b.push(k.note(290, 176, "then re-run ending with  # open-adhd:confirmed <target>", "start", true));
    b.push(k.curve(234, 140, 284, 224), k.pill(290, 210, 196, "root · home · outside project"), k.arrow(492, 224, 566), k.pill(572, 210, 100, "human only", "hatch"));
    b.push(k.note(290, 256, "an agent cannot confirm these", "start"));
    return svg(276, "Guard flow: safe commands run; irreversible ones need the target shown and confirmed; root, home, and outside paths are human only", k, b);
  },
};

for (const [name, build] of Object.entries(DIAGRAMS)) {
  for (const [theme, t] of Object.entries(THEMES)) fs.writeFileSync(path.join(OUT, name + "-" + theme + ".svg"), build(kit(t)));
}
console.log("built " + Object.keys(DIAGRAMS).length * 2 + " diagrams in assets/");
