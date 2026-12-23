# AI-02 AppleScript 与 OpenClaw MCP 同操作实测

2026-12-24，M1 Pro 32GB，原 OpenClaw 配置不变。用户要求比较同一操作的速度、准确性和内存，不改变产品状态。命令只读，枚举 Google Chrome 主进程 PID，不读标签内容，不操作任何窗口：

```sh
/usr/bin/time -p /usr/bin/osascript -e 'tell application "System Events" to get unix id of every application process whose name is "Google Chrome"'
```

| 指标 | 直接 AppleScript | OpenClaw MCP computer_task |
|---|---:|---:|
| 冷启动首次 | 0.65 s | 本地模型未驻留 |
| 相同操作热测 | 0.30 / 0.28 / 0.30 s | 单次任务完整运行 117.885 s |
| 命令自身耗时 | 中位 0.30 s | Agent 回报 0.52 s |
| 结果 | 五个主进程 | 五个 PID 全部一致，任务结束后直接复核仍一致 |
| 模型调用 | 无 | Ollama gemma4:26b-a4b，32768 context，MLX，100% GPU；驻留 16–17 GB |
| 系统 free memory | 68% 基线 | 采样最低 12% |
| swap | 7176.81 MiB 基线 | 采样峰值 14156.44 MiB，增加约 6.8 GiB |

MCP 接受请求约 3.9 s，后续查询返回 `agent_running`，最终原 operation 回执 `returned`，CLI exit 0、native terminal receipt 成功工具 `exec`，durationMs 117885；OpenClaw 自身标记为 unverified，故独立再次运行同一条命令（0.44 s），五 PID 一致。本次只提交一个 operation，没有重复提交。没有实际浏览器 UI 改动。冷热条件明确：直接热运行中位数与未驻留 MCP 端到端时延约 393 倍；仅此单个样本，不作为所有 MCP 任务的平均时延。swap 变化为系统整体采样，包含其他进程，不能将全部内存增量归因于模型。

本次模型原本未驻留；任务回执结束、执行 runner 已退出、Ollama runner 空闲后卸载该模型，ollama ps 无驻留，free memory 恢复到 67%（随后 73%），swap 未立即清空，这是系统正常回收行为。既有 OpenClaw/Hermes 配置未改，未启动第二模型。

**结论/执行建议**：确定性本地命令（进程识别、Git/测试/状态读回执、可验证脚本）优先直接执行或固定 MCP repository_task，避免本地模型；复杂推理及真正需要浏览器/图像理解才进入 Agent，按实际能力和内存预算选择。多 Chrome 操作应按 PID 和窗口身份校验，不在用户输入时抢焦点；操作结束关闭仅本次创建的临时窗口。MCP 保留原有能力，不以模型回答替代真实回执。下一阶段应以现有 AI-01 调度协议实现路由，并与 BR-06 授权、任务持久化与结果独立核验结合。
