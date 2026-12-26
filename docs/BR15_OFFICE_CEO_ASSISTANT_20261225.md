# BR-15 小跳蛙办公室角色

2026-12-25，CEO要求游戏办公室增加与当前小跳蛙相似的青蛙角色，自主设计动作和交互。采用原生程序化形象：荧光绿圆头、眼睛凸起、黑色大眼和领结，3D低多边形与2D fallback 同义；只参考真实可见形象，不导出或提交用户私有头像。

## 页面与行为

- 全局CEO助理在休息区旁独立位置，不在普通员工、机器人、招聘、工位、派工或会议计数中注册，不改变现有项目的两项协助权限。角色可点击，在已有员工索引中也有可访问的独立入口，无额外常驻顶部UI。
- 真实受控Runner工作中采用轻微果冻缩放，等待/排队轻微脉动，近期明确报告空闲时偶尔小跳；暂停、未知、过期或仅工作报告保持静止。减弱动态效果设置下完全静止。状态点和弹框区分真实执行、最近报告、最近步骤结束和未知，不凭工作任务状态猜测真实执行。
- 点击只打开统一办公室弹框：状态、任务编号/执行步骤、最近证据、更新时间、全局CEO助理工作台入口。关闭或切换视图均不发起任何任务/消息。沿用后台已有的 owner-only `ceoRunnerStatus` 轻量4秒读取；进入场景或主动打开角色弹框时才调用既有 `ceoWorkbenchList`，只保留状态报告/时间，不保留完整任务表；页面隐藏或退出办公室时停止读取。不新增API或写权限。Runner 15 秒、人工状态报告 5 分钟的新鲜期，失败状态按未知处理。
- 共享规范按实际查阅的 Hero Skills `a322764f1731057ce039e2f14ab53a6f49514913` 的模块化、主题、Git交付与任务触发原则，UI使用现有主题和办公室弹框组件。现有工作台和员工身份保留。

## 隔离候选验收

基准 `25d2ad06b67ea4273d7bca4890d08f5a89e613c7`。新功能14项关联状态/权限/办公室测试通过；完整 `test/team-*.test.mjs test/ceo-*.test.mjs` 615 通过、2既有跳过、0失败；新增实HTTP静态资源及operator认证检查单独复测通过。真实独立Chrome无外网账号验收：1240 3D、390 3D、320/390 2D 均通过直接点击、真实等待/过期状态、工作台路由及可访问员工索引；只发送只读API。额外原黑板1240 3D及390 2D通过；原员工聊天/弹框/34个主题与视图状态在320、375、390、414、430、1240均通过，390/1240真实3D员工点击通过。实际检查桌面/手机截图，移动2D名牌避开fallback公告。未发送任何真实员工消息、未改变员工绑定、未知回执和权限。

现有Mac/iOS壳加载正式Web服务，若正式服务切换验收成功，无需为纯Web角色/状态重新签名相同客户端；实体手机安装与真实使用由设备验收另记。候选至正式之前不宣称上线。

10:45 发布策略修订：无需获取正在运行进程的完整环境变量或重启后台。复用已经上线的 CEO 工作台 UI 与办公室装饰素材模块，原后端、静态路由清单和全部授权不变；同一功能重新完整验证后可只替换静态资源、从正式HTTP读回。

10:48 静态替代候选再次验证：615项通过、2既有跳过，真实桌面/手机四组小跳蛙、两组黑板与六尺寸员工聊天/主题回归全部复测通过；实际HTTP路由使用已注册模块，后端代码和权限相对正式基线完全不变。

## 10:50 正式发布与真实只读验收

正式专用运行工作树切至 `23e9d7fa84de093cc101d2c8476a5105418b0121`；仅9个已注册静态文件变更，原实际18542/18543同一node PID 57388保持。发布前与发布后，实际HTTP `127.0.0.1:18542` 及 `https://teds-pro.tail33bbfc.ts.net:8443` 9/9资源均逐字节匹配各自准确Git源；备份保留，现有任务 ready34、创建 complete2、员工执行 settled17，工作聊天/派工/工位等状态前后完全一致，无真实员工发送或权限变更。真实现有owner API状态读取成功、未认证403。独立移动Chrome打开正式AI-Team-Lab办公室，实际3D场景、青蛙索引/弹框/工作台入口与390px适配成功，实际Runner状态显示unknown（不冒充进行中），只有7种合法只读调用、0写入。无需重打原生壳；实体iPhone可直接通过既有正式URL查看。

