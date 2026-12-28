import * as T from 'three'

// HDR diffusion panels. The gradient across a panel reads as a highlight on curved sheet metal.
export function studioLight(renderer: T.WebGLRenderer, size = 512) {
  const pixels = new Float32Array(size * size / 2 * 4)
  const rect = (x: number, center: number, half: number, feather: number) =>
    1 - T.MathUtils.smoothstep(Math.abs(x-center), half-feather, half+feather)
  for (let j=0, i=0; j<size/2; j++) {
    const elev = Math.PI * ((j+.5)/(size/2)-.5)
    const y = Math.sin(elev)
    for (let k=0; k<size; k++) {
      const az = 2*Math.PI*((k+.5)/size-.5)
      const x = Math.cos(elev)*Math.cos(az), z = Math.cos(elev)*Math.sin(az)
      const ny = Math.max(y, .0001)
      const roof = rect(x/ny, -.55, .24, .055)*rect(z/ny, .1, 2.5, .16)
      const strip = rect(x/ny, 1.32, .14, .024) * rect(z/ny, 0, 3.1, .1)
      const rim = rect(y,.27,.08,.025) * rect(x,-.85,.31,.10)
      const horizon = rect(y,.13,.036,.015)*rect(x,.93,.47,.04)
      const edge = rect(z,.92,.2,.08)*rect(x,-.4,.18,.06)*rect(y,.21,.31,.06)
      const accent = rect(z,-.93,.15,.04)*rect(x,.28,.29,.09)*rect(y,.34,.24,.07)
      const ambient = .021 + .088 * Math.max(-y,0) + .04*Math.max(y,0)
      const white = roof*(2.1+1.5*z)+strip*4.8 + .16*rect(y,.79,.48,.19)
      const cool = rim*2.7+horizon*3.1+edge*1.8
      const warm = accent*2.9
      pixels[i++] = ambient+white+cool*.72+warm
      pixels[i++] = ambient*1.1+white+cool*.85+warm*.82
      pixels[i++] = ambient*1.32+white+cool+warm*.66
      pixels[i++] = 1
    }
  }
  const texture = new T.DataTexture(pixels, size, size/2, T.RGBAFormat, T.FloatType)
  texture.mapping = T.EquirectangularReflectionMapping
  texture.needsUpdate = true
  const pmrem = new T.PMREMGenerator(renderer)
  const env = pmrem.fromEquirectangular(texture)
  pmrem.dispose()
  texture.dispose()
  return env
}

export function contactShadow() {
  const w=256,h=512
  const data = new Uint8Array(w*h*4)
  const sq = (a:number)=>a*a
  for(let j=0;j<h;j++) for(let i=0;i<w;i++) {
    const x=Math.abs((i/w-.5)*4), z=(.5-j/h)*8
    const d = Math.pow((x/.955)**5+(z/2.07)**6,.2)
    const fall = .72*(1-T.MathUtils.smoothstep(d,.61,1.23))+.22*Math.exp(-1.24*sq(d))
    const axle = Math.min(Math.abs(z-1.613),Math.abs(z+1.311))
    const tyre = Math.exp(-sq((x-.89)/.194)-sq(axle/.213))*.96
    data[(j*w+i)*4+3]=Math.min(249,(fall + tyre)*255)
  }
  const map=new T.DataTexture(data,w,h)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  const mesh = new T.Mesh(new T.PlaneGeometry(4,8),new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,toneMapped:false
  }))
  mesh.rotation.x=-Math.PI/2
  mesh.position.y=.003
  mesh.renderOrder=1
  return mesh
}
