// Local, isolated WebView exercise of the compiled H5 client. No cloud, old APK or release key.
import { strict as assert } from 'node:assert'
import { createHash, randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const here=fileURLToPath(new URL('./',import.meta.url))
const root=resolve(here,'../../../..')
assert(process.argv[2] && (process.argv[3] || process.env.HBUILDERX_HOME),
  'node game-engine/scripts/maps/android/build.mjs <host workspace> <HBuilderX>')
const host=resolve(process.argv[2])
const plugins=resolve(process.argv[3]||process.env.HBUILDERX_HOME,'plugins')
const jdk=join(plugins,'amazon-corretto/bin')
const android=join(plugins,'uts-development-android/static')
const platform=join(android,'android.jar')
const pack=join(plugins,'app-safe-pack')
const r8=join(plugins,'uniapp-runextension/utsServer_jar/r8-8.10.21.jar')
const signer=join(pack,'apksigner.jar')
const h5=join(host,'h5'),app=join(host,'app')
const report=JSON.parse(readFileSync(join(host,'build.json'),'utf8'))
const hash=f=>createHash('sha256').update(readFileSync(f)).digest('hex')
for(const [target,dir] of [['h5',h5],['app',app]]) {
  assert.equal(report.tests[target],'PASS')
  const game='hybrid/html/game/assets/game.js'
  assert.equal(report.platforms[target].game,hash(join(dir,game)))
  assert.equal(hash(join(root,game)),hash(join(dir,game)))
  for(const id of ['sky-ring','iron-inferno','coast-rush']){
    for(const ext of ['jpg','svg']){
      const file='static/er011/'+id+'.'+ext
      assert.equal(hash(join(root,file)),hash(join(dir,file)))
    }
  }
}
const work=mkdtempSync(join(root,'.tmp-verify/er011-android-'))
console.log('Workspace:',work)
const run=(cmd,args,options={})=>execFileSync(cmd,args,{
  cwd:work,windowsHide:true,encoding:'utf8',stdio:['ignore','pipe','inherit'],...options
}).trim()
const tool=(name,args,options)=>run(join(jdk,name+'.exe'),args,options)
const java=(args,options)=>tool('java',args,options)
const aapt=args=>run(join(android,'win/aapt2.exe'),args)
const align=args=>run(join(pack,'zipalign/zipalign.exe'),args)
const classes=join(work,'classes')
mkdirSync(classes)
const src=join(here,'TestActivity.java')
const apk='ExtremeRush-ER011-WebView-test.apk'
const wgt='ExtremeRush-ER011-app.wgt'
const result={kind:'Offline WebView test, HBuilderX H5 client. Separate unsigned App resource archive.',
  id:'dev.extremerush.er011.offline',created:new Date().toISOString(),game:report.platforms.h5.game,
  model:report.platforms.h5.model,tests:{},androidDevice:'NOT TESTED',artifacts:{}}
const key=join(work,'temporary-test.p12')
const signing={env:{...process.env,ER011_LOCAL_TEST:randomBytes(32).toString('hex')}}
try{
  aapt(['compile','--dir',join(here,'res'),'-o','res.zip'])
  aapt(['link','-o','base.apk','--manifest',join(here,'AndroidManifest.xml'),'-I',platform,'-A',h5,'res.zip'])
  tool('javac',['-source','8','-target','8','-encoding','UTF-8','-bootclasspath',platform,'-d',classes,src])
  const files=readdirSync(classes,{recursive:true}).filter(f=>f.endsWith('.class')).map(f=>join(classes,f))
  java(['-cp',r8,'com.android.tools.r8.D8','--min-api','24','--lib',platform,'--output',work,...files])
  tool('jar',['--update','--file','base.apk','classes.dex'])
  align(['-p','4','base.apk','aligned.apk'])
  result.tests.compile='PASS'
  tool('keytool',['-genkeypair','-keystore',key,'-storetype','PKCS12','-alias','local-test',
    '-storepass:env','ER011_LOCAL_TEST','-dname','CN=ER011 Local Test','-validity','3650','-keyalg','RSA','-keysize','2048'],signing)
  java(['-jar',signer,'sign','--ks',key,'--ks-key-alias','local-test','--ks-pass','env:ER011_LOCAL_TEST',
    '--out',apk,'aligned.apk'],signing)
  const check=java(['-jar',signer,'verify','--verbose',apk])
  result.schemes=check.split(/\r?\n/).filter(s=>s.startsWith('Verified using'))
  assert(result.schemes.some(line=>/v2 .*true/.test(line)),check)
  result.tests.signature='PASS'
  align(['-c','-p','4',apk])
  result.tests.alignment='PASS'
  const info=aapt(['dump','badging',apk]).split(/\r?\n/)
  result.manifest=info.filter(s=>/^(package:|sdkVersion|targetSdkVersion|uses-permission|launchable-activity|uses-gl-es|uses-feature: name='android.hardware.screen.landscape')/.test(s))
  assert(info.some(s=>s.includes("package: name='"+result.id+"'")))
  assert(info.some(s=>s.includes("launchable-activity: name='"+result.id+".TestActivity'")))
  assert(!info.some(s=>s.startsWith('uses-permission')))
  assert(info.includes("sdkVersion:'24'")&&info.includes("targetSdkVersion:'34'"))
  result.tests.manifest='PASS'
  tool('jar',['--create','--file',wgt,'--no-manifest','-C',app,'.'])
  for(const [file,dir,prefix] of [[apk,h5,'assets'],[wgt,app,'']]){
    const out=join(work,file+'-check')
    mkdirSync(out)
    const path=join(work,file)
    tool('jar',['--extract','--file',path],{cwd:out})
    const verified=[]
    for(const item of readdirSync(dir,{recursive:true,withFileTypes:true})){
      if(!item.isFile()||item.name==='.gitkeep')continue
      const from=join(item.parentPath,item.name)
      const name=relative(dir,from)
      assert.equal(hash(join(out,prefix,name)),hash(from),name)
      verified.push(name.split(sep).join('/'))
    }
    assert(verified.includes('hybrid/html/game/assets/game.js'))
    result.artifacts[file]={sha256:hash(path),bytes:readFileSync(path).length,verified:verified.length}
  }
  result.tests.extractedApkAndWgt='PASS'
} catch(e){
  result.tests.build='FAIL'
  throw e
} finally {
  if(existsSync(key))unlinkSync(key)
  writeFileSync(join(work,'build.json'),JSON.stringify(result,null,2)+'\n')
  console.log(result)
}