## 10:59 CEO实看后的第二版：完整身体与可走动角色

10:53/10:54 CEO反馈“只有头”“应该有身体、随机走动”“大小和其他员工一样，头太大”。保留荧光绿、圆眼和领结身份，取消随角色移动的底座。3D青蛙站立约0.94世界单位，与员工机器人站姿相当；头宽约0.44单位、身体、手臂、腿和脚完整，2D约38像素同员工比例。双臂和腿按步态摆动，轻微弹跳，实际工作回到自身位置拿小平板，等待回位；空闲或状态未知时有独立随机巡走、观察、休息与伸展（明确只是场景动画，不冒充真实工作）。沿3D独立中央走廊和2D保留通道移动，动态礼让附近员工，不抢工位；减弱动态效果固定。

真实浏览器 1240 3D/390 3D/320 2D/390 2D重新验证角色移动后命中点、状态未知、减弱动效位置不变化、工作台入口、旧黑板及6尺寸员工聊天和弹窗。新增确定性随机路线/回位/碰撞礼让测试；完整Team/CEO 617通过、2既有跳过、0失败。检查新截图：完整四肢、大小和普通机器人近似，大头摆件已移除，角色走动到走廊仍可点。仅静态资产改动，后台/权限不变。

11:00 第二版静态正式发布：源码 `7e6e0ebee8af40fd8c49f6be5c326a8ed73473b6` 实际本机18542与Tailnet8443前后各6/6资源逐字节匹配，原node PID57388双监听保持、任务/创建/聊天/派工/执行/工作区统计均不变。正式AI-Team-Lab独立390px Chrome真实3D场景观察青蛙实际位置发生变化、移动后点击弹框成功、实际状态unknown未伪造真实工作，0写入。现有客户端刷新即可见第二版。

## 11:09 第三版：Q版角色

CEO 反馈第二版身体比例不够协调和可爱。第三版改成圆润梨形躯干、腹部奶油绿、矮胖四肢、圆润眼球带高光、腮红与微笑；缩小领结，让表情成为视觉重点。保留约0.93世界单位的普通员工高度，2D与3D统一形象。仅修改程序化场景素材，无新增网络、依赖与授权。隔离真实Chrome验收四种尺寸/渲染组合，移动后点击、状态/权限隔离及减弱动效均通过；实看桌面和移动端截图。完整617项通过、2既有跳过、0失败。

## 11:18 第四版：同办公室员工美术的青蛙机器人

CEO 实看第三版反馈“还是不好看，怪怪的，机器人就很好”。不再使用不协调的球体动物骨架，改为基于现有 spaceRobot 与 2D person 的体块尺度、短腿短手、深色面罩、荧光像素眼与小微笑；青蛙绿装甲及头顶双蛙眼主题模块区分角色。2D 几何使用原员工像素规格，不再混用平滑椭圆；3D 使用原生 BoxGeometry 与既有机器人配色层次，站立高度约 .92 单位。动作状态、巡走路径、点击入口、真实证据与授权规则均保留。实看新桌面3D和手机2D整体风格；4组真实隔离Chrome验收通过，617完整回归通过、2既有跳过。仅变更程序化静态资源，不重启后台。

## 2026-12-26：专属办公桌与冰美式休息动作

- 为现有绿色像素青蛙机器人新增独立的专属桌、显示器、键盘、绿色桌沿和小灯。3D 使用已预留中央安全通道旁的空地（桌旁仍有通道），不占普通员工工位、不改变员工计数或场景权限；工作/等待状态回到桌边。2D 保留独立区域并增加 40px 场景高度，手机窄屏亦不挤员工工位。桌子和角色都能打开同一个既有助理状态入口；没有额外常驻顶部 UI。
- 仅在空闲场景巡走抵达咖啡休息点时随机持有冰美式像素杯（深色咖啡、冰块、杯盖/吸管），杯与手臂同步抬起；休息结束后继续走动。咖啡访问有 35–70 秒选择冷却，实际工作/等待/暂停或减弱动态效果立即停止，不修改真实工作状态、任务或时间线。工作中返回专属工位。桌与角色为原有美术体系的程序化几何，没有外部资源或依赖。
- 隔离回归：620 项通过、2 个既有跳过、0 失败；首次全量运行缺少既有截图测试的桥接环境变量，使用已存在的隔离测试模块后完整通过。真实独立无外网 Chrome：桌面1240px、手机390px 3D可点独立桌（员工槽位不变）；390px 2D 实看桌及杯、独立命中区；3D持杯近景及工作/减弱动效回归。所有测试零生产写入。实际检查截图并调整桌沿标签避免与角色名牌重叠。无后台、API、身份、工作分配、消息或权限变更。

