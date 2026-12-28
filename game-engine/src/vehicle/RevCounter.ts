// Shared arcade five-speed curve for the physical display and engine sound.
export function revCounter(speedRatio: number) {
  const position = Math.max(0,Math.min(1,speedRatio))*5
  const index = Math.min(4,Math.floor(position))
  const within = position-index
  return { gear: index+1, rpm: index===0 ? .12 + within*.88 : .36 + within*.64 }
}
