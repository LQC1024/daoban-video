# 本机安装、更新与迁移

第一版依赖Node.js 20+与Git，不为写稿安装Remotion。源码工作副本就是Skill目录。执行node scripts/install.cjs --target 本机Agent的skills目录/daoban-video：仅建立目录链接，已有非同目标目录则拒绝，不覆盖。Codex使用其真实CODEX_HOME/skills（未设置则~/.codex/skills），其他Agent按其文档安装或显式读取SKILL.md，不声称能自动发现。新增技能需在新会话确认发现；安装校验只证明元数据/链接可读取，不证明每种Agent自动调用。

node scripts/video.cjs configure --config local.json --projects 工程根 --videos 视频根 --templates 模板根 --tools 工具根：local.json被Git忽略，可用DAOBAN_VIDEO_CONFIG或--config选择本机配置。根路径可手改为相对配置文件的位置，不含强制D/G盘；config.example.json是示例，未映射资源就是未到本机。
本机配置、凭据、索引缓存、当期原片/成片不进Skill仓库；账号必要人物、原版封面参考及提示词在assets内。总大小约5MB，不需要额外下载附件或LFS。许可未明的第三方ZIP/工具源码不随Skill包发布。

跨电脑：取得账号Skill仓库指定版本（或本机git bundle/发布包），安装链接、创建本机配置，按需传工程文本包和媒体。templates使用本地库或随包索引的获取依据；随包索引不表示ZIP已同步。doctor按阶段报告缺失，不阻断写稿。迁移验证目前通过隔离目录模拟，不能说成真实第二台电脑已验收。

更新：在这一份源码中修改、运行npm test与npm run validate、检查git diff和待提交文件，再提交并打新tag；不复制另一个可编辑安装副本。catalog.cjs按需从本地索引刷新，不全量下载。重要资源变更同步manifest并核对哈希。旧工程保持旧pin；本地兼容V2旧入口的提示词是镜像，维护Skill正文后按实际配置同步镜像，不再分别编辑。

发布：用户已明确选择公开仓库https://github.com/LQC1024/daoban-video。只发布本Skill的代码、规则、用户指定参考与模板索引，不上传账号凭据/本机配置/原片/成片/各期工程/依赖/旧笔记；第三方ZIP和工具源码不随包。release-check.cjs检查实际跟踪文件、总大小与禁止项。package.json的private:true仅防误发npm，不表示GitHub可见性。没有另行指定代码或图片的开源授权，不因仓库可访问就把参考人物或第三方素材说成可自由商用。