- 正式发布：静态源码 `e1648f030990f95405e828218d963216cbb71341` 候选与 release/ai-team-desktop 同提交已从远端实读；原本机正式独立工作树切换至该SHA，18542 原监听PID保持，localhost和Tailnet五个静态资源各5/5精确哈希一致。无后台重启，刷新现有游戏办公室即可看到。

### Separate CEO assistant office extension (2026-12-26)
- Owner requested a private work space and chair, not a hallway workstation. Expand the 3D room by a 3.48 × 3.40 floor annex connected through the former front aisle; leave existing employee/meeting/lounge furniture unchanged. Cutaway side walls and a doorway, shelf, plant, desk, chair and room sign. 2D fallback reserves an additional 90px, with a dedicated room, doorway, furniture and chair, instead of an open strip. Adjust camera framing with assistant present.
- At home and stationary the frog sits at its reserved chair; visits and actual work-return cross the shared aisle/doorway without changing employee assignments, status or permissions. Coffee remains a cosmetic idle activity. The desk and actor both reuse the existing status dialog. All original owner-only read actions retained.
- Verification: 620 Team/CEO tests passed, 2 pre-existing skips; isolated Chrome desktop 1240, mobile 390 3D, 320/390 2D verified scene and desk clicks, current activity, unknown state, reduced motion, wandering, workbench route and read-only API calls. Visually inspected desktop/mobile 3D and mobile fallback; no external network or business sends.
- Formal release: c82af4685a850b00e5a053a965f3e183a36a0a55 pushed normally to dedicated feature and release/ai-team-desktop branches; both read back from GitHub. All five changed JS resources matched exact source SHA-256 at local and Tailnet endpoints (10/10); listener PID unchanged. No native app rebuild required for static assets.

### Unified floor, readable signs, and framed portrait (2026-12-26)
- The owner reviewed the dark theme screenshot. The annex now uses the existing room material factory, exact light/dark palette and a globally aligned floorboard grid; no contrasting green floor/rug. The 2D fallback preserves the original tile pattern under room walls.
- Room sign uses the native section sign and the actor keeps the native aspect-ratio label with a short readable name. The inner left wall holds an original procedural framed portrait: a generic smiling CEO beside the green frog robot. No actual portrait, identity detail, external image or network request.
- 621 Team/CEO tests passed, 2 existing skips. Separate dark desktop/light mobile 3D and dark/light 2D Chrome passes include desk/actor clicks and state/permission checks. Visually inspected the shared floor, artwork and text; original running service unaffected during testing.

### BR-16 scene state synchronization (2026-12-26)
- Root cause: the visible office polled runner state but fetched the assistant's actual reported activity only on entry and dialog open. A fresh work report was displayed as reported (correct) but treated as leisure (incorrect). Keep source/label semantics separate: the scene consumes the reported activity as a cosmetic pose only, fresh runner evidence remains authoritative, expired/unknown/terminal state returns to neutral at the desk. Only explicit idle can choose leisure; pause freezes, and reduced motion stays fixed.
- Refresh existing owner-only report projection at most every 12 seconds while visible and on return; runner polling stays every four seconds. No new API/access/worker authority. Actual deterministic tests now use the existing local supervised runner with real child process heartbeats and receipts. A manual working report is not proof of a running command.
- 622 Team/CEO tests passed, 2 existing skips; four isolated live Chrome viewport cases verified unknown stays home, idle walks, reported work becomes current without reopening, desk and actor interaction and read-only operations. Both the Chrome regression and full tests were run by the real BR-16 supervisor; observed live working heartbeat and process outcome.

