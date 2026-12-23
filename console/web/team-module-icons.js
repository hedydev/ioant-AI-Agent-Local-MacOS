const iconPaths={
 secretary:'M4 18v-8a8 8 0 0 1 16 0v8M4 12H2v5h4v-5zm14 0h4v5h-4zM18 18v2h-6M10 20h2',
 office:'M3 20V6h18v14M3 12h18M8 6v14M16 12v8',
 completed:'M20 11v1a8 8 0 1 1-4.7-7.3 M8.5 11.5l3 3L21 5',clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7v5l3 2',review:'M7 4h10v16H7z M10 4h4v3h-4z M10 12h4 M10 15h4',
 talent:'M5 3h14v18H5z M9 8h6 M9 12h6 M9 16h4',projects:'M3 6h7l2 2h9v12H3z M3 10h18',
 knowledge:'M12 6 Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 leader:'M4 4h16v12H9l-5 4zM8 9h8M8 12h5',
 history:'M3 10a9 9 0 1 1 1 7M3 4v6h6M12 7v6l4 2',
 skills:'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z',
 providers:'M5 5h14v14H5zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3M9 9h6v6H9z',
 roles:'M5 3h14v18H5zM9 8h6M9 12h6M9 16h4',
 active:'M2 12h5l3-8 4 16 3-8h5',alert:'M12 3L2 21h20ZM12 9v5m0 3v.2',
 approvals:'M9 4H5v17h14V4h-4 M9 3h6v4H9z M8 14l2.5 2.5L16 11',
 'work-chat':'M3 4h18v13H9l-6 4zM7 9h10M7 12h7',
 menu:'M4 6h16M4 12h16M4 18h16',
 image:'M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 5M16 8h.1',document:'M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h6',video:'M3 6h12v12H3zM15 10l6-3v10l-6-3',
 plus:'M12 5v14M5 12h14',microphone:'M9 4a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3M9 21h6',stop:'M6 6h12v12H6z',
 send:'M12 19V5M6 11l6-6 6 6',close:'M6 6l12 12M6 18L18 6',
 refresh:'M20 10A8 8 0 1 0 19 17M20 4v6h-6',
 moon:'M21 13a9 9 0 0 1-10-10A9 9 0 1 0 21 13Z',
 sun:'M12 7a5 5 0 1 0 .01 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
 dashboard:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',overview:'M3 10l9-7 9 7v11H3z M9 21v-8h6v8',tasks:'M9 6h12 M9 12h12 M9 18h12 M3 6h2 M3 12h2 M3 18h2',people:'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M17 4a4 4 0 0 1 0 7 M20 21v-2a4 4 0 0 0-3-4',organization:'M9 3h6v6H9z M3 15h6v6H3z M15 15h6v6h-6z M12 9v3H6v3 M12 12h6v3',messages:'M3 4h18v13H9l-6 4z',settings:'M4 7h16 M4 17h16 M8 4v6 M16 14v6',permissions:'M12 3l8 4v6c0 4-8 8-8 8s-8-4-8-8V7z M9 12l2 2 4-4',runtime:'M3 12h4l3-7 4 14 3-7h4'};
export function navIcon(name){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','nav-icon');svg.setAttribute('aria-hidden','true');p.setAttribute('d',iconPaths[name]??iconPaths.dashboard);p.setAttribute('fill','none');p.setAttribute('stroke','currentColor');p.setAttribute('stroke-width','1.6');p.setAttribute('stroke-linecap','round');p.setAttribute('stroke-linejoin','round');svg.append(p);return svg;}

// A module gets one decorative glyph; its visible text remains the accessible label.
export function moduleIcon(icon,tone='accent'){
 const badge=document.createElement('span');
 badge.className='team-module-icon';
 badge.dataset.icon=icon;
 badge.dataset.iconTone=tone;
 badge.setAttribute('aria-hidden','true');
 badge.append(navIcon(icon));
 return badge;
}
export function applyModuleIcons(root=document){
 for(const title of root.querySelectorAll('[data-module-icon]')){
  if(title.firstElementChild?.classList.contains('team-module-icon'))continue;
  title.classList.add('team-module-title');
  title.prepend(moduleIcon(title.dataset.moduleIcon,title.dataset.iconTone));
 }
}

/** Uses the Project folder symbol, not unofficial, inferred custom artwork. */
export function projectIcon({linked=false}={}){
 const badge=moduleIcon('projects',linked?'accent':'neutral');
 badge.classList.add('team-project-icon');
 badge.dataset.projectBinding=linked?'chatgpt':'local';
 return badge;
}
export function projectIdentity(name,{linked=false}={}){
 const label=document.createElement('span'),text=document.createElement('span');
 label.className='team-project-identity';
 text.className='team-project-identity-text';
 text.textContent=name;
 label.append(projectIcon({linked}),text);
 return label;
}
