# BR-29 Leader 分工草案的明确未提交恢复

分工提交与人工审核、正式任务阶段严格区分。Provider 只有核对同请求/账号/项目/会话、submitted=false、verifiedCompletion=false、eligibleForAutomation=false、两原生消息 ID 为空且无正文的正式 not_submitted 回执时，允许关闭这一条 Lead 草案 lane；不会创建计划、释放任务或自动重发。下一次显式点击使用新操作 ID，最多三次，原回执永久保留。其他审核邀请、定稿等 lane 不改变。当前 CV 原请求 dcc949e2-3bff-4aa2-9382-8f384dc13c94 仍待正式 UI 核实，音频员工前台激活后5a31e0fb完整原生入职成功。
