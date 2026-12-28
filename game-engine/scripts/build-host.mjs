// Compile a private snapshot with the locally installed HBuilderX Vue 3 CLI.
// No package submission, signing, IDE project changes or access to unpackage/.
import { strict as assert } from 'node:assert'
import { spawnSync } from 'node:child_process'
import { existsSync, cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, resolve, relative } from 'node:path'
import { createHash } from 'node:crypto'

const root=fileURLToPath(new URL('../../',import.meta.url))
const hx=process.argv[2]||process.env.HBUILDERX_HOME
assert(hx,'Specify the HBuilderX installation directory, or set HBUILDERX_HOME.')
const plugins=resolve(hx,'plugins')
const cli=join(plugins,'uniapp-cli-vite')
const bin=join(cli,'node_modules/@dcloudio/vite-plugin-uni/bin/uni.js')
const node=join(plugins,'node',process.platform==='win32'?'node.exe':'node')
assert(existsSync(node)&&existsSync(bin),'Install the HBuilderX uni-app Vue 3 compiler.')
const base=join(root,'.tmp-verify')
mkdirSync(base,{recursive:true})
const workspace=mkdtempSync(join(base,'er011-host-'))
const input=join(workspace,'input')
mkdirSync(input)
for(const name of ['hybrid','common','pages','static','main.js','App.vue','pages.json','index.html','manifest.json']){
  cpSync(join(root,name),join(input,name),{recursive:true})
}
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const meta={tests:{},androidDevice:'NOT TESTED',apk:'NOT TESTED',platforms:{}}
const report=join(workspace,'build.json')
const model=hash(join(root,'game-engine/assets/car/ER008-GT.glb'))
console.log('Workspace:',workspace)
try{
  for(const platform of ['h5','app']){
    const output=join(workspace,platform)
    const env={...process.env,UNI_INPUT_DIR:input,UNI_OUTPUT_DIR:output,UNI_CLI_CONTEXT:cli,
      UNI_HBUILDERX_PLUGINS:plugins,UNI_PLATFORM:platform,NODE_PATH:join(cli,'node_modules')}
    const run=spawnSync(node,[bin,'build','-p',platform],{cwd:cli,env,windowsHide:true,encoding:'utf8'})
    console.log(run.stdout,run.stderr)
    if(run.error) throw run.error
    assert.equal(run.status,0)
    const files=readdirSync(output,{recursive:true,withFileTypes:true}).filter(e=>e.isFile())
    const list=files.map(f=>join(f.parentPath,f.name))
    const gt=readFileSync(join(output,'hybrid/html/game/assets/carconcept-data.js'),'utf8')
    const decoded=Buffer.from(gt.split('window.__ER_GT__="')[1].split('"')[0],'base64')
    assert.equal(createHash('sha256').update(decoded).digest('hex'),model)
    let verified=0
    for(const folder of ['hybrid/html/game','static/er008','static/er011']){
      const src=join(input,folder)
      for(const f of readdirSync(src,{recursive:true,withFileTypes:true}).filter(e=>e.isFile())){
        const from=join(f.parentPath,f.name)
        const name=relative(input,from)
        assert.equal(hash(from),hash(join(output,name)),name)
        verified++
      }
    }
    const result=meta.platforms[platform]={files:list.length,bytes:list.reduce((n,f)=>n+readFileSync(f).length,0),
      verified,model,game:hash(join(output,'hybrid/html/game/assets/game.js'))}
    if(platform==='app'){
      const manifest=JSON.parse(readFileSync(join(output,'manifest.json'),'utf8'))
      result.orientations=manifest.screenOrientation
      assert(result.orientations.includes('landscape-primary')&&result.orientations.includes('landscape-secondary'))
      const js=readFileSync(join(output,'app-service.js'),'utf8')
      for(const call of ['lockOrientation','hideSystemNavigation','setFullscreen'])assert(js.includes(call))
      assert(js.includes('Darmstadt Graphics Group')&&js.includes('Apache License'))
    } else assert(existsSync(join(output,'index.html')))
    meta.tests[platform]='PASS'
  }
} catch(err) {
  meta.tests.build='FAIL'
  meta.error=err.message
  throw err
} finally {
  writeFileSync(report,JSON.stringify(meta,null,2)+'\n')
  console.log(meta)
}
console.log('Test the H5 build with node game-engine/scripts/check-ui.mjs "'+join(workspace,'h5')+'"')
