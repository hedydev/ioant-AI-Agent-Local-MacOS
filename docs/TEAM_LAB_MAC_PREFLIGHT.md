
# AI-Team-Lab：一次 Mac 真机会话预检

从已有开发 checkout 运行 `bash scripts/qa-team-lab-mac-preflight.sh --open-isolated`。单文件交付版同样使用这一个参数。只使用此前的 AI-Team-Lab 三条绑定、隔离 QA Profile 和 38479 本地端口。等待账户就绪时只在隔离 Chrome 登录。若旧进程已经占用端口，不连接、不关闭该进程，不把 token 发过去。不会联网拉 Git 或安装依赖。

预检查只允许隔离 Provider 的指定 GET 路由，逐项核对真实账号、项目成员、会话活动、注册凭证和当前入职版本。它不会打开任何生产 Chat、创建/改名 Chat、发送消息、派工或改变暂停状态。开启隔离 Chrome 时，浏览器可能正常写入自己的登录缓存；不会修改 Lab 绑定、审批或任务。Provider 服务由此命令启动的才会由它关闭。

`--local` 只读 Mac 的现有登记、注册及入职资料，不启动服务；`--result` 重看最近一次有效输出，里面没有凭据、会话 ID 或聊天正文。缺注册证明或入职过期只报告，不静默修复。

`LAB_SESSIONS_VERIFIED` 表示三条真实会话已核对且空闲，不等于运行环境或自动派单已经获准。实际发送和工作区还要单独授权，预检永远不会开启它们。
