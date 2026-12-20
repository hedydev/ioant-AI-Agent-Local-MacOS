// Descriptive specialties are not executable tools, approved skills, or grants.
export const productRole='product';
const draftRevision='ea256c4adfd3523a50101b61872a299ae403bdd6';
const specialties=[
 ['game-design','玩法策划','核心循环、玩法规则、优先级与验收条件'],
 ['narrative','剧情叙事','世界观、角色、对话及任务文本'],
 ['balance','数值平衡','参数表、难度曲线、边界与试玩调整'],
 ['level-design','关卡设计','地图布局、节奏、教学与验证点'],
 ['playtest','玩法验证','以试玩记录验证乐趣、理解度及可用性，不替代独立 QA'],
 ['interaction','交互体验','操作反馈、提示和上手引导'],
 ['content-config','内容配置','把规则、属性和关卡转成可核对的数据与配置草案']
];
export const productTalent=Object.freeze({
 role:productRole,label:'产品',english:'Product Designer',builtin:true,revision:0,icon:'skills',
 responsibilities:'执行型岗位：产出玩法规则、数值与关卡设计、配置和试玩结论。不承担产品经理的管理职责。',
 specialties:Object.freeze(specialties.map(([id,label,description])=>Object.freeze({id,label,description,
  draft:Object.freeze({id:'product-'+id,repository:'hedydev/hero-skills',revision:draftRevision,path:'skills/product-'+id+'/SKILL.md',status:'draft'})
 }))),
 skills:Object.freeze([]),requestedCapabilities:Object.freeze([]),recruitment:'consultation_only',
 readinessNote:'岗位与技能草案可咨询；项目尚未批准技能或招聘，不可招聘或入职。'
});
export function isConsultationOnlyRole(role){return role===productRole;}
export function assertRecruitableRole(role){
 if(isConsultationOnlyRole(role))throw Error('product_role_consultation_only');
}
