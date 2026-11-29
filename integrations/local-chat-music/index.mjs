import {searchMusic} from './search.mjs';
export default {
 id:'ioant-local-chat-music',name:'Local Chat Music',
 register(api){
  api.registerTool(ctx=>ctx.agentId==='local-chat'?{
   name:'music_search',label:'找歌与官方试听',
   description:'用户要放歌、听歌、点歌时优先调用。用普通中文或英文歌名/歌手搜索官方歌曲与可播放试听，不要手写网址或URL编码。不指定歌曲时可自行选择一位歌手。只提供官方试听，不是完整曲库播放器。',
   parameters:{type:'object',properties:{query:{type:'string',minLength:1,maxLength:160,description:'只填歌名或歌手，例如 光年之外 或 周杰伦 晴天；不添加试听、播放、歌词等意图词；不要URL编码'}},required:['query'],additionalProperties:false},
   async execute(_id,{query}){
    const details=await searchMusic(query);
    return {content:[{type:'text',text:JSON.stringify(details)}],details};
   }
  }:null,{name:'music_search',optional:true,workspaceAccess:false});
 }
};
