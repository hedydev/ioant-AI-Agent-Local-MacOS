// Fixed public catalogue only. No shell, credentials, downloads or app control.
const previewHost='audio-ssl.itunes.apple.com';
function httpsUrl(value,host){
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&u.hostname===host?u.href:null;}catch{return null;}
}
export async function searchMusic(query,{fetcher=fetch}={}){
 if(typeof query!=='string'||!query.trim()||query.length>160)throw Error('music_query_required_max_160_chars');
 // Catalogue terms contain only song/artist metadata. The model appended a
 // separate "试听" intent token, which the catalogue treated as a search term.
 const searchTerm=query.trim().split(/\s+/u).filter(t=>!['试听','播放','官方试听','歌词'].includes(t)).join(' ');
 if(!searchTerm)throw Error('music_song_or_artist_required');
 const url=new URL('https://itunes.apple.com/search');
 url.search=new URLSearchParams({term:searchTerm,entity:'song',limit:'5',country:'HK'}).toString();
 const response=await fetcher(url,{signal:AbortSignal.timeout(15000),redirect:'error'});
 if(!response.ok)throw Error('music_catalog_http_'+response.status);
 // Stream bounds also apply when content-length is absent.
 const reader=response.body.getReader();const chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>262144)throw Error('music_catalog_response_too_large');chunks.push(value);}}
 finally{await reader.cancel().catch(()=>{});}
 const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 const tracks=(Array.isArray(data.results)?data.results:[]).slice(0,5).flatMap(t=>{
  const pageUrl=httpsUrl(t.trackViewUrl,'music.apple.com');
  if(!pageUrl||typeof t.trackName!=='string'||typeof t.artistName!=='string')return [];
  return [{title:t.trackName.slice(0,300),artist:t.artistName.slice(0,300),pageUrl,
   previewUrl:httpsUrl(t.previewUrl,previewHost),previewOnly:true,catalogCountry:'HK'}];
 });
 return {state:tracks.length?'found':'not_found',query,searchTerm,source:'Apple public song catalogue',tracks,
  instruction:'This is a PLAY request, not a lyrics request. Select a relevant track with previewUrl. State official preview, include its pageUrl, and attach audio by emitting MEDIA: followed by the exact previewUrl on its own line. Do not claim full-track playback or phone app control. Do not print full lyrics. If no preview is available, say so and provide a page link.'};
}
