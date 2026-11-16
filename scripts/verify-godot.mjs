import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
const manifest=JSON.parse(await readFile('public/godot/manifest.json','utf8'))
const hash=data=>createHash('sha256').update(data).digest('hex')
for(const [file,entry] of Object.entries(manifest.files)){
 const data=await readFile('public/godot/'+file)
 if(data.length!==entry.bytes||hash(data)!==entry.sha256)throw Error('Godot çıktısı eksik/bozuk: '+file)
}
for(const [file,sha] of Object.entries(manifest.sources))if(hash(await readFile(file))!==sha)throw Error('Godot çıktısı güncel değil; node scripts/export-godot.mjs çalıştır: '+file)
for(const [file,sha] of Object.entries(manifest.integration||{}))if(hash(await readFile(file))!==sha)throw Error('Godot yerel paket listesi güncel değil: '+file)
console.log('Godot source/output integrity verified.')
