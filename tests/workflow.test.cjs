const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("fs"),
  p = require("path"),
  os = require("os"),
  cp = require("child_process");
const source = p.resolve(__dirname, "..");
const tmp = fs.mkdtempSync(
  p.join(process.env.DAOBAN_TEST_ROOT || os.tmpdir(), "daoban-video-"),
);
function run(skill, config, ...a) {
  const r = cp.spawnSync(
    process.execPath,
    [p.join(skill, "scripts/video.cjs"), ...a, "--config", config],
    { encoding: "utf8" },
  );
  let value;
  try {
    value = JSON.parse(r.status === 0 ? r.stdout : r.stderr);
  } catch {
    throw Error(r.stdout + r.stderr);
  }
  return { ok: r.status === 0, value };
}
function env(name, skill = source) {
  const base = p.join(tmp, name),
    projects = p.join(base, "projects"),
    config = p.join(base, "local.json");
  fs.mkdirSync(projects, { recursive: true });
  assert(run(skill, config, "configure", "--projects", projects).ok);
  return {
    base,
    projects,
    config,
    skill,
    go(...a) {
      return run(skill, config, ...a);
    },
  };
}
function ok(v) {
  assert.equal(v.ok, true, JSON.stringify(v.value));
  return v.value;
}
test("离线新建→独立进程恢复→确认与阶段；改稿不能继承旧确认", () => {
  const e = env("lifecycle"),
    first = ok(
      e.go(
        "new",
        "--collection",
        "rebirth",
        "--title",
        "项目验证经历",
        "--key",
        "stable-test",
      ),
    );
  assert.equal(first.number, null);
  assert.equal(first.stage, "writing");
  assert.equal(first.load.length, 2);
  assert(!first.load.some((x) => /animation|cover|catalog/.test(x.id)));
  assert(!first.missing.some((x) => /依赖|模板库/.test(x)));
  assert.equal(
    ok(
      e.go(
        "new",
        "--collection",
        "rebirth",
        "--title",
        "项目验证经历",
        "--key",
        "stable-test",
      ),
    ).project,
    first.project,
  );
  assert.equal(
    fs.readdirSync(e.projects).filter((n) => n !== " .daoban".trim()).length,
    1,
  );
  assert.equal(ok(e.go("resume", "--episode", "stable-test")).revision, 1);
  assert.equal(
    e.go("stage", "--stage", "animation", "--expect", "1").ok,
    false,
  );
  fs.writeFileSync(p.join(first.project, "口播_v1.md"), "真实素材草稿");
  ok(
    e.go(
      "register",
      "--kind",
      "script",
      "--file",
      "口播_v1.md",
      "--version",
      "v1",
      "--expect",
      "1",
    ),
  );
  ok(
    e.go(
      "confirm",
      "--kind",
      "script",
      "--version",
      "v1",
      "--evidence",
      "隔离测试中的模拟用户确认，不是实际视频授权",
      "--expect",
      "2",
    ),
  );
  let v = ok(e.go("stage", "--stage", "storyboard", "--expect", "3"));
  assert.equal(v.stage, "storyboard");
  fs.writeFileSync(p.join(first.project, "分镜_v1.md"), "镜头03空间关系");
  ok(
    e.go(
      "register",
      "--kind",
      "storyboard",
      "--file",
      "分镜_v1.md",
      "--version",
      "v1",
      "--expect",
      "4",
    ),
  );
  ok(
    e.go(
      "confirm",
      "--kind",
      "storyboard",
      "--version",
      "v1",
      "--evidence",
      "模拟确认分镜",
      "--expect",
      "5",
    ),
  );
  v = ok(
    e.go("stage", "--stage", "animation", "--shot", "03", "--expect", "6"),
  );
  assert.deepEqual(v.selectedShots, ["03"]);
  assert(v.missing.some((x) => /依赖|video-shotcraft/.test(x)));
  fs.writeFileSync(p.join(first.project, "口播_v1.md"), "已被修改");
  v = ok(e.go("resume"));
  assert.equal(v.confirmed.script[0].confirmed, false);
  assert.equal(v.confirmed.script[0].snapshotIntact, true);
  assert(e.go("stage", "--stage", "animation", "--expect", "7").ok === false);
  fs.writeFileSync(p.join(first.project, "口播_v2.md"), "新版未确认");
  ok(
    e.go(
      "register",
      "--kind",
      "script",
      "--file",
      "口播_v2.md",
      "--version",
      "v2",
      "--expect",
      "7",
    ),
  );
  assert.equal(
    e.go("stage", "--stage", "storyboard", "--expect", "8").ok,
    false,
  );
  v = ok(e.go("stage", "--stage", "cover", "--expect", "8"));
  assert(!v.missing.some((x) => x.includes("待设计")));
  assert(v.environment.some((x) => x.name === "重生V1原版" && x.blocking && x.path.endsWith("reference.jpg")));
  assert(!v.missing.some((x) => x.includes("重生V1原版")));
  assert(v.missing.some((x) => x.includes("本期真实截图")));
  assert(!v.load.some((x) => x.id === "references/cover-health.md"));
  assert.equal(v.notion.status, "pending");
  const payload = ok(e.go("sync-payload"));
  assert.equal(payload.id, "stable-test");
  assert.equal(payload.stateRevision, 9);
  assert.equal(ok(e.go("resume")).notion.status, "pending"); // 同步失败不丢状态
});
test("原合集V2、revision/锁冲突、编号碰撞和离线正式号拒绝", () => {
  const e = env("safety");
  let s = ok(
    e.go(
      "new",
      "--collection",
      "health",
      "--title",
      "休息安排",
      "--key",
      "health-test",
    ),
  );
  s = ok(e.go("stage", "--stage", "cover", "--expect", "1"));
  assert(s.load.some((x) => x.id === "references/cover-health.md"));
  assert(!s.missing.some((x) => x.includes("V2原版")));
  assert.equal(
    e.go("note", "--next", "错误旧revision", "--expect", "1").ok,
    false,
  );
  fs.writeFileSync(
    p.join(e.projects, ".daoban", "operation.lock"),
    "another-agent",
  );
  assert.equal(e.go("note", "--next", "冲突", "--expect", "2").ok, false);
  fs.renameSync(
    p.join(e.projects, ".daoban", "operation.lock"),
    p.join(e.base, "finished-test-lock.txt"),
  );
  assert.equal(
    e.go(
      "new",
      "--collection",
      "rebirth",
      "--title",
      "离线正式号",
      "--key",
      "number-test",
      "--number",
      "039",
    ).ok,
    false,
  );
  fs.mkdirSync(p.join(e.projects, "039_已存在"));
  const l = p.join(e.base, "ledger.json");
  fs.writeFileSync(
    l,
    JSON.stringify({
      source: "isolated-fake-ledger-for-tests",
      fetchedAt: new Date().toISOString(),
      complete: true,
      rows: [],
    }),
  );
  ok(e.go("ledger-import", "--file", l));
  assert.equal(
    e.go(
      "new",
      "--collection",
      "rebirth",
      "--title",
      "碰撞",
      "--key",
      "collision",
      "--number",
      "039",
    ).ok,
    false,
  );
  assert.equal(
    e.go(
      "register",
      "--kind",
      "script",
      "--file",
      "../escape.md",
      "--version",
      "v1",
      "--expect",
      "2",
    ).ok,
    false,
  );
});
test("模拟第二台电脑：拷贝Skill、工程打包导入、缺人物不阻塞写稿、固定规则不静默升级", () => {
  const copy = p.join(tmp, "computer-b", "skill");
  fs.cpSync(source, copy, {
    recursive: true,
    filter: (f) =>
      !/[\\/](\.git|node_modules|\.tmp)([\\/]|$)/.test(f) &&
      !f.endsWith("local.json"),
  });
  const e = env("computer-b", copy);
  let s = ok(
    e.go(
      "new",
      "--collection",
      "rebirth",
      "--title",
      "另一台电脑草稿",
      "--key",
      "portable",
    ),
  );
  assert.equal(s.stage, "writing");
  const character = p.join(copy, "assets/character/51188.png");
  fs.renameSync(character, character + ".missing-test");
  assert(!ok(e.go("resume")).missing.some((x) => /51188/.test(x)));
  s = ok(
    e.go(
      "reference",
      "--id",
      "character-51188",
      "--root",
      "skill",
      "--path",
      "assets/character/51188.png",
      "--expect",
      "1",
    ),
  );
  assert(!s.missing.some((x) => /51188/.test(x)));
  s = ok(e.go("stage", "--stage", "cover", "--expect", "2"));
  assert(s.missing.some((x) => x.includes("character-51188")));
  const out = p.join(e.base, "exported");
  ok(e.go("pack", "--output", out));
  assert(fs.existsSync(p.join(out, "daoban-state.json")));
  assert(fs.existsSync(p.join(out, "迁移清单.json")));
  const other = env("computer-c", copy);
  fs.cpSync(out, p.join(other.projects, "恢复工程"), { recursive: true });
  s = ok(other.go("import", "--project", "恢复工程"));
  assert.equal(s.id, "portable");
  assert.equal(s.stage, "cover");
  assert.equal(ok(other.go("resume", "--episode", "portable")).id, "portable");
  const rebirthRef = p.join(copy, "assets/cover-rebirth/reference.jpg");
  fs.renameSync(rebirthRef, rebirthRef + ".missing-test");
  assert(ok(other.go("resume")).missing.some((x) => x.includes("重生V1原版")));
  const pin = s.skill.fingerprint;
  fs.appendFileSync(
    p.join(copy, "references/writing.md"),
    "\n模拟升级的新规则",
  );
  s = ok(other.go("resume"));
  assert.equal(s.skill.fingerprint, pin);
  assert(s.missing.some((x) => /固定版本不同/.test(x)));
  assert(s.load.every((x) => x.path.includes(p.join(".daoban", "skill"))));
  assert(
    fs.readFileSync(p.join(copy, "SKILL.md"), "utf8").includes("daoban-video"),
  );
});
process.on("exit", () => console.log("隔离验收目录（未删除）：" + tmp));
