import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,statSync,existsSync} from 'node:fs'
import {MUSIC_TRACKS,MUSIC_DUCK,musicTrackFor,musicTrackForApp,musicUrl,musicGain} from '../src/musicTracks.js'
import {DEFAULT_PREFERENCES,readPreferences} from '../src/experiencePreferences.js'

test('context selects the matching track',()=>{
 assert.equal(musicTrackFor({tab:'ev',lightingMode:'day'}),'home-day')
 assert.equal(musicTrackFor({tab:'ev',lightingMode:'sunset'}),'home-night')
 assert.equal(musicTrackFor({tab:'ev',lightingMode:'night'}),'home-night')
 assert.equal(musicTrackFor({tab:'ev',lightingMode:'day',theme:'gece'}),'home-night')
 assert.equal(musicTrackFor({tab:'oyunlar',lightingMode:'night'}),'games')
 assert.equal(musicTrackFor({tab:'ev',gameActive:true}),'games')
 // Mağaza ve menüler evin parçasını paylaşır.
 assert.equal(musicTrackFor({tab:'magaza',lightingMode:'day'}),'home-day')
 assert.equal(musicTrackFor({tab:'ayarlar',lightingMode:'night'}),'home-night')
 assert.equal(musicTrackFor(),'home-day')
})
test('automatic lighting follows Turkey time; explicit lighting wins',()=>{
 const noon=Date.UTC(2026,10,18,9),late=Date.UTC(2026,10,18,19)
 assert.equal(musicTrackForApp({tab:'ev',preferences:{lighting:'auto'},now:noon}),'home-day')
 assert.equal(musicTrackForApp({tab:'ev',preferences:{lighting:'auto'},now:late}),'home-night')
 assert.equal(musicTrackForApp({tab:'ev',preferences:{lighting:'day'},now:late}),'home-day')
 assert.equal(musicTrackForApp({tab:'ev',preferences:{lighting:'night'},now:noon}),'home-night')
})
test('format follows codec support (Safari gets AAC)',()=>{
 assert.equal(musicUrl('home-day',type=>type.includes('opus')?'probably':''),'/music/home-day.ogg')
 assert.equal(musicUrl('home-day',()=>''),'/music/home-day.m4a')
 assert.equal(musicUrl('nope'),null)
})
test('gain: silent until gesture, while hidden or disabled; ducked to 20%',()=>{
 const base={enabled:true,volume:.3,unlocked:true,hidden:false,ducked:false}
 assert.equal(musicGain(base),.3)
 assert.equal(musicGain({...base,unlocked:false}),0)
 assert.equal(musicGain({...base,hidden:true}),0)
 assert.equal(musicGain({...base,enabled:false}),0)
 assert.ok(Math.abs(musicGain({...base,ducked:true})-.3*MUSIC_DUCK)<1e-9)
 assert.equal(musicGain({...base,volume:4}),1)
 assert.equal(musicGain({...base,volume:'x'}),0)
})
test('music defaults on at a low volume, independent of interaction sounds',()=>{
 assert.equal(DEFAULT_PREFERENCES.music,true)
 assert.equal(DEFAULT_PREFERENCES.musicVolume,.3)
 assert.equal(DEFAULT_PREFERENCES.sound,false)
 const old=globalThis.localStorage
 try{
  globalThis.localStorage={getItem:()=>JSON.stringify({sound:true,volume:.5})}
  const saved=readPreferences();assert.equal(saved.music,true);assert.equal(saved.musicVolume,.3);assert.equal(saved.sound,true)
  globalThis.localStorage={getItem:()=>JSON.stringify({music:false,musicVolume:.6})}
  const off=readPreferences();assert.equal(off.music,false);assert.equal(off.musicVolume,.6)
  globalThis.localStorage={getItem:()=>{throw Error('blocked')}}
  assert.equal(readPreferences().music,true)
 }finally{globalThis.localStorage=old}
})
test('music files are small, licensed and never precached',()=>{
 const licenses=readFileSync(new URL('../public/music/LICENSES.md',import.meta.url),'utf8')
 for(const {file,title} of Object.values(MUSIC_TRACKS)){
  for(const ext of ['ogg','m4a']){const path=new URL(`../public/music/${file}.${ext}`,import.meta.url);assert.ok(existsSync(path),`${file}.${ext}`);assert.ok(statSync(path).size<=1_200_000,`${file}.${ext} ≤1.2 MB`)}
  assert.ok(licenses.includes(title),title)
 }
 const sw=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8')
 assert.ok(!sw.includes('/music'),'service worker must not precache or intercept music')
 assert.ok(!readFileSync(new URL('../index.html',import.meta.url),'utf8').includes('/music/'))
 assert.ok(!readFileSync(new URL('../src/homeFiles.js',import.meta.url),'utf8').includes('music'))
})
