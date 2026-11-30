# Notion目录台账与失败恢复

制作规则以本Skill为准，不再每次开工同时读取Notion和本地笔记。Notion仅按需查编号、标题、合集、阶段、相对位置及实际发布证据；口播正文默认留工程。
本次已搜索“视频”“视频目录”“台账”“倒班健康”及项目中心，未找到专用视频台账后，在原视频流程下创建「倒班健康｜视频目录台账」。数据源/数据库ID放本机配置，不是跨账号通用硬编码。

新建正式期：Agent用当前可用Notion连接器fetch配置的数据源schema；按schema查询全部期数和稳定ID，完整分页后写临时JSON {source:实际数据源URL,fetchedAt:实际查询时间,complete:true,rows:[{id,number,title,project,video}]}，用ledger-import --file导入。本地入口同时查现有工程和视频目录防冲突。缓存只有效1小时；在线查询失败/不完整，不声称已经核号，new不传number用临时唯一ID写稿。新期数通常从本地/台账最大值后续接，但不得重排旧期，账号更早完整记录缺失时注明覆盖范围。

继续已有任务不要求联网。同步：sync-payload输出最小登记内容；Agent先按稳定ID查询，存在就更新，不存在才创建。字段映射：title→工作标题，number→期数，id→选题ID，collection→合集，stage→阶段，projectRelative→工程相对位置，videoRelative→视频相对位置，stateRevision→本地修订。原合集台账选项“原倒班主合集”仅内部分类标签，不冒充抖音准确显示名。
写入成功并核对响应后sync-ack --page 实际页面ID --evidence 成功工具响应 --expect 原revision。发生网络/权限失败保留.daoban/notion-pending.json，重试前按稳定ID查，避免重复创建；台账同步不能回滚工程进度或假称已登记。

只登记实际发布链接/日期，稿件文件名不作为用户确认。不得导出浏览器Cookie；连接器/正常凭据存在Agent环境，仓库和配置不存令牌。
