import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createBackTrail} from '../src/appBack.js'
test('internal back restores the preceding menu without adding restored routes again',()=>{
 const trail=createBackTrail('home');trail.visit('games');trail.visit('notes');assert.equal(trail.back(),'games');trail.visit('games');assert.equal(trail.back(),'home');trail.visit('home');assert.equal(trail.back(),null);trail.visit('settings');assert.equal(trail.back(),'home')
})
