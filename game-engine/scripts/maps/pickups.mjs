import {bundle} from './bundle.mjs'
import {folder,store} from './browser.mjs'
const {verify}=await bundle('pickups.ts')
const result=verify()
store(folder('host','pickup-tests'),result)
console.log(result)
