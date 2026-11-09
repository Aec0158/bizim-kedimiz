import {test} from 'node:test'
import assert from 'node:assert/strict'
import {waterNeedsChanging,litterNeedsCleaning,bowlHasFood} from '../src/houseCare.js'
test('water resets at Istanbul midnight; missing care is due',()=>{
 const before=Date.parse('2026-11-10T20:59:59Z'),after=Date.parse('2026-11-10T21:00:00Z')
 assert.equal(waterNeedsChanging({at:before},before),false)
 assert.equal(waterNeedsChanging({at:before},after),true)
 assert.equal(waterNeedsChanging(undefined,after),true)
})
test('litter is due after one day; fresh food is consumed after twenty seconds',()=>{
 assert.equal(litterNeedsCleaning({at:1000},86400999),false)
 assert.equal(litterNeedsCleaning({at:1000},86401000),true)
 const pet={actions:{feed:3601000}}
 assert.equal(bowlHasFood(pet,2000),true)
 assert.equal(bowlHasFood(pet,21000),false)
 assert.equal(bowlHasFood({},1000),false)
})
