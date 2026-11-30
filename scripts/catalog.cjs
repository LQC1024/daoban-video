#!/usr/bin/env node
const fs = require("fs"),
  p = require("path"),
  c = require("crypto");
const root = p.resolve(__dirname, ".."),
  i = process.argv.indexOf("--input");
if (i < 0) throw Error("--input 当地模板索引.json");
const data = JSON.parse(
  fs.readFileSync(p.resolve(process.argv[i + 1]), "utf8"),
);
const allowed = [
  "id",
  "category",
  "function",
  "brand",
  "originalTitle",
  "tags",
  "relativePath",
  "originalFilename",
  "sha256",
  "bytes",
  "templateUrl",
  "originalVideoUrl",
  "sourceId",
  "license",
  "editable",
  "preview",
  "previewStatus",
  "dependencies",
  "renderValidation",
  "purpose", "resourceType", "referenceImplementation", "sourceCanvas", "sourceFPS", "sourceDuration", "hasPreview", "hasDemo", "verification", "localVideoPath", "videoSHA256", "coverSHA256", "notes",
];
const entries = data.templates.map((t) =>
  Object.fromEntries(
    allowed.filter((k) => t[k] !== undefined).map((k) => [k, t[k]]),
  ),
);
for (const t of entries) {
  t.editable ??= "unknown";
  t.license ??= "unknown，选中后核实原包";
  t.previewStatus ??= "动态待核实";
  if (t.id === "OM031")
    t.editable = "reference-only，仅视频与说明，无已确认可编辑工程";
}
fs.mkdirSync(p.join(root, "catalog"), { recursive: true });
fs.writeFileSync(
  p.join(root, "catalog", "openmotion.json"),
  JSON.stringify(
    {
      schemaVersion: 1,
      updated: data.updated,
      count: entries.length,
      sourceIndexSha256: c
        .createHash("sha256")
        .update(fs.readFileSync(p.resolve(process.argv[i + 1])))
        .digest("hex"),
      templates: entries,
    },
    null,
    2,
  ),
);
console.log(JSON.stringify({ updated: entries.length, downloaded: false }));
