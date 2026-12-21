import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chatDraftPayload} from '../console/web/team-chat-input.js';
import {drivePreviewAddress,driveKindLabel} from '../console/web/team-work-chat-files.js';

const doc='https://docs.google.com/document/d/AbCdEfGhIjKl/edit';
const file='https://drive.google.com/file/d/OrIgInAlFIlEId/view';
test('attached links serialize only when sending and stay deduplicated',()=>{
 assert.equal(chatDraftPayload('正文',[{url:doc},{url:file},{url:file}]),'正文\n'+doc+'\n'+file);
 assert.equal(chatDraftPayload(doc,[{url:doc}]),doc);
 assert.equal(chatDraftPayload('正文',[{url:'https://evil.example/file/a'}]),'正文');
 assert.equal(chatDraftPayload('',[{url:file}]),file);
});
test('previews only resolve supported Google link types and do not guess generic file MIME type',()=>{
 assert.equal(drivePreviewAddress({url:doc}),'https://docs.google.com/document/d/AbCdEfGhIjKl/preview');
 assert.equal(drivePreviewAddress({url:file}),'https://drive.google.com/file/d/OrIgInAlFIlEId/preview');
 assert.equal(drivePreviewAddress({url:'https://drive.google.com/drive/folders/AbCdEfGhIjKl'}),null);
 assert.equal(drivePreviewAddress({url:'https://drive.google.com.evil.example/file/d/AbCdEfGhIjKl/view'}),null);
 assert.equal(driveKindLabel('file'),'Drive 文件');
 assert.equal(driveKindLabel('spreadsheets'),'Google 表格');
});
