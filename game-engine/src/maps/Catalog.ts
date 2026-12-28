import { sky } from './courses/Sky'
import type { Course } from './Course'

export const courses:Course[]=[sky()]
export const findCourse=(id:string)=>courses.find(c=>c.level.id===id)
