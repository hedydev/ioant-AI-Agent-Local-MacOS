# BR-24 — 普通 Chrome 入职未提交恢复
CV 新项目沿用旧 Provider 无法入职。CEO 授权后新增 M1 ab 的 CV 专属普通 Chrome 创建及已创建会话的精确入职／工作聊天路由；其他项目及历史不变。旧 Provider 登录仍独立显示未就绪。
新员工的真实 Instant 会话已创建且初始 READY 已收到。正式入职说明收到 Provider 的明确 not_submitted（MODEL_PICKER_UNVERIFIED），BR 旧逻辑只会等待原回执。
员工详情新增「核对未提交并重试入职」。仅实际 Provider 原请求、账号、项目、会话、原始入职包指纹、未提交状态、无用户／助手 turn 完全核实，且员工代次和绑定未改变时可创建新操作。SQLite 原子地保留旧操作为 not_submitted 并预留新的 instruction；不同操作 ID、安全去重、不重新创建会话，不恢复未知请求，不更改员工权限或模型设置。既有入职轮询仍只核对回执。仅已有普通 Chrome 路由、授权本地操作员及确认操作可用。
隔离 16/16 定向测试通过，完整 team suite 616 项通过、2 跳过；额外截图桥接 5/5 使用既有 fixture 路径复测通过。桌面 1200 与移动 390 浏览器模拟精确操作 ID、同一代次及按钮确认。当前 CV 仍待真实恢复验收。

### Follow-up: read-only polling isolation
The CV first ordinary onboarding had a verified no-submission receipt, but the background poll repeatedly requested interactive account verification while the explicit recovery requested the same browser, causing `ACTIVATION_BUSY`. The ordinary continuation now peeks the exact immutable job receipt before activation; missing/incomplete ACK returns reconciliation-required without changing the ledger. A verified ACK still requires fresh binding and packet checks. Same project/member/generation initialization calls are serialized, with background reads yielding to a foreground operation. Explicit retry remains gated on positive exact no-submission, and no scope or account authorization is expanded. Regression: 17 targeted tests; 622 full-suite passes, 2 intentional skips, 0 failures.
