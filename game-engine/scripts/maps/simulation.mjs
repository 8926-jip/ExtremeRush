import {bundle} from './bundle.mjs'
import {folder,store} from './browser.mjs'
const {simulate}=await bundle('simulation.ts')
const id=process.argv[2]
const runs=[]
const mixed=process.argv.includes('--mixed')
for(const hz of [60,30])for(const lane of [0,1])for(const tour of [true,false])for(const car of [0,1,2])runs.push(simulate(id,car,lane,hz,tour,mixed?1-lane:lane))
console.table(runs)
store(folder(id,mixed?'mixed':'logic'),{method:'Fixed time steps. Real VehiclePhysics.step, no renderer, input-only route follower, no warps.',runs,android:'NOT TESTED'})
if(runs.some(r=>r.result!=='PASS'))process.exitCode=1
