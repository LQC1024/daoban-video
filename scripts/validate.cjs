#!/usr/bin/env node
const fs = require("fs"),
  p = require("path"),
  c = require("crypto");
const root = p.resolve(__dirname, ".."),
  s = fs.readFileSync(p.join(root, "SKILL.md"), "utf8");
if (!s.startsWith("---\n")) throw Error("frontmatter missing");
const match = s.match(/^---\n([\s\S]*?)\n---/);
if (!match) throw Error("frontmatter invalid");
const f = Object.fromEntries(
  match[1].split("\n").map((x) => {
    const n = x.indexOf(":");
    return [
      x.slice(0, n),
      x
        .slice(n + 1)
        .trim()
        .replace(/^"|"$/g, ""),
    ];
  }),
);
if (
  !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(f.name) ||
  f.name.length > 64 ||
  !f.description ||
  f.description.length > 1024 ||
  /[<>]/.test(f.description)
)
  throw Error("name/description invalid");
if (/^\s*\[TODO:.*\]\s*$/m.test(s)) throw Error("unfinished scaffold");
for (const a of JSON.parse(
  fs.readFileSync(p.join(root, "assets/manifest.json")),
).assets) {
  const b = fs.readFileSync(p.join(root, a.path));
  if (c.createHash("sha256").update(b).digest("hex") !== a.sha256)
    throw Error("asset mismatch " + a.id);
  if (
    a.format === "PNG" &&
    b.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a"
  )
    throw Error("not png");
  if (a.format === "JPEG" && b.subarray(0, 3).toString("hex") !== "ffd8ff") throw Error("not jpeg");
}
let count = 0;
for (const dir of ["references"]) {
  function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = p.join(d, e.name);
      if (e.isDirectory()) walk(f);
      else {
        count++;
        if (/[A-Z]:[\\/]/.test(fs.readFileSync(f, "utf8")))
          throw Error("hardcoded host path " + f);
      }
    }
  }
  walk(p.join(root, dir));
}
console.log(
  JSON.stringify({
    skill: "valid",
    references: count,
    assets: "all hashes and PNG/JPEG signatures verified",
    validator:
      "Node equivalent of installed quick_validate.py frontmatter checks plus portability/assets; official Python validator separately if runtime available",
  }),
);
