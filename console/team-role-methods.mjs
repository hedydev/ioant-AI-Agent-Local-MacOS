// BR-owned methods, separate from owner-approved project skills and tool grants.
// Only a short, static instruction can leave the selector. Never forward matches.
const method=(id,label,when,pattern,description)=>({id,label,when,pattern,description});
const methods={
 lead:[
  method('risk','风险预演','上线、迁移或权限变更',/迁移|数据丢失|上线|支付|权限|\b(migrat\w*|production|payment|permission\w*)\b/i,
   '倒推最严重的失败，给出可观测信号、预防措施和停止条件。'),
  method('design','设计分工','新界面或关键流程改版',/界面|交互|原型|视觉|高保真|\b(ui|ux|figma|prototype)\b/i,
   '有设计师时先明确关键流程和交付稿，前端按稿实现，QA 独立核对。缺岗写明。'),
  method('dependency','依赖拆解','多模块并行开发',/并行|分工|跨模块|依赖|\b(parallel|dependencies|handoff)\b/i,
   '按可验收行为拆分，标明接口、文件归属和前置依赖，避免并发写同一处。')
 ],
 developer:[
  method('debug','根因定位','异常、崩溃或性能退化',/故障|报错|失败|修复|异常|卡顿|崩溃|\b(bugs?|fix(?:es|ing)?|fail\w*|crash\w*|regression)\b/i,
   '先复现并定位首个错误边界，用最小实验排除其他原因，修后复跑原例和相关回归。'),
  method('refactor','兼容重构','迁移接口或拆分模块',/重构|拆分|迁移|\b(refactor\w*|migrat\w*)\b/i,
   '先用测试锁定旧行为，分步替换调用方，对比输出并检查剩余引用。'),
  method('ui','按稿实现','组件开发与设计还原',/界面|组件|高保真|设计稿|\b(ui|css|figma|layout)\b/i,
   '复用现有组件和设计变量，核对窄屏、焦点与异常状态，标明未实测的视图。')
 ],
 reviewer:[
  method('boundary','边界审查','权限或数据隔离变更',/权限|隔离|跨项目|越权|\b(auth\w*|permission\w*|isolation)\b/i,
   '追踪身份与授权边界，核对拒绝路径和跨项目负例，按影响排序。'),
  method('race','并发审查','重试、乱序或并发写入',/并发|重试|重连|超时|幂等|\b(race|concurren\w*|retry|timeout)\b/i,
   '推演重复提交、乱序和回执丢失，给出最短反例与对应代码位置。')
 ],
 qa:[
  method('recovery','恢复验证','断网、重连或重复操作',/断线|恢复|重试|重复|断网|超时|\b(retry|timeout|offline|reconnect\w*)\b/i,
   '独立模拟中断、重复和恢复，核对最终状态及副作用次数，保留复现步骤。'),
  method('visual','界面验收','交互或屏幕适配变更',/界面|交互|移动端|适配|设计稿|\b(ui|ux|mobile|responsive)\b/i,
   '按稿在目标尺寸走通主流程与错误恢复，核对键盘焦点、遮挡和反馈，标明设备与证据。')
 ],
 devops:[
  method('release','发布核验','部署、OTA 或回滚',/上线|部署|发布|回滚|\b(ota|deploy\w*|release|rollback)\b/i,
   '比对批准目标、制品摘要和 QA 版本，列出健康阈值与回滚点，证据缺失则停发。'),
  method('incident','故障排查','服务异常或监控告警',/故障|宕机|告警|异常|\b(outage|alert|incident)\b/i,
   '按时间线核对最近变更与指标，先只读定位影响范围，提出最小恢复方案。')
 ],
 designer:[
  method('audit','体验审查','走查现有界面',/审查|走查|评审|无障碍|可用性|\b(audit|critique|accessibility|usability)\b/i,
   '按用户路径找阻断，核对对比度、键盘焦点与误触。按影响列证据、改法和复验条件。'),
  method('responsive','多端适配','手机、平板与桌面适配',/移动端|窄屏|手机|平板|响应式|适配|\b(mobile|responsive|tablet|ios|android)\b/i,
   '明确窄屏重排、触控范围、安全区和软键盘避让，用长文案与错误状态检验。'),
  method('visual','高保真设计','新页面、品牌与组件规范',/高保真|视觉|配色|设计系统|设计稿|界面设计|页面设计|\b(ui|figma|mockup|hi-?fi|visual|tokens?)\b/i,
   '沿用品牌和组件，明确字号、色彩、间距与状态。交付关键屏及标注，缺预览时注明仅规格。'),
  method('flow','交互原型','新功能或复杂操作流程',/流程|交互|原型|引导|用户体验|\b(ux|flow|prototype|onboarding)\b/i,
   '从入口到完成逐步标明操作、反馈、撤销与错误恢复，交付可验证的流程和状态切换。')
 ],
 audio_designer:[
  method('sfx','音效设计','UI、战斗、角色和怪物音效',/音效|声效|\b(sfx|sound effects?)\b/i,
   '建立声效事件表、触发与变体；以原创素材和实际试听验收。'),
  method('music','音乐与环境','背景音乐、环境声和自适应音乐',/背景音乐|环境声|配乐|音乐|\b(music|ambience|bgm)\b/i,
   '为场景和状态设计原创主题、循环与切换，记载素材来源。'),
  method('mix','混音与集成','响度、音频性能及引擎集成',/混音|响度|音频性能|音频集成|\b(mix|loudness|audio integration)\b/i,
   '定义总线、音量、优先级及并发预算，检查削波和静音设置。')
 ],
 writer:[
  method('release','版本说明','版本更新或迁移',/发布|更新日志|版本说明|版本更新|迁移|\b(changelog|release)\b/i,
   '按版本核对变更证据，写清用户影响、迁移和限制，区分已合入与已发布。'),
  method('handoff','交接压缩','人员替换或跨会话接手',/交接|接手|交班|\b(handoff|resume)\b/i,
   '只保留目标、版本、已验证结果、未决操作编号和下一步，避免重复执行。')
 ]
};

function entries(role){
 return typeof role==='string'&&Object.hasOwn(methods,role)?methods[role]:[];
}

// A single role-local match. Title before requirements, then acceptance.
// No external calls, skill lookup, role selection or execution based on prose.
export function taskMethod(role,task,projectType='development'){
 if(projectType!=='development')return null;
 const rows=entries(role);
 if(!rows.length)return null;
 const fields=[task?.title,task?.requirements,...(Array.isArray(task?.acceptance)?task.acceptance.slice(0,30):[])];
 for(const field of fields){
  if(typeof field!=='string')continue;
  const value=field.slice(0,16000);
  const row=rows.find(({pattern})=>pattern.test(value));
  if(row)return {id:role+'.'+row.id,instruction:row.description};
 }
 return null;
}

export function roleSpecialties(role){
 return entries(role).map(({id,label,when,description})=>({id:role+'.'+id,label,when,description}));
}
