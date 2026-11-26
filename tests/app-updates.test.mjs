import {test} from 'node:test'
import assert from 'node:assert/strict'
import {appReleaseUrl} from '../src/appUpdates.js'
test('the opened release preserves room invitations and stays off auth routes',()=>{
 assert.equal(appReleaseUrl('new','https://cat.test/app-old.html?room=ABC123TEST#notes'),'https://cat.test/app-new.html?room=ABC123TEST#notes')
 assert.equal(appReleaseUrl('new','https://cat.test/?room=ABC123TEST'),'https://cat.test/app-new.html?room=ABC123TEST')
 for(const path of ['/app-new.html','/__/auth/handler','/api/updates'])assert.equal(appReleaseUrl('new','https://cat.test'+path),null)
})
