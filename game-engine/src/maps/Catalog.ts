import { sky } from './courses/Sky'
import { forge } from './courses/Forge'
import { bay } from './courses/Bay'
import type { Course } from './Course'

export const courses:Course[]=[sky(),forge(),bay()]
export const findCourse=(id:string)=>courses.find(c=>c.level.id===id)
