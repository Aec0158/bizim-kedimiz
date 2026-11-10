import {test} from 'node:test'
import assert from 'node:assert/strict'
import {updateTarget} from '../src/appUpdates.js'
test('updates preserve room invitations and route fragments and do not loop on current or invalid releases',()=>{
 assert.equal(updateTarget('/app-new.html','/app-old.html','https://cat.test/app-old.html?room=ABC123TEST#notes'),'https://cat.test/app-new.html?room=ABC123TEST#notes')
 for(const entry of ['/app-old.html','https://evil.test/app-new.html','//evil.test/app-new.html','/__/auth/handler',null])assert.equal(updateTarget(entry,'/app-old.html','https://cat.test/'),null)
})
