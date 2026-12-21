import {test} from 'node:test';
import assert from 'node:assert/strict';
import {localAttachmentKind,attachmentPreviewMime} from '../console/web/team-local-attachment-drafts.js';

test('file types remain distinct and unsafe media types do not render inline',()=>{
 assert.equal(localAttachmentKind({name:'screen.png',type:'image/png'}),'image');
 assert.equal(localAttachmentKind({name:'capture.mov',type:''}),'video');
 assert.equal(localAttachmentKind({name:'requirements.pdf',type:'application/pdf'}),'document');
 assert.equal(attachmentPreviewMime({name:'screen.png',type:'image/png'}),'image/png');
 assert.equal(attachmentPreviewMime({name:'graphic.svg',type:'image/svg+xml'}),'');
 assert.equal(attachmentPreviewMime({name:'geo.html',type:'text/html'}),'');
 assert.equal(attachmentPreviewMime({name:'capture.mp4',type:'video/mp4'}),'video/mp4');
});