### BR-17 keyboard typing (2026-12-26)
- Working regular employees and the frog now use an articulated upper arm, forearm, palm and two narrow mechanical fingers per hand, positioned against the visible keyboard. Fingers alternate low-amplitude taps; inactive/walking/talking/reception poses retain their original arms. Frog only types at its desk; waiting stops typing. Reduced motion keeps a stationary keyboard posture. 2D frog desk is adjacent to the chair, so the small arms reach horizontally without stretching above the head.
- Shared geometry/material factories and deterministic time-derived animation; no new backend or real-work claims. 623 full Team/CEO tests passed, 2 previous skips. Real isolated Chrome both 3D desktop/mobile and final 2D 320/390 smoke checks observed actual typing actors and frog typing state, waiting stop, original state navigation, and no write actions. Tests run under actual local BR17 supervisor.
- Deployment acceptance caught the new module's 404 because the running static route uses an explicit allowlist. The runtime was immediately restored to BR16 0fce527. The typing implementation was moved unchanged into the already served voxel-kit module, without widening routes or restarting. All 623 tests/2 skips and four real browser viewports passed again after module relocation.

### BR-18 separate entertainment area (2026-12-26)
- Add a 4.0 × 3.4 entertainment extension on the right of the existing lounge, with two cinema seats, an independent gaming station, couch/seat and controller. Keep the original coffee/rest lounge and work/meeting/reception areas intact. Shared original floor and palette; default camera frames both extensions. Mobile 2D shows consecutive lounge/entertainment sections with bottom safe space.
- Two original silent procedural displays: a scenic short loop with a car/moon/mountains and a pixel paddle game. Canvas textures update independently at about 7 fps only when a corresponding idle guest is seated; otherwise static. No media download, audio, external assets, or player permission. Game prop and seated leisure actions use existing employee visual lease; desk/work/conversation priority remains authoritative. A dedicated waypoint routes entry and exit around lounge furniture. Reduced motion disables visits and animation.
- 624 Team/CEO tests passed, 2 existing skips; deterministic exercise verifies distinct seats, route, idle visits, real work preemption and 2D occupancy. Actual isolated desktop/mobile 3D/2D Chrome tested both screen canvas pixel changes separately, fixed animation frame revision, existing work/assistant/desk actions. Visually inspected dark 3D and 390px 2D scroll view with extra safe area. Tests run via actual BR18 local supervisor, with no external sends or service restart during tests.

### BR-20 square office and detail navigation (2026-12-26)
- The continuous office floor and outer boundaries now form a square sized to contain the entire work, meeting, reception, assistant and entertainment layout. Fill the previously empty corner strips using the original floor material and aligned boards; retain internal room furniture and access.
- Shorten the articulated typing reach for both employee and frog robots; seat the body naturally in the existing chair, bring the keyboard into reach, and lower the elbows. Hands have restrained alternating taps rather than stretched arms. The 2D fallback uses the same shorter reach.
- Increase zoom from 2.13x to 5.5x. Mobile pinch zoom and single-finger panning while zoomed, desktop wheel zoom and right-button/Shift drag, and two-finger pan work with dynamic scene-size bounds. Keep ordinary orbit and reset. Fit the complete square initially; limit label scaling at high zoom so the detail remains visible.
- Isolated actual Chrome checks passed desktop 1240 and mobile 390 3D (including high zoom, far-corner pan, reset, and robot click to matching chat/composer), and 320/390 2D fallbacks. Inspect the original scene and close-up rather than relying solely on geometry assertions. No real message or external action was submitted.
- Final full Team/CEO regression: 625 passed, 2 pre-existing skips, zero failures. The isolated live 3D robot-to-chat test also passed at both viewport widths.

### BR-22 desk screen occupancy (2026-12-26)
- Turn actual monitor materials on only when an assigned employee or assistant is seated at their own desk. On leave, meeting, walking back or empty slots, use a dark non-emissive screen. Returning to the desk lights the screen; typing still requires real working state, so seated idle or waiting does not imply work. Entertainment screens are independent.
- 2D uses actual destination and interpolation rather than employee work status; 3D uses the desk goal and completed travel. Shared on/off materials avoid per-frame material allocation. The frog desk uses the same actual seated pose as the typing rig.
- Four actual isolated Chrome viewport checks verified screen-on when seated, screen-off when away, reduced-motion and return to desk. Rendered Canvas pixels verify both working and idle seated screens, meeting/departure/return transitions. Full regression 626 passed, 2 existing skips; no external sends or account changes. The companion clean-Mac setup checklist is in NEW_MAC_DEPLOYMENT_CHECKLIST.md; fresh-machine acceptance remains pending.
