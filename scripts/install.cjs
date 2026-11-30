#!/usr/bin/env node
const fs = require("fs"),
  p = require("path"),
  os = require("os");
const src = p.resolve(__dirname, ".."),
  i = process.argv.indexOf("--target"),
  target =
    i >= 0
      ? p.resolve(process.argv[i + 1])
      : p.join(
          process.env.CODEX_HOME || p.join(os.homedir(), ".codex"),
          "skills",
          "daoban-video",
        );
if (fs.existsSync(target)) {
  if (fs.realpathSync(target) !== fs.realpathSync(src))
    throw Error("已有不同技能入口，不覆盖：" + target);
} else {
  fs.mkdirSync(p.dirname(target), { recursive: true });
  fs.symlinkSync(
    src,
    target,
    process.platform === "win32" ? "junction" : "dir",
  );
}
console.log(
  JSON.stringify({
    installed: target,
    real: fs.realpathSync(target),
    metadataReadable: fs
      .readFileSync(p.join(target, "SKILL.md"), "utf8")
      .startsWith("---\n"),
    discovery:
      "新Agent会话加载技能列表验证；其他Agent需各自安装或显式读取，不宣称全平台自动发现",
  }),
);
