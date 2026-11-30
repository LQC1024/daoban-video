# daoban-video
视频创作skill

为「倒班健康」账号开始或继续一期视频：写口播、设计分镜、调用已有动画工具、分别制作两个合集的封面，并保存可交接状态。

## 使用

需要Node.js 20+。将仓库保留为一份源码工作副本，然后运行：

```sh
node scripts/install.cjs
node scripts/video.cjs configure --projects /你的工程根 --videos /你的视频根 --templates /你的模板根 --tools /你的工具根
```

路径按本机实际位置填写；不绑定D/G盘。local.json不进入Git。写稿只需工程根，模板和动画依赖可按需接入，不必先安装全部工具。

在新Agent会话中说「用 $daoban-video，做一期重生合集，素材是……」或「用 $daoban-video，继续037期」。Codex安装入口指向同一源码；其他Agent按其规范安装或直接读取[SKILL.md](SKILL.md)，不能保证所有Agent自动发现。

## 资源与边界

- 规则按阶段加载，用户确认绑定具体版本和哈希，旧工程不静默升级。
- 原倒班合集封面：已确认丰满紫黄V2。重生合集封面：已确认荧光黄绿大字V1。当期文字、真实截图和成图仍单独确认。
- 必要人物与封面参考随包，模板只提供索引与获取依据，第三方ZIP/工具源码不随包。原片、成片、各期工程、凭据与node_modules不在仓库。
- Notion按需提供编号与目录台账；离线临时ID可继续写稿，失败同步保留pending。
- 仓库公开存放代码和用户指定账号参考；未另行提供代码/图片的通用开源许可，不将参考人像或第三方素材自动授权商用。

安装、跨机迁移见[setup](references/setup.md)，命令与交接见[operations](references/operations.md)。验证运行 `npm test` 和 `npm run validate`。本项目不自动发布视频或调用付费渲染。
