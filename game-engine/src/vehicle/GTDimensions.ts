// Metres, from the review GLB. Keep this module DOM-free for VehiclePhysics and TrackModel.
export const dimensions = {
  length: 4.762, width: 2.165, height: 1.338, radius: .40128, wheelbase: 2.924955,
  // The guard and traffic volumes include the sills, excluding the mirror tips.
  collisionHalfWidth: 1.055
} as const
export const trafficClearance = {
  lateral: dimensions.collisionHalfWidth + .95,
  longitudinal: dimensions.length / 2 + 2.15
} as const
