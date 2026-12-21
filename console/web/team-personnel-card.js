// Same visual frame; templates and active employees keep their own metadata and actions.
const make=(tag,cls,text)=>{
 const node=document.createElement(tag);
 if(cls)node.className=cls;
 if(text!==undefined&&text!==null)node.textContent=text;
 return node;
};

export function createPersonnelCard({title,subtitle,roleLabel,status,statusBadge,robot,occupation,kind}){
 const card=make('article','talent-card personnel-card');
 card.dataset.personnelKind=kind;
 const heading=make('div','personnel-card-heading'),icons=make('div','personnel-card-icons');
 const robotIcon=make('span','personnel-robot-icon'),occupationIcon=make('span','personnel-occupation-icon');
 robotIcon.title='机器人形象';robotIcon.setAttribute('aria-hidden','true');
 occupationIcon.title=roleLabel??'职业';occupationIcon.setAttribute('aria-hidden','true');
 robotIcon.append(robot);occupationIcon.append(occupation);
 icons.append(robotIcon,occupationIcon);
 const identity=make('div','personnel-card-identity');
 identity.append(make('strong',null,title),make('small',null,subtitle));
 heading.append(icons,identity);
 if(statusBadge)heading.append(statusBadge);
 else if(status)heading.append(make('span','pill personnel-card-status',status));
 const body=make('div','personnel-card-body'),actions=make('div','personnel-card-actions');
 card.append(heading,body,actions);
 return {card,body,actions};
}
