# BR-14：AI Providers 物理电脑资源
2026-12-25，CEO 要求在 AI Providers 内查看 M1 与 i7 CPU、内存、磁盘。每台电脑一张卡，多个 Chrome Profile 与旧 Provider API 不重复算。资源状态与账号/派工状态完全独立。

## 采样与安全
- scripts/team-host-metrics.mjs 使用本机 macOS 系统命令与已授权的 i7 SSH 通道。配置由机主在 team-data/host-metrics.config.json（0600）指定物理电脑；只允许 local 与固定 SSH 目标，禁止重复、任意命令、网络参数或 HTTP 入参。没有常驻模型、没有新增公网端口。
- 每分钟一轮短进程，各电脑独立采样；CPU 为两次 top 短样本最后一组的 100%-idle；内存为 vm_stat 活跃、有线、压缩页之和（非 Activity Monitor 完全相同口径）；磁盘为 df 用户数据卷容量与可用量。采样真实数值与时间，失败写 unavailable、显示 --；超过 150 秒显示过期。只传送聚合指标，不传聊天文本、进程明细、SSH 目标、认证信息或私有配置。
- 正常 Provider 健康轮询读本机私有快照，不因浏览器请求执行命令。AI Providers 页面有自动刷新时间、数值与颜色阈值；手机单列、桌面双列，不卡住聊天或游戏场景。

## 验收
- M1 与 i7 实机通过：示例实测 M1 61.1% CPU、24.2/32 GiB、磁盘 93%；Intel i7 5.5% CPU、8.6/16 GiB、磁盘 2%。这些是一次观测，不是固定配置。
- 隔离 Chromium 1200/390/320px：两台电脑只显示两张卡，自动观察新样本、不可达显示 --、真实 0% 不当未知，原 Provider 连接与重复节点状态仍正常。
- 生产发布须核对独立采样任务、真实状态页面及现有员工/回执保持。Mac/iOS 启动器没有变更，无需重新打包 OTA。

## 运维
独立用户级 launchd 定时器每 60s 调用采样脚本。改设备时仅编辑 owner-only 配置；新增物理电脑必须明确授权已有 SSH 目标，不从页面接受命令或自动扩展权限。停止指标采样不影响任何 ChatDock/BR Provider。
