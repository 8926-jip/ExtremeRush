import * as THREE from 'three'

// Local ambient occlusion at the tyres and undertray. Mounted outside the suspension
// node so it stays on the road when the body rolls. Also works with shadows disabled.
export function createGTContact() {
  const width = 192, height = 320
  const pixels = new Uint8Array(width * height)
  for (let i = 0; i < pixels.length; i++) {
    const x = Math.abs(((i % width + .5) / width - .5) * 3.9)
    const z = (Math.floor(i / width) / height - .5) * 6.7
    const body = (x / 1.16) ** 4 + ((z - .04) / 2.57) ** 6
    const wheel = Math.min(Math.abs(z - 1.613), Math.abs(z + 1.311))
    const tyre = ((x - .91) / .26) ** 2 + (wheel / .38) ** 2
    const value = .93 * Math.exp(-.78 * body) + .45 * Math.exp(-tyre)
    pixels[i] = Math.round(255 * Math.min(.99, value))
  }
  // Three's alphaMap samples the green channel, so expand the one-channel field once.
  const rgba = new Uint8Array(width * height * 4)
  pixels.forEach((a,i) => { rgba[i*4+1] = a; rgba[i*4+3] = 255 })
  const tex = new THREE.DataTexture(rgba, width, height)
  tex.magFilter = tex.minFilter = THREE.LinearFilter
  tex.needsUpdate = true
  const geometry = new THREE.PlaneGeometry(3.9, 6.7).rotateX(-Math.PI / 2)
  // Plane V increases toward -Z. Flip the local UVs to match the survey coordinates above.
  const uv = geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
  const material = new THREE.MeshBasicMaterial({
    color: 0x030509, alphaMap: tex, transparent: true, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -1
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.y = .026
  mesh.name = 'Tyre contact'
  mesh.renderOrder = -2
  return {
    mesh,
    dispose() {
      mesh.removeFromParent()
      tex.dispose()
      material.dispose()
      geometry.dispose()
    }
  }
}
