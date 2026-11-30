# 统一入口与状态协议

命令都从Skill根运行 `node scripts/video.cjs 命令 --config 本机配置`。Agent替用户构造参数。先resume拿revision，修改时传--expect；操作锁冲突即停止并重读，不自动抢锁。脚本锁只保护入口事务；Agent直接改稿也必须写新文件/版本，register检查哈希后保存，不多人覆盖同一文件。

- new --collection health|rebirth --title 工作标题 --key 稳定唯一ID [--number 正式期数] [--input-file 素材文件]：同key重启复用，不重建。无联网完整台账快照时不传number，生成临时目录，照常写稿。
- discover / list / resume --episode 编号或ID / status：查旧目录或恢复。旧工程先adopt --project 相对目录 --number 037 --collection health [--video 对应相对目录]，只建状态，不自动认定稿件/分镜已确认。
- stage --episode ID --stage writing|storyboard|animation|cover|editing|published --expect N：分镜须当前口播确认；动画须当前口播与分镜确认。状态published必须有实际发布证据（见publish命令），不由入口推断。
- register --episode ID --kind script|storyboard|animation|cover|cover-input --file 工程内相对文件 --version v1 --expect N：文件实际存在后登记、保存不可覆盖的哈希快照；动画可加--result实际渲染/播放检查结果，未附证据不冒称验收。
- confirm --episode ID --kind script|storyboard|cover --version v1 --evidence 用户确认的准确消息及时间 --expect N：仅用户明确确认时调用；修改文件后旧确认失效，新版本须再确认，保留原快照。登记新版本即成为当前版本，不能用旧确认放行新稿。
- note --next 下一步 [--publish-title 发布标题] --expect N：保存接续动作。publish --url 实际链接 --date 实际日期 --expect N：保存已发布证据。
- reference --id OM031 --root skill|project|templates|tools|video --path 相对位置 [--version 实测版本] [--sha256 哈希] --expect N：记录实际所用模板/关键资产。引用不自动证明许可或动态验收。人物引用用id character-51188。
- prepare-video：正式期数已核实且视频根已到本机时，创建缺失的原片/动画/导出目录，幂等且不覆盖媒体。
- doctor [--character]：只检查当前阶段；缺动画依赖不妨碍写稿。open --target project|video 打开实际存在目录，不创建空媒体目录冒充同步。
- pack --output 工程外新目录：导出工程文本、状态、版本快照与清单，排除媒体/依赖/缓存/链接。新电脑把目录放入新工程根，import --project 相对目录；按清单另传所需媒体，不把源码包当完整媒体备份。
- assign-number --number 正式编号 --expect N：联网完整台账复核后给临时ID分号；不搬目录、不重排旧期。工程/视频状态共用相同期数字段，临时目录名保留历史，之后如需重命名另行显式操作。
- upgrade --reason 原因 --expect N：明确升级规则/工具链，保存旧pin，不改确认稿。日常不自动升级。

每期保存daoban-state.json和继续制作.md；前者为机器事实，后者只作摘要。state含稳定ID、期数、工作/发布标题、合集、阶段、revision、产物版本与确认哈希、相对位置、Skill版本/commit/指纹、资源、缺口、下一步与Notion待同步状态。来源文件改动可被下一次resume即时识别，不能沿用旧确认。确认快照仍在.daoban/versions。

Skill规则快照保存在工程.daoban/skill/指纹，旧工程读自己的快照，不因安装更新切换规则。精确重跑旧实现：在Skill仓库对工程记录的commit执行git worktree add到新位置，使用该位置的入口和原本机配置；不要reset当前工作副本。非Git拷贝至少保留固定版本源码包与指纹；缺失要报告。修改后在新Skill版本实测，再显式upgrade工程。

阶段切换和文件登记不会自动写稿/制作；确认、播放结果、发布均需要真实证据。Notion失败只留pending，不丢本地状态。
