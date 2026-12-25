# BR-04 普通 Chrome 附件传输：证据合同与隔离测试

2026-12-25：正式旧截图请求仍然 uncertain。原请求只读核对，不重发、不解除保护、不改用另一个账号或节点。

当前普通 Chrome 员工路由是文字通道。已修复其底层对额外 payload 字段静默忽略的问题：若未来错误传入附件、附件 manifest 或其他未支持字段，在创建 lease 或查询已存在请求前明确拒绝，不把只发送文字当成附件交付。现有正常文字请求及幂等只读查询仍然可用。

独立候选 `team-ordinary-image-evidence.mjs` 是下一步单图附件接入的只读证据合同，不是当前产品的正式上传或接收 API：

- 单 PNG/JPEG，最多 1 MiB，复用既有严格 base64/文件名/MIME 验证，建立实际 SHA256 manifest、text+Instant+manifest 指纹；绑定 node / Account / Profile / Project / Chat / 收发员工代次 / request / 保留时间。
- 独立读取精确 request 的持久化提交回执，并要求已核实的真实平台 user/reply turn ID。UI chip、document_turn、模型声称看到文件、错误账户及只含文本回执一律不够。
- 只允许已配置且经授权的原文件读取实现返回同一 user turn、file ID、Profile/Project/Chat/request 的平台原文件。重新计算返回字节 SHA；不接受页面或模型提供的 URL、路径、附件数据作为读回授权。
- 启用前和每次原文件读回前后核对真实绑定和能力，撤销或代次变化立即停止；原请求 uncertain 不重发，只有上传与提交均明确未发生才可显示未提交，仍不自动重试。
- 当前普通 Chrome transport 尚无已核实的独立原文件读回能力，不注册新权限、不开放上传或回执 endpoint，不改正式配置。合成工具测试只验证合同，不代表实际云端上传已经跑通。后续寻找平台公开支持的精确原文件读取方式；若无法获取原字节须显示未核实，不能采用隐含 API 或同名 chip 代替。
- 23 项定向测试通过、62 项有关联的普通 Chrome / 截图 / Owner DM / lease 回归通过，使用本地合成 PNG、隔离内存 SQLite 及测试回执；没有发消息、打开新页面、访问真实文件或调整正式员工/旧请求。

## 09:20 路由迁移边界
审计发现旧截图传输依赖同账号/项目/成员核验，但没有显式依据当前员工的普通 Chrome / 节点选择来拒绝走旧 Provider。现将旧截图通道限定为两名成员均精确绑定、且都确属默认旧通道；即使页面暂时显示 default，普通分配/显式节点选择标志存在时也不回退。新请求在读取截图文件、保留上传记录之前拦截，异步解析后及许可的二次核验时再次检查。原回执只走其既有路径；成员迁移或授权关闭，不查询错误节点，不推进/释放未核实的请求，不重发。旧截图已确认送达状态保留，历史证据不改写。
相关隔离回归 65/65，完整 Team 618 项：616 通过、2 旧跳过、0 失败（初次缺 TEAM_SCREENSHOT_PROVIDER_BRIDGE，使用既有真实隔离测试源配置重跑）。现有本地 M1 ab / Free QA 和 i7 tiw 只读连接在线，i7 旧 Default 离线，未启动、未更新用户浏览器，正式 BR 未改变。本次仅候选拦截与证据合同，普通 Chrome 附件实际发送尚未开放。

## 09:24 共用会话写锁与图片双阶段候选
单图不能复用文字通道的终态判断。新增明确独立 `ordinary_chrome_image` 类型，仅在受信任的 explicit imageAdapter（授权、上传回执独立校验、原文件读回）配置存在时才能通过独立 reserveImage 使用。当前正式服务未配置它，普通 reserve 拒绝该类型，不创建新图片字段或赋予权限。
复用原 Provider lease 的全局 Chat ID 唯一活动写锁，绑定 sender/recipient 代次、原始 creation tuple（若有）、准确 manifest 和 payload fingerprint。持久化 reserved → upload_intent → upload_verified → submit_intent；每次阶段必须持有本进程 fresh fence，其他进程/重启后不能继续上传或提交。未提交且仍 reserved 才能取消；一旦 upload intent，未知回执保留锁。准确原件 SHA/平台消息关联且 fileId 与已核实上传文件一致才允许读回收敛。普通 CDP/文字 settle 不可解除图片锁。该合同尚无真实 browser upload/原件读回适配器，仍不注册或启用生产图片能力。
独立锁/证据 16 项通过；完整 Team 623 项，621 通过、2 既有跳过、0 失败。未调用真实云端、未更改任何正式请求或人员。

## 09:26 隔离图片编排验收
新增内部候选 `createOrdinaryImageTransferRoute`，仅受信任配置提供精确成员/权限、已核实 Git artifact、短期准备票据、图片适配器、共用租约和独立读回。按原件 manifest → 附件前置准备（不等同上传）→ 共享锁 → upload intent → 真实上传回执合同 → submit intent → 独立原件读回的顺序执行；授权、绑定、artifact/票据变化停止，未知请求只读原回执，重复 send 不查询或触发新上传/提交。未提交仅在取消无上传意图的 reserved 后显示，已提交等待回复保留占用，最终 exact bytes & fileId 与 turn 一致才收敛。不对外注册任何工具/接口或授权生产适配器。
合成图片通过真实本地 SQLite 共用锁和原件 SHA 证据 reader，成功仅一次 upload/submit；测试错准备票据/错 manifest/节点迁移/丢上传回执/丢提交回执/正常等待/同请求变更均不错误执行。22 项专项、629 项 Team（627 通过、2 既有跳过、0 失败）。全部是隔离合成传输，不声称真实普通 Chrome 文件已送达，待公开支持的实际原件读回验证。
