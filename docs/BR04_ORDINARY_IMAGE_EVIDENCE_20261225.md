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
