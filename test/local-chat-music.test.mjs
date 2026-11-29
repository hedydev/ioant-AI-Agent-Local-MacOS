import test from 'node:test';import assert from 'node:assert/strict';
import {searchMusic} from '../integrations/local-chat-music/search.mjs';
import plugin from '../integrations/local-chat-music/index.mjs';
test('Chinese queries round-trip through encoding and only official HTTPS media survives',async()=>{
 let requested;const r=await searchMusic('周杰伦 晴天',{fetcher:async url=>{
  requested=url;return new Response(JSON.stringify({results:[
   {trackName:'晴天',artistName:'周杰伦',trackViewUrl:'https://music.apple.com/us/album/x/1?i=2',previewUrl:'https://audio-ssl.itunes.apple.com/x.m4a'},
   {trackName:'unsafe',artistName:'x',trackViewUrl:'https://attacker.example/',previewUrl:'http://127.0.0.1/x'},
   {trackName:'no preview',artistName:'x',trackViewUrl:'https://music.apple.com/us/album/x/3',previewUrl:'https://attacker.example/x.m4a'}
  ]}));}});
 assert.equal(requested.searchParams.get('term'),'周杰伦 晴天');assert.equal(requested.searchParams.get('country'),'HK');
 assert.equal(r.tracks.length,2);assert.match(r.tracks[0].previewUrl,/^https:\/\/audio-ssl/);assert.equal(r.tracks[1].previewUrl,null);
});
test('empty catalogue, source failure and oversized input stay explicit',async()=>{
 assert.equal((await searchMusic('unknown',{fetcher:async()=>new Response('{"results":[]}')})).state,'not_found');
 await assert.rejects(searchMusic('x',{fetcher:async()=>new Response('',{status:403})}),/http_403/);
 await assert.rejects(searchMusic('x',{fetcher:async()=>new Response('x'.repeat(262145))}),/too_large/);
 await assert.rejects(searchMusic(' '),/query_required/);
});
test('optional tool factory is available only to local-chat',()=>{
 let factory,options;plugin.register({registerTool:(f,o)=>{factory=f;options=o;}});
 assert.equal(factory({agentId:'other'}),null);assert.equal(factory({agentId:'local-chat'}).name,'music_search');assert.equal(options.optional,true);
});
test('playback intent words are not sent as catalogue metadata',async()=>{
 let term;const r=await searchMusic('光年之外 试听',{fetcher:async url=>{term=url.searchParams.get('term');return new Response('{"results":[]}');}});
 assert.equal(term,'光年之外');assert.equal(r.searchTerm,'光年之外');
 await assert.rejects(searchMusic('试听 播放'),/song_or_artist_required/);
});
