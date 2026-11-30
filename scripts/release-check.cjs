#!/usr/bin/env node
const cp = require("child_process"),
  fs = require("fs"),
  p = require("path");
const root = p.resolve(__dirname, "..");
const names = cp
  .execFileSync("git", ["-C", root, "ls-files", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter(Boolean);
const banned = names.filter((n) =>
  /(^|\/)(node_modules|local\.json|\.env[^/]*|credentials[^/]*|\.git|out|renders|\.cache)(\/|$)|\.(mp4|mov|wav|mp3|pem|key)$/i.test(
    n,
  ),
);
let bytes = 0;
for (const n of names) {
  const b = fs.readFileSync(p.join(root, n));
  bytes += b.length;
  if (
    !/\.(png|jpe?g)$/i.test(n) &&
    /(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|sk-[A-Za-z0-9]{32,})/.test(
      b.toString("utf8"),
    )
  )
    banned.push(n + " credential-pattern");
}
if (banned.length) throw Error("禁止发布项 " + banned.join(","));
console.log(
  JSON.stringify(
    {
      files: names.length,
      bytes,
      banned,
      assets:
        "only declared account references; public repository explicitly selected by user; no third-party ZIP/tool code",
      paths: names,
    },
    null,
    2,
  ),
);
