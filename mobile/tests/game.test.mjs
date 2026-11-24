import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gameUrl,navigationTarget,EXPO_WEB_SCRIPT} from '../src/lib/game.ts';
const source=gameUrl();
test('production requires HTTPS; local HTTP is development-only',()=>{
 assert.equal(source,'https://bizim-kedimiz.onrender.com/');
 assert.throws(()=>gameUrl('http://192.168.1.2:5173'));
 assert.equal(gameUrl('http://192.168.1.2:5173',true),'http://192.168.1.2:5173/');
 assert.throws(()=>gameUrl('javascript:alert(1)',true));
 assert.throws(()=>gameUrl('https://user:password@example.com'));
});
test('game builds, Godot frames and same-origin blobs remain inside the app',()=>{
 for(const path of ['/app-build-example.html','/godot/house.html','/assets/index.js'])assert.equal(navigationTarget(new URL(path,source).href,source),'internal');
 assert.equal(navigationTarget('blob:https://bizim-kedimiz.onrender.com/id',source),'internal');
 assert.equal(navigationTarget('about:blank',source),'internal');
});
test('external pages open outside; scripts and unexpected schemes are blocked',()=>{
 for(const url of ['https://example.com','mailto:test@example.com','tel:+901234'])assert.equal(navigationTarget(url,source),'external');
 for(const url of ['javascript:alert(1)','file:///etc/passwd','intent://anything','data:text/html,test','bad-url'])assert.equal(navigationTarget(url,source),'blocked');
 assert.equal(navigationTarget('https://bizim-kedimiz.onrender.com.evil.example/',source),'external');
});
test('web adaptation script is syntactically valid',()=>{assert.doesNotThrow(()=>new Function(EXPO_WEB_SCRIPT));});
test('native inset ownership is set only on the top-level document, without duplicate styles',async()=>{
 const {runInNewContext}=await import('node:vm');let styles=0
 const document={documentElement:{dataset:{},appendChild(){styles++}},getElementById(){return styles?{}:null},createElement(){return {}},addEventListener(){}}
 const window={};window.top=window
 runInNewContext(EXPO_WEB_SCRIPT,{window,document});runInNewContext(EXPO_WEB_SCRIPT,{window,document})
 assert.equal(document.documentElement.dataset.nativeInsets,'true');assert.equal(styles,1)
 const childDocument={documentElement:{dataset:{}}}
 runInNewContext(EXPO_WEB_SCRIPT,{window:{top:{}},document:childDocument})
 assert.equal(childDocument.documentElement.dataset.nativeInsets,undefined)
});
