# Black Relay · AI Team 客户端与 ILS

Black Relay 是产品名；既有 OpenClaw AI Team 技术标识、服务及数据保持不变。产品、构建记录及安装包与 ChatDock 分开。独立 ILS 项目标识 `openclaw-ai-team`，Bundle ID `com.ioant.openclaw.aiteam`。首个构建目标为 Apple Silicon macOS 内测 DMG，客户端用 Rust/Tauri 2 完整构建，不依赖 Tauri 开发服务器。

## 源码与运行边界

- `console/` 是正式 AI Team 页面与后端，`desktop/ai-team/` 是客户端。桌面端复用同一套页面和现有本机服务，不复制业务逻辑、不启动第二个生产实例。
- 此次同步的基线是 OpenClaw `4dcb5c4adad17b092a7e1bf907d64cf9e3a554e8` 加上 ChatDock 历史部署版本 `cc952592e95d8122b41be37ffc70c6bead211e2d` 实际已上线的代码改动。原发布作业已验证本机和 Tailnet；尚未用此桌面安装包替换服务器部署方式。
- 应用连接固定的 `http://127.0.0.1:18542/autonomous`。服务未启动时显示可重试的状态页。不会创建会话、迁移数据库、安装 OpenClaw 或 ChatDock、放宽远程访问权限。别把本机生产环境的 token、catalog、数据库、日志或项目 ID 放进这个仓库/安装包。
- 服务入口仍是 `scripts/team-console.mjs`。在已有部署中由运维保留配置并启动，之后安装桌面客户端即可。新 Mac 从零初始化服务、授权 ChatDock 及复制工作数据是单独的部署流程，本内测 DMG 不含这些步骤。跨设备现有 Tailnet Web 入口不变。
- 内置页面仅允许本机 AI Team 端口；需要打开外部链接时先使用原网页/系统浏览器。

## 构建与验收

1. ILS 将独立项目关联到 `release/ai-team-desktop` 的干净检出，选 `macos-test` 构建；不改 ChatDock 项目。
2. 入口 `bash scripts/ils-build-macos.sh --test`。ILS 设置输出目录、完整 Git SHA 和可选版本/构建号。脚本不提交、安装、启动或上传，输出 DMG、SHA-256 和 `ils-result.json`。
3. 验证 ILS 下载、签名、Bundle ID、版本及 arm64；在已有服务的 Mac 上验收启动、项目选择、办公室和聊天。另验服务停止时显示重试。内部测试签名不是 Apple 公证。
4. 依据 Hero Skills 的 Tauri Launcher、代码模块化与 Apple 发布契约：代码和打包配置分离；所有正式产物走 `cargo tauri build`。

## 后续 / 等待验收

| 事项 | 当前边界与下一步 |
|---|---|
| 桌面端 | 先做可打包的 macOS 客户端；应用启动、已运行服务/未启动两种路径要分别验收。iOS 真机与 Ad Hoc OTA 仍需交付，继续使用独立 Bundle ID 与已登记设备；连接已有的 Tailscale HTTPS。安装后启动服务和 macOS 公证未交付。 |
| 独立 Provider 节点 | 尚未实现。需要稳定节点身份、健康发现、按账号/Project/会话/代次校验和独占调度，先只读再派发。不把凭证放进全局目录。 |
| Session Manager 安装包 | 与桌面客户端分开；待确认其他 Mac 的安装、配置、升级和健康检查。 |
| ChatDock Dot | 独立产品任务。Mac/iOS 曾有外部打开入口，未证明真正内嵌同一 Dot、选项、形象与状态。 |
| 员工会话 | 丢失检测与登记状态已上线；全流程自动改名、受控重新绑定/交接需各自回归，不能因一时查不到会话就重建。 |
| 附件与 QA | 图片和文件按现有授权范围；截图转发先限试点，视频暂不支持。真实用户真机与跨项目验收不能用 fixture 代替。 |
| 任务状态与恢复 | 现有查询是观察，不自动重放、恢复或解锁。受控恢复仍需逐任务明确证据。 |

桌面端与 Web 侧栏使用同款深紫、冰蓝机器人。公开代码源图：`console/web/ai-team-robot.svg`。正式网页发布与 ILS 打包分别验收。

## iPhone 和 OTA
- Bundle ID：`com.ioant.openclaw.aiteam.mobile`，与 ChatDock 无关。用户在 App 输入已有 AI Team 的 Tailscale HTTPS 地址；客户端不写死个人域名或认证信息。
- ILS 的 `ios-adhoc` 负责已登记 iPhone 的构建。需要这个 Bundle ID 对应的 Apple Team、有效描述文件和设备授权。模拟器产物不能装到真机。
- 签名 IPA 验证后，OTA 安装还需要可达、受信任的 HTTPS manifest 与 IPA。优先私有分发，未经授权不推公开 OTA 网关，也不提交 TestFlight。
- 本发版分支的服务器侧图标改动与历史部署脚本的内容同步；网页重启前先验证、保留回滚路径。

用 `python3 scripts/black-relay-private-ota.py` 从已验签结果生成私有安装页、manifest 和 IPA。在 Tailnet 的专用只读路径下提供这三个文件。不调用 ILS 的公网 OTA 同步入口，不使用 Funnel。先验证 HTTPS、下载 SHA-256 和 manifest 指向的版本，再做实体 iPhone 的安装与启动验收。

macOS 的沙盒版 Tailscale 不支持直接 Serve 文件目录。私有 OTA 因此使用 `scripts/black-relay-ota-server.py` 绑定 loopback，Tailscale 只代理独立安装路径。服务器核对代理的用户身份，仅服务安装页、manifest 和签名后的 IPA；正式 AI Team 的根路由保持不变。当前 ILS 后端对合格 IPA 会自动同步公开网关，所以私有 iOS 构建只先导出，不走 ILS 的自动发布动作。Mac 内测仍走独立 ILS 项目。旧版 ILS 不支持原地改项目显示名；保留原项目 ID/记录，构建 Profile 使用 Black Relay。

### 2026-12-21 内测回执

- 正式 Web：Black Relay 名称及机器人侧栏图标已上线，本机和 Tailnet 检查通过。
- macOS：`0.1.0 (1374)`，ILS 内测 DMG 已下载回读并匹配 SHA-256；未做实体桌面安装验收。
- iOS：`0.1.0 (1380)`，独立 App ID、arm64 真机 IPA、Ad Hoc 签名和一个已登记设备的描述文件均核验通过。私有 Tailnet 安装页、HTTPS manifest 和 IPA 的 SHA-256 均已回读；实体 iPhone 上的安装和首次连接仍待验收。这一轮还未提交 TestFlight，初次验证使用私有 OTA。

### 标准 ILS OTA 发布

按用户确认，Black Relay 0.1.0 (1380) 已加入独立 ILS 项目 openclaw-ai-team 的「iOS 发布」并同步至和其他产品相同的标准 OTA 网关。已校验 ILS 的直装链接、安装清单中的 Bundle ID 和 build，以及远端 IPA 的 SHA-256。先前的私有路线仅作兼容备用，不是日常安装入口。签名仍限原已登记 iPhone；未上传 TestFlight，实体 iPhone 安装仍待验收。
