# Black Relay 岗位方法与设计交付

基线为 release/ai-team-desktop 的 2a12a165。面向研发项目，保持 Instant 和原有的岗位、工具授权及审批模型。使用 BR 自写短指令，不安装第三方插件，不向外部服务提交项目内容。

## 用户入口

人才中心的职业详情给出职业介绍、交付成果和每项方法的适用场景。项目员工详情中的「能力与技能」展示岗位方法、项目自定义职责、额外技能版本和当前任务的权限交集。后者取岗位请求、项目、任务、当前会话四者交集，不保证工具在线。项目技能仍然需要启用和选择，正文大小按 UTF-8 原文计算，编辑器不改动授权。产品岗位的七项咨询草案保持原状态。

新项目可选择「界面设计与开发小组」，包含技术负责人、UI/UX 设计师、开发和 QA。旧组队模板及其重试标识不变。已有团队可单独补招 UI/UX 设计师。组队只创建人员和汇报关系，后续沿用已验证的会话绑定和入职确认。

## 工作分配

| 岗位 | 按任务选择的做法 |
| --- | --- |
| 技术负责人 | 失败风险预演、设计分工、依赖拆解 |
| 开发 | 根因定位、兼容重构、按稿实现 |
| 审查 | 授权边界、并发与重试 |
| QA | 中断恢复、界面验收 |
| 运维 | 发布核验、故障排查 |
| UI/UX | 体验审查、多端适配、高保真设计、交互原型 |
| 文档 | 版本说明、交接压缩 |

任务标题、需求、验收条件依次参与本岗位关键词选择。同一字段多项命中时按表内顺序优先。每次返回零或一项静态建议，建议无法触发操作。常规派单把建议纳入上下文摘要，ChatDock 首次派单独立生成同源提示。接近原报文上限时先舍弃建议。普通聊天不走此路径。手动配置的项目技能仍按批准版本完整加载，过多配置仍可能触及原有上限。展示介绍和所有方法的列表仅供控制台使用。

## 验证和升级

固定身份 demo / m / Employee，默认岗位、空项目说明、空汇报关系、无项目技能。对七岗分别序列化 createTeamOnboarding 结果（含 digest），合计 27,782 → 20,591 字节，下降 25.9%。单独测量 buildTeamInitialMessage 模板，合计 16,598 → 6,434 字节，下降 61.2%。两个入口分开计量。不是模型延迟、推理质量、token 或 Usage 的测量。

本地 Node 24 对本轮选取的 99 个测试文件执行 267 个测试，均通过。覆盖实际 SQLite 组队、模拟 ChatDock、技能选择、上下文限额、授权交集和组件 DOM 测试。未执行生产 Chat 创建、真机或浏览器视觉验收。

保留权限策略版本 5。已确认的会话不会批量重发入职资料，新的完整指南随下一次正常入职送达。发版前先在原版本完成尚未结算的入职回执，包内容变化会改变摘要。不得重放不确定的发送。回退时同样先核对在途回执。未引入数据库迁移。

## 设计参考

- [Hero Skills](https://github.com/hedydev/hero-skills/blob/b2f1d068cb28b73e540b175257b7a97532b9fe1f/skills/operate-ai-team-roles/SKILL.md) 的职责边界和交付要求
- [Sol Pragmatic](https://github.com/Tim3208/sol-pragmatic)、[Superpowers](https://github.com/obra/superpowers)、[Matt Pocock Skills](https://github.com/mattpocock/skills) 的小步执行、根因验证与任务依赖
- [Context Engineering](https://github.com/muratcankoylan/Agent-Skills-for-Context-Engineering) 的上下文隔离和交接方法
- [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) 与 [Impeccable](https://github.com/pbakaus/impeccable) 的设计规范、体验审查和跨端适配
