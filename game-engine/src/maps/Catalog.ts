import { sky } from './courses/Sky'
import type { Course } from './Course'

import { forge } from './courses/Forge'
export const courses:Course[]=[sky(),forge()]
export const findCourse=(id:string)=>courses.find(c=>c.level.id===id)
