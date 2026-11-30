# 资源与模板

四类分开：Skill及必要自有参考；工程根；视频根；本地模板根。运行时用local.json映射，资源引用用root+相对path+id/version/hash，不能把统一路径说成已同步文件。共享依赖及工具根由doctor定位；已有工程入口优先，不重装全部依赖。

templates --query 期待（或路线/OM编号/标签）先输出最多6条摘要；template --id OM031再读一个完整记录。优先本机模板索引，库未到本机时使用catalog/openmotion.json，明确index-only。官网补充入口https://open-design.ai/zh/templates/。查看实际动态与文件后才推荐；仅视频/Motion.md是参考复刻指导，不能当工程。许可、素材、依赖、可编辑程度与运行状态逐项核实；没看动态标动态待核实。
下载保留原ZIP，先放本机模板根的原始ZIP/00_待分类；确认后分配不冲突OM编号、分类、更新当地索引。至少含id/function/tags/templateUrl/relativePath/sha256/bytes/preview/license/editable/dependencies/renderValidation。旧记录缺字段填unknown，不假装已核实。再按需运行catalog.cjs --input 当地模板索引.json刷新随Skill的获取依据/摘要；本地库可独立更新，工程reference记录实际版本与哈希。不要每期载入完整索引或全量解包。

video-shotcraft：本机tools/video-shotcraft，先读SKILL.md及选中镜头卡/准确demo。sound-skill：tools/sound-skill/sound/SKILL.md，用于按需DSP与合成，不是配乐站点清单。共用渲染入口tools/render-project.cjs及workbench/node_modules由本机映射；用户已确认的源码入口优先，未运行不能声称兼容。可选vibe-motion等仅按需定位，不将其源码整库随包。

assets/manifest.json登记PNG真实格式、尺寸和SHA-256。51188实际PNG，旧记录JPEG为元数据错误；1536×1024，3124861字节，SHA-256 a4364550b67381df166d9814efc2cda8d6bbd3e1cd6c70a654854068b4bc7087。
用户本轮明确授权将账号Skill及指定参考上传其公开仓库；这不额外授予第三方通用再分发、肖像或商用许可。模板索引保留获取依据，第三方包和工具仍受各自许可，不随Skill重新授权。
