#!/usr/bin/env node
"use strict";
const fs = require("fs"),
  p = require("path"),
  os = require("os"),
  crypto = require("crypto"),
  cp = require("child_process");
const SK = p.resolve(__dirname, ".."),
  VER = JSON.parse(fs.readFileSync(p.join(SK, "package.json"))).version;
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8")),
  sha = (f) =>
    crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex"),
  now = () => new Date().toISOString();
const slash = (s) => s.split(p.sep).join("/");
function safe(root, rel) {
  if (!rel || p.isAbsolute(rel) || /^[A-Za-z]:/.test(rel))
    throw Error("需要根目录内相对路径");
  const r = p.resolve(root, rel);
  if (!r.startsWith(p.resolve(root) + p.sep)) throw Error("路径越界");
  let q = r;
  while (!fs.existsSync(q)) q = p.dirname(q);
  if (
    !fs.realpathSync(q).startsWith(fs.realpathSync(root) + p.sep) &&
    fs.realpathSync(q) !== fs.realpathSync(root)
  )
    throw Error("目录链接越界");
  return r;
}
function atomic(f, v) {
  fs.mkdirSync(p.dirname(f), { recursive: true });
  const t = f + "." + crypto.randomUUID() + ".tmp";
  fs.writeFileSync(
    t,
    typeof v === "string" ? v : JSON.stringify(v, null, 2) + "\n",
  );
  fs.renameSync(t, f);
}
function args(a) {
  const out = { _: [] };
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith("--")) {
      const k = a[i].slice(2);
      if (Object.hasOwn(out, k)) throw Error("重复参数 " + k);
      out[k] = a[i + 1] && !a[i + 1].startsWith("--") ? a[++i] : true;
    } else out._.push(a[i]);
  }
  return out;
}
function required(v, n) {
  if (!v || v === true) throw Error("缺参数 --" + n);
  return v;
}
function dirNames(d) {
  return fs.existsSync(d)
    ? fs
        .readdirSync(d, { withFileTypes: true })
        .filter((x) => x.isDirectory() || x.isSymbolicLink())
        .map((x) => x.name)
    : [];
}
function git(...a) {
  try {
    return cp
      .execFileSync("git", ["-C", SK, ...a], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      })
      .trim();
  } catch {
    return null;
  }
}
function sourceFiles(d) {
  let out = [];
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (
      [".git", "node_modules", ".tmp"].includes(e.name) ||
      e.name === "local.json" ||
      e.name.endsWith(".local.json")
    )
      continue;
    const f = p.join(d, e.name);
    if (e.isDirectory()) out.push(...sourceFiles(f));
    else if (e.isFile()) out.push(f);
  }
  return out;
}
function identity() {
  const files = sourceFiles(SK).filter(
    (f) => !slash(p.relative(SK, f)).startsWith("tests/"),
  );
  const h = crypto.createHash("sha256");
  for (const f of files.sort())
    h.update(slash(p.relative(SK, f))).update(fs.readFileSync(f));
  return {
    version: VER,
    commit: git("rev-parse", "HEAD"),
    fingerprint: h.digest("hex"),
  };
}
function loadConfig(o) {
  const f = p.resolve(
    o.config || process.env.DAOBAN_VIDEO_CONFIG || p.join(SK, "local.json"),
  );
  if (!fs.existsSync(f))
    throw Error(
      "尚未配置本机：运行configure --config 文件 --projects 工程根 --videos 视频根 --templates 模板根",
    );
  const c = read(f);
  for (const k of ["projectRoot", "videoRoot", "templateRoot", "toolRoot"])
    if (c[k]) c[k] = p.resolve(p.dirname(f), c[k]);
  if (!c.projectRoot) throw Error("配置缺projectRoot");
  return { ...c, _file: f };
}
function registry(c) {
  return p.join(c.projectRoot, ".daoban");
}
function index(c) {
  const f = p.join(registry(c), "index.json");
  return fs.existsSync(f) ? read(f) : { schema: 1, episodes: [] };
}
function lock(c, fn) {
  fs.mkdirSync(registry(c), { recursive: true });
  const f = p.join(registry(c), "operation.lock");
  let fd;
  try {
    fd = fs.openSync(f, "wx");
    fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, at: now() }));
  } catch {
    throw Error("存在操作锁：" + f + "；检查其他Agent后再人工处理，不自动抢锁");
  }
  try {
    return fn();
  } finally {
    fs.closeSync(fd);
    fs.unlinkSync(f);
  }
}
function get(c, q) {
  const idx = index(c);
  if (!q) {
    const f = p.join(registry(c), "current.json");
    if (!fs.existsSync(f)) throw Error("没有当前任务，先list或new");
    q = read(f).id;
  }
  const a = idx.episodes.filter(
    (e) =>
      e.id === q ||
      String(e.number) === q ||
      String(e.number).padStart(3, "0") === q ||
      e.title.includes(q),
  );
  if (a.length !== 1)
    throw Error(
      a.length
        ? "匹配多期，请用稳定ID或期数"
        : "未登记任务；用discover查旧工程后adopt",
    );
  const path = safe(c.projectRoot, a[0].project);
  if (!fs.existsSync(path)) throw Error("工程尚未到本机：" + path);
  return { state: read(p.join(path, "daoban-state.json")), path };
}
function expected(s, o) {
  if (!o.expect || Number(o.expect) !== s.revision)
    throw Error(
      "revision冲突或未提供--expect；当前 " + s.revision + "，先resume重读",
    );
}
function snapshot(project) {
  const id = identity(),
    dest = p.join(project, ".daoban", "skill", id.fingerprint.slice(0, 16));
  if (!fs.existsSync(dest)) {
    for (const rel of [
      "SKILL.md",
      ...sourceFiles(p.join(SK, "references")).map((f) =>
        slash(p.relative(SK, f)),
      ),
    ]) {
      const f = p.join(dest, rel);
      fs.mkdirSync(p.dirname(f), { recursive: true });
      fs.copyFileSync(p.join(SK, rel), f);
    }
    atomic(p.join(dest, "pin.json"), id);
  }
  return { ...id, rules: slash(p.relative(project, dest)) };
}
function artifactStatus(project, a) {
  const src = safe(project, a.path);
  const valid = fs.existsSync(src) && sha(src) === a.sha256;
  const snap = safe(project, a.snapshot);
  return {
    version: a.version,
    path: a.path,
    snapshot: a.snapshot,
    sha256: a.sha256,
    exists: fs.existsSync(src),
    unchanged: valid,
    snapshotIntact: fs.existsSync(snap) && sha(snap) === a.sha256,
    confirmed: !!a.confirmation && valid,
    confirmation: a.confirmation || null,
  };
}
function validConfirmed(s, project, kind) {
  const a = (s.artifacts[kind] || []).at(-1);
  return a && artifactStatus(project, a).confirmed ? [a] : [];
}
function requiredStages(stage) {
  return stage === "storyboard"
    ? ["script"]
    : stage === "animation"
      ? ["script", "storyboard"]
      : [];
}
function resources(s) {
  const common = ["references/collections/" + s.collection + ".md"];
  if (s.stage === "writing") return ["references/writing.md", ...common];
  if (["storyboard", "animation"].includes(s.stage))
    return [
      "references/animation.md",
      ...(s.stage === "animation" ? ["references/resources.md"] : []),
    ];
  if (s.stage === "cover")
    return [
      "references/cover-common.md",
      "references/cover-" + s.collection + ".md",
      ...common,
    ];
  return ["references/operations.md"];
}
function checks(c, s, project, o = {}) {
  const missing = [],
    checks = [];
  const check = (name, file, blocking = true) => {
    const exists = !!file && fs.existsSync(file);
    checks.push({
      name,
      path: file || null,
      status: exists ? "存在，运行/视觉尚未由入口验证" : "缺失",
      blocking,
    });
    if (!exists && blocking)
      missing.push(name + "缺失" + (file ? ": " + file : ""));
  };
  for (const k of requiredStages(s.stage))
    if (!validConfirmed(s, project, k).length)
      missing.push("需要有效用户确认的" + k);
  if (["storyboard", "animation"].includes(s.stage)) {
    if (s.stage === "animation") {
      check("模板库", c.templateRoot, false);
      check(
        "video-shotcraft入口",
        c.toolRoot && p.join(c.toolRoot, "video-shotcraft", "SKILL.md"),
      );
      check(
        "共享Remotion依赖",
        c.toolRoot &&
          p.join(
            c.toolRoot,
            "video-shotcraft",
            "workbench",
            "node_modules",
            "remotion",
            "package.json",
          ),
      );
      check(
        "公共渲染入口",
        c.toolRoot && p.join(c.toolRoot, "render-project.cjs"),
      );
      if (!c.videoRoot || !fs.existsSync(c.videoRoot))
        missing.push("视频根未到本机；可写分镜，不可声称已交付");
    }
    if (o.character || s.references.some((r) => r.id === "character-51188"))
      check("人物51188", p.join(SK, "assets", "character", "51188.png"));
  }
  if (s.stage === "cover") {
    if (s.collection === "health") {
      check("V2原版", p.join(SK, "assets", "cover-health", "reference.png"));
      check("V2完整提示词", p.join(SK, "assets", "cover-health", "prompt.md"));
    } else {
      check("重生V1原版", p.join(SK, "assets", "cover-rebirth", "reference.jpg"));
      check("重生V1复用提示词", p.join(SK, "assets", "cover-rebirth", "prompt.md"));
    }
    if (
      !(s.artifacts["cover-input"] || []).some(
        (a) => artifactStatus(project, a).unchanged,
      )
    )
      missing.push("缺本期真实截图/封面输入；需register --kind cover-input");
  }
  for (const [kind, list] of Object.entries(s.artifacts)) {
    const a = list.at(-1);
    if (a && !artifactStatus(project, a).unchanged)
      missing.push(kind + "当前登记版本缺失或已修改；旧确认失效，保留历史快照");
  }
  const pin = identity();
  if (s.skill.fingerprint !== pin.fingerprint)
    missing.push(
      "当前Skill与工程固定版本不同：继续使用工程规则快照；需实现动画时检出固定commit，显式upgrade才迁移",
    );
  if (["storyboard", "animation", "cover"].includes(s.stage))
    for (const r of s.references) {
      const root = {
        skill: SK,
        project,
        templates: c.templateRoot,
        tools: c.toolRoot,
        video: c.videoRoot,
      }[r.root];
      const f = root ? safe(root, r.path) : null;
      if (!f || !fs.existsSync(f) || (r.sha256 && sha(f) !== r.sha256))
        missing.push("引用资产不在本机或哈希变化：" + r.id);
    }
  return { checks, missing };
}
function context(c, project, s, o = {}) {
  const pinRoot = safe(project, s.skill.rules),
    refs = resources(s).map((r) => ({
      id: r,
      path: safe(pinRoot, r),
      exists: fs.existsSync(safe(pinRoot, r)),
    }));
  const artifacts = {};
  for (const [k, v] of Object.entries(s.artifacts))
    artifacts[k] = v.map((a) => artifactStatus(project, a));
  const d = checks(c, s, project, o);
  return {
    id: s.id,
    number: s.number,
    workingTitle: s.title,
    publishTitle: s.publishTitle,
    collection: s.collection,
    stage: s.stage,
    revision: s.revision,
    selectedShots: s.selectedShots || [],
    skill: s.skill,
    project,
    video: c.videoRoot && s.video ? safe(c.videoRoot, s.video) : null,
    confirmed: artifacts,
    activeVersions: Object.fromEntries(
      Object.entries(s.artifacts).map(([k, v]) => [k, v.at(-1)?.version]),
    ),
    inputs: (s.inputs || []).map((r) => safe(project, r)),
    load: refs,
    assetReferences: s.references,
    missing: d.missing,
    environment: d.checks,
    next: s.next || nextAction(s.stage),
    notion: s.notion,
    notice:
      "入口只提供上下文与检查；不代表稿件已写、已渲染、用户已确认或媒体已同步",
  };
}
function nextAction(stage) {
  return {
    writing: "按本期素材写口播，保存为新版本并register；用户确认后confirm",
    storyboard: "核对已确认口播，检索相关模板并设计逐镜脚本",
    animation:
      "只执行用户选定且分镜已确认的镜头；复用工具，记录实际渲染及播放结果",
    cover: "按合集封面状态准备输入；生成试稿后等视觉确认",
    editing: "用户在剪映整片剪辑；归档不等于已插入时间线",
    published: "只有实际链接/日期才登记发布",
  }[stage];
}
function save(c, project, s, { initial = false } = {}) {
  s.updatedAt = now();
  s.missing = checks(c, s, project).missing;
  s.next ??= nextAction(s.stage);
  if (!initial) s.revision++;
  s.notion = { ...s.notion, status: "pending", localRevision: s.revision };
  atomic(p.join(project, "daoban-state.json"), s);
  atomic(
    p.join(project, "继续制作.md"),
    "# " +
      (s.number ?? s.id) +
      "｜" +
      s.title +
      "\n\n合集：" +
      s.collection +
      "；阶段：" +
      s.stage +
      "；revision：" +
      s.revision +
      "\n\n工程规则：" +
      s.skill.version +
      " / " +
      (s.skill.commit || s.skill.fingerprint) +
      "\n\n下一步：" +
      (s.next || nextAction(s.stage)) +
      "\n\n先用入口resume读取机器状态与有效确认版本，不凭此摘要自动确认。Notion同步：" +
      s.notion.status +
      "。\n",
  );
  const idx = index(c);
  const row = {
    id: s.id,
    number: s.number,
    title: s.title,
    project: s.project,
    video: s.video,
    collection: s.collection,
    updatedAt: s.updatedAt,
  };
  idx.episodes = idx.episodes.filter((e) => e.id !== s.id);
  idx.episodes.push(row);
  atomic(p.join(registry(c), "index.json"), idx);
  atomic(p.join(registry(c), "current.json"), { id: s.id });
  atomic(p.join(project, ".daoban", "notion-pending.json"), {
    id: s.id,
    revision: s.revision,
    number: s.number,
    title: s.title,
    publishTitle: s.publishTitle,
    collection: s.collection,
    stage: s.stage,
    project: s.project,
    video: s.video,
    notion: s.notion,
  });
}
function validateStage(stage) {
  if (
    ![
      "writing",
      "storyboard",
      "animation",
      "cover",
      "editing",
      "published",
    ].includes(stage)
  )
    throw Error(
      "阶段必须是writing/storyboard/animation/cover/editing/published",
    );
}
function validateCollection(v) {
  if (!["health", "rebirth"].includes(v))
    throw Error("合集必须health或rebirth");
}
function allNumbers(c) {
  const rows = index(c).episodes;
  const n = new Set(rows.filter((x) => x.number).map((x) => Number(x.number)));
  for (const root of [c.projectRoot, c.videoRoot])
    for (const s of dirNames(root || "")) {
      const m = s.match(/^(\d{3})(?:_|[^0-9])/);
      if (m) n.add(Number(m[1]));
    }
  return n;
}
function ledger(c) {
  const f = p.join(registry(c), "ledger-cache.json");
  return fs.existsSync(f) ? read(f) : null;
}
function assertLedger(c, number) {
  const l = ledger(c);
  if (!l || Date.now() - Date.parse(l.fetchedAt) > 3600e3 || !l.complete)
    throw Error(
      "正式编号需要1小时内完整台账快照；离线请不传--number，使用临时ID",
    );
  if (l.rows.some((r) => Number(r.number) === number))
    throw Error("台账编号已占用");
}
function newTask(c, o) {
  return lock(c, () => {
    validateCollection(o.collection);
    const title = required(o.title, "title"),
      key = required(o.key, "key");
    const existing =
      index(c).episodes.find((e) => e.id === key) ||
      index(c).episodes.find(
        (e) => e.title === title && e.collection === o.collection,
      );
    if (existing) {
      const q = get(c, existing.id);
      if (q.state.title !== title || q.state.collection !== o.collection)
        throw Error("同ID内容不同；先resume，不覆盖");
      return context(c, q.path, q.state, o);
    }
    let number = o.number ? Number(o.number) : null;
    if (number !== null) {
      if (!Number.isInteger(number) || number < 1 || number > 999)
        throw Error("期数须1–999");
      assertLedger(c, number);
      if (allNumbers(c).has(number)) throw Error("本地工程/视频编号已占用");
    }
    const clean = title
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
      .replace(/[. ]+$/, "")
      .slice(0, 60);
    const rel =
        (number
          ? String(number).padStart(3, "0")
          : "TMP_" + crypto.randomUUID().slice(0, 8)) +
        "_" +
        clean,
      project = safe(c.projectRoot, rel);
    if (fs.existsSync(project)) throw Error("目标目录存在，先adopt或resume");
    fs.mkdirSync(project, { recursive: false });
    const s = {
      schema: 1,
      id: key,
      number,
      title,
      publishTitle: null,
      collection: o.collection,
      stage: "writing",
      revision: 1,
      project: rel,
      video: number ? rel : null,
      skill: snapshot(project),
      artifacts: {},
      references: [],
      next: null,
      missing: [],
      createdAt: now(),
      notion: { status: "pending", pageId: null },
    };
    if (o["input-file"]) {
      fs.copyFileSync(
        p.resolve(o["input-file"]),
        p.join(project, "本期素材.md"),
      );
      s.inputs = ["本期素材.md"];
    } else s.inputs = [];
    save(c, project, s, { initial: true });
    return context(c, project, s, o);
  });
}
function adopt(c, o) {
  return lock(c, () => {
    validateCollection(o.collection);
    const rel = required(o.project, "project"),
      project = safe(c.projectRoot, rel);
    if (!fs.existsSync(project)) throw Error("旧工程不在本机");
    const stateFile = p.join(project, "daoban-state.json");
    if (fs.existsSync(stateFile))
      return context(c, project, read(stateFile), o);
    const num = Number(required(o.number, "number"));
    if (!Number.isInteger(num) || num < 1 || num > 999) throw Error("无效期数");
    if (
      allNumbers(c).has(num) &&
      index(c).episodes.some((e) => e.number === num)
    )
      throw Error("编号已登记");
    if (o.video && c.videoRoot && !fs.existsSync(safe(c.videoRoot, o.video)))
      throw Error("指定视频目录缺失");
    const s = {
      schema: 1,
      id: "episode-" + String(num).padStart(3, "0"),
      number: num,
      title: o.title || rel.replace(/^\d+_?/, ""),
      publishTitle: null,
      collection: o.collection,
      stage: "writing",
      revision: 1,
      project: rel,
      video: o.video || null,
      skill: snapshot(project),
      artifacts: {},
      references: [],
      inputs: [],
      next: "旧工程已定位；确认状态需逐版本录入用户证据，不因文件名定稿推定",
      createdAt: now(),
      notion: { status: "pending", pageId: null },
      legacy: true,
    };
    save(c, project, s, { initial: true });
    return context(c, project, s, o);
  });
}
function mutate(c, o, fn) {
  return lock(c, () => {
    const q = get(c, o.episode);
    expected(q.state, o);
    fn(q.state, q.path);
    save(c, q.path, q.state);
    return context(c, q.path, q.state, o);
  });
}
function templateList(c) {
  const f = c.templateRoot && p.join(c.templateRoot, "模板索引.json");
  return f && fs.existsSync(f)
    ? { root: c.templateRoot, index: read(f) }
    : { root: null, index: read(p.join(SK, "catalog", "openmotion.json")) };
}
function main(a = process.argv.slice(2)) {
  const o = args(a),
    cmd = o._[0] || "status";
  if (cmd === "help")
    return {
      commands:
        "configure, discover, new, adopt, import, resume, status, list, stage, register, confirm, note, reference, assign-number, ledger-import, sync-payload, sync-ack, templates, template, doctor, open, pack, upgrade, publish",
      usage: "见references/operations.md；自然语言由Agent转换，不要求用户记CLI",
    };
  if (cmd === "configure") {
    const f = p.resolve(o.config || p.join(SK, "local.json"));
    if (fs.existsSync(f) && !o.update)
      throw Error("配置已存在，使用--update显式更新");
    const c = {
      schema: 1,
      projectRoot: p.resolve(required(o.projects, "projects")),
      videoRoot: o.videos ? p.resolve(o.videos) : null,
      templateRoot: o.templates ? p.resolve(o.templates) : null,
      toolRoot: o.tools ? p.resolve(o.tools) : null,
      notion: {
        databaseId: o.database || null,
        dataSourceId: o.datasource || null,
      },
    };
    atomic(f, c);
    return { configured: f, roots: c };
  }
  const c = loadConfig(o);
  if (cmd === "discover")
    return {
      projects: dirNames(c.projectRoot),
      videos: dirNames(c.videoRoot || ""),
      registered: index(c).episodes,
      ledger: ledger(c),
      note: "仅定位，不根据文件名推定合集/阶段/确认",
    };
  if (cmd === "list") return index(c);
  if (cmd === "new") return newTask(c, o);
  if (cmd === "adopt") return adopt(c, o);
  if (cmd === "import")
    return lock(c, () => {
      const rel = required(o.project, "project"),
        project = safe(c.projectRoot, rel),
        s = read(p.join(project, "daoban-state.json"));
      const prior = index(c).episodes.find((e) => e.id === s.id);
      if (prior && prior.project !== rel)
        throw Error("该ID已登记其他位置，拒绝覆盖");
      s.project = rel;
      save(c, project, s);
      return context(c, project, s, o);
    });
  if (cmd === "ledger-import") {
    const data = read(p.resolve(required(o.file, "file")));
    if (
      !Array.isArray(data.rows) ||
      data.complete !== true ||
      !data.source ||
      !data.fetchedAt
    )
      throw Error(
        "需完整rows、source、fetchedAt和complete:true；不得编造联网快照",
      );
    return lock(c, () => {
      atomic(p.join(registry(c), "ledger-cache.json"), data);
      return {
        cached: data.rows.length,
        source: data.source,
        fetchedAt: data.fetchedAt,
      };
    });
  }
  if (["templates", "template"].includes(cmd)) {
    const t = templateList(c),
      list = t.index.templates || t.index.entries;
    if (cmd === "templates") {
      const q = String(o.query || "").toLowerCase();
      return {
        source: t.root ? "local-library" : "bundled-index-only",
        results: list
          .filter((x) =>
            JSON.stringify([
              x.id,
              x.function,
              x.tags,
              x.originalTitle,
              x.category,
            ])
              .toLowerCase()
              .includes(q),
          )
          .slice(0, Number(o.limit || 6))
          .map((x) => ({
            id: x.id,
            function: x.function,
            tags: x.tags,
            category: x.category,
            source: x.templateUrl,
            editable: x.editable || (x.resourceType === "reference_video" ? "reference-only，仅视频与说明" : "未核实，需读选中包"),
            previewStatus: x.previewStatus || "动态待核实",
          })),
      };
    }
    const x = list.find((x) => x.id === o.id);
    if (!x) throw Error("没有该模板编号");
    const file = t.root && x.relativePath ? safe(t.root, x.relativePath) : null;
    return {
      ...x,
      localFile: file,
      exists: !!file && fs.existsSync(file),
      note: "索引不是工程；仅视频/Motion.md不可称可编辑源码，按需核实许可与动态",
    };
  }
  if (cmd === "stage") {
    validateStage(o.stage);
    return mutate(c, o, (s, project) => {
      for (const k of requiredStages(o.stage))
        if (!validConfirmed(s, project, k).length)
          throw Error("阶段前置未满足：需有效确认" + k);
      if (o.stage === "published" && !s.published)
        throw Error("缺实际发布链接/日期，先publish");
      s.stage = o.stage;
      s.next = null;
      if (o.shot) s.selectedShots = [o.shot];
    });
  }
  if (cmd === "register")
    return mutate(c, o, (s, project) => {
      const kind = required(o.kind, "kind");
      if (
        !["script", "storyboard", "animation", "cover", "cover-input"].includes(
          kind,
        )
      )
        throw Error("无效产物种类");
      const file = safe(project, required(o.file, "file"));
      if (!fs.existsSync(file) || !fs.statSync(file).isFile())
        throw Error("产物未实际存在");
      const version = required(o.version, "version");
      if ((s.artifacts[kind] || []).some((a) => a.version === version))
        throw Error("该版本已登记，不覆盖；使用新版本");
      const id = crypto.randomUUID(),
        snap = ".daoban/versions/" + kind + "-" + id + p.extname(file);
      fs.mkdirSync(p.dirname(safe(project, snap)), { recursive: true });
      fs.copyFileSync(file, safe(project, snap), fs.constants.COPYFILE_EXCL);
      (s.artifacts[kind] ??= []).push({
        id,
        version,
        path: slash(p.relative(project, file)),
        snapshot: snap,
        sha256: sha(file),
        registeredAt: now(),
        confirmation: null,
        evidence: o.result || null,
      });
    });
  if (cmd === "confirm")
    return mutate(c, o, (s, project) => {
      const list = s.artifacts[o.kind] || [],
        a = list.find((x) => x.version === o.version);
      if (!a) throw Error("版本未登记");
      if (!artifactStatus(project, a).unchanged)
        throw Error("文件已变动，旧确认不可沿用；register新版本");
      a.confirmation = {
        by: "user",
        evidence: required(o.evidence, "evidence"),
        at: now(),
        sha256: a.sha256,
      };
    });
  if (cmd === "reference")
    return mutate(c, o, (s) => {
      const r = {
        id: required(o.id, "id"),
        root: required(o.root, "root"),
        path: required(o.path, "path"),
        version: o.version || null,
        sha256: o.sha256 || null,
      };
      if (!["skill", "project", "templates", "tools", "video"].includes(r.root))
        throw Error("无效资源根");
      s.references = s.references.filter((x) => x.id !== r.id);
      s.references.push(r);
    });
  if (cmd === "publish")
    return mutate(c, o, (s) => {
      const url = required(o.url, "url"),
        date = required(o.date, "date");
      if (!url.startsWith("https://") || !/^\d{4}-\d{2}-\d{2}$/.test(date))
        throw Error("需要实际https链接和YYYY-MM-DD日期");
      s.published = { url, date, evidence: required(o.evidence, "evidence") };
      s.stage = "published";
    });
  if (cmd === "note")
    return mutate(c, o, (s) => {
      s.next = required(o.next, "next");
      if (o["publish-title"]) s.publishTitle = o["publish-title"];
    });
  if (cmd === "assign-number")
    return mutate(c, o, (s) => {
      if (s.number) throw Error("已有期号，不重排");
      const n = Number(required(o.number, "number"));
      if (!Number.isInteger(n) || n < 1 || n > 999) throw Error("无效期号");
      assertLedger(c, n);
      if (allNumbers(c).has(n)) throw Error("编号已占用");
      s.number = n;
      s.video =
        String(n).padStart(3, "0") +
        "_" +
        s.title.replace(/[<>:"/\\|?*]/g, "_").slice(0, 60);
      s.next =
        "临时任务已获正式期数，工程原目录保留；如需改目录另做显式迁移，先同步台账";
    });
  if (cmd === "upgrade")
    return mutate(c, o, (s, project) => {
      const reason = required(o.reason, "reason");
      (s.upgrades ??= []).push({ from: s.skill, reason, at: now() });
      s.skill = snapshot(project);
    });
  if (cmd === "sync-ack") {
    const q = get(c, o.episode);
    return lock(c, () => {
      expected(q.state, o);
      const s = q.state;
      s.notion = {
        ...s.notion,
        status: "synced",
        pageId: required(o.page, "page"),
        syncedRevision: s.revision,
        syncedAt: now(),
        evidence: required(o.evidence, "evidence"),
      };
      atomic(p.join(q.path, "daoban-state.json"), s);
      atomic(p.join(q.path, ".daoban", "notion-pending.json"), {
        status: "synced",
        revision: s.revision,
        pageId: s.notion.pageId,
      });
      const summary = p.join(q.path, "继续制作.md");
      if (fs.existsSync(summary))
        atomic(
          summary,
          fs
            .readFileSync(summary, "utf8")
            .replace("Notion同步：pending", "Notion同步：synced"),
        );
      return { id: s.id, revision: s.revision, notion: s.notion };
    });
  }
  const q = get(c, o.episode),
    s = q.state,
    project = q.path;
  if (cmd === "sync-payload")
    return {
      destination: c.notion,
      stateRevision: s.revision,
      id: s.id,
      number: s.number,
      workingTitle: s.title,
      publishTitle: s.publishTitle,
      collection: s.collection,
      stage: s.stage,
      projectRelative: s.project,
      videoRelative: s.video,
      existingPage: s.notion.pageId,
      published: s.published || null,
      note: "用Notion连接器查稳定ID后更新/创建，成功后sync-ack；失败保留pending",
    };
  if (cmd === "prepare-video") {
    if (!s.number || !s.video || !c.videoRoot || !fs.existsSync(c.videoRoot)) throw Error("需正式期数与已到本机的视频根");
    const target = safe(c.videoRoot, s.video);
    for (const name of ["01_口播原片", "02_动画素材", "03_剪辑导出"]) fs.mkdirSync(safe(c.videoRoot, p.join(s.video, name)), {recursive:true});
    return {prepared:target, notice:"仅创建缺失目录，不复制/覆盖任何媒体，不表示已导入剪映"};
  }
  if (cmd === "open") {
    const target =
      o.target === "video"
        ? c.videoRoot && s.video
          ? safe(c.videoRoot, s.video)
          : null
        : project;
    if (!target || !fs.existsSync(target))
      throw Error("目录未到本机，不自动创建视频目录");
    const file =
      process.platform === "win32"
        ? "explorer.exe"
        : process.platform === "darwin"
          ? "open"
          : "xdg-open";
    cp.spawn(file, [target], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    }).unref();
    return { opened: target };
  }
  if (cmd === "pack") {
    const dest = p.resolve(required(o.output, "output"));
    if (dest.startsWith(project + p.sep) || fs.existsSync(dest))
      throw Error("导出目标须在工程外且不存在");
    fs.mkdirSync(dest, { recursive: true });
    const excluded = [];
    function copy(src, rel = "") {
      for (const e of fs.readdirSync(src, { withFileTypes: true })) {
        const r = p.join(rel, e.name),
          f = p.join(src, e.name);
        if (
          ["node_modules", ".git", "out", "dist", "renders", ".cache"].includes(
            e.name,
          ) ||
          e.isSymbolicLink() ||
          /\.(mp4|mov|mkv|wav|mp3|png|jpe?g|webp|ttf|otf|zip|7z)$/i.test(e.name)
        ) {
          excluded.push(slash(r));
          continue;
        }
        if (e.isDirectory()) copy(f, r);
        else {
          const to = p.join(dest, r);
          fs.mkdirSync(p.dirname(to), { recursive: true });
          fs.copyFileSync(f, to);
        }
      }
    }
    copy(project);
    atomic(p.join(dest, "迁移清单.json"), {
      schema: 1,
      id: s.id,
      skill: s.skill,
      files: sourceFiles(dest).map((f) => ({
        path: slash(p.relative(dest, f)),
        sha256: sha(f),
      })),
      excluded,
      requiredReferences: s.references,
      note: "这是工程文本包，不含媒体/依赖；新机用import --project 相对目录登记，媒体按清单单独传输并核验许可/哈希",
    });
    return { export: dest, excluded, mediaIncluded: false };
  }
  if (["status", "resume", "doctor"].includes(cmd)) {
    const out = context(c, project, s, o);
    if (cmd === "resume")
      lock(c, () => atomic(p.join(registry(c), "current.json"), { id: s.id }));
    return out;
  }
  throw Error("未知命令 " + cmd);
}
if (require.main === module) {
  try {
    console.log(JSON.stringify(main(), null, 2));
  } catch (e) {
    console.error(JSON.stringify({ error: e.message }));
    process.exitCode = 1;
  }
}
module.exports = { main, args, identity, safe, artifactStatus };
