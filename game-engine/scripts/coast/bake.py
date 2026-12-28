"""Offline, deterministic ER-008 coast texture authoring. Inputs are CC0 Poly Haven assets.
Run from the repo root: python -B game-engine/scripts/coast/bake.py <source-dir> [--fetch]
The shipped WebView never contacts Poly Haven. See docs/ASSET_LICENSES.md.
"""
from pathlib import Path
import argparse
import hashlib
import math
import random
import subprocess

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

DEST = Path(__file__).resolve().parents[2] / 'assets' / 'coast'
SOURCE = {
    'kloofendal_48d_partly_cloudy_puresky_4k.hdr': '3061c00a16ecae748e84fd6c44c04804f539c118bb66325db858bad87b11bf88',
    'aerial_asphalt_01_diff_1k.jpg': '28bfd71288b364f825e0feb750e487410422d80bf3c31d32da01cae3bf085b58',
    'aerial_asphalt_01_nor_gl_1k.jpg': '7a58cb4460f75b66359b8e19bc92585554a79c2b0009e2b9e21eccac0a58d3f6',
    'aerial_asphalt_01_rough_1k.jpg': '19ca745417e36a1cd1114411801933b3144a351d1409d0d9caa1046b9a20c0ec',
    'coast_sand_rocks_02_diff_1k.jpg': '78eae8ce6209f79417a15ba863fe828f983c22f7e63a9ee3ef504a0062a05ea9',
    'coast_sand_rocks_02_nor_gl_1k.jpg': '52776374a8f64aaa8334a87ef8484048baa6f689428a9f8b812004871417ef3e',
}


def check_inputs(root, fetch):
    root.mkdir(exist_ok=True, parents=True)
    for name, expected in SOURCE.items():
        path = root / name
        prefix = ('HDRIs/hdr/4k' if name.endswith('.hdr') else
                  'Textures/jpg/1k/' + ('aerial_asphalt_01' if name.startswith('aerial') else 'coast_sand_rocks_02'))
        if not path.exists() and fetch:
            url = f'https://dl.polyhaven.org/file/ph-assets/{prefix}/{name}'
            subprocess.run(['curl', '--fail', '-sSL', '--max-time', '180', '-A', 'ExtremeRush/0.8 (offline track development)',
                            url, '-o', str(path)], check=True)
        if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
            raise ValueError('Unexpected source file: ' + name)


def save(name, image, quality=85):
    if isinstance(image,np.ndarray):
        image = Image.fromarray(np.uint8(np.clip(image,0,255)))
    path = DEST / (name+'.webp')
    image.save(path, quality=quality, method=5, exact=True)
    print(name, image.size, path.stat().st_size)


def sky(path):
    # Radiance new RLE, RGBE
    with path.open('rb') as stream:
        while stream.readline().strip():
            pass
        ny,h,nx,w = stream.readline().split()
        assert (ny,nx)==(b'-Y', b'+X')
        w,h=int(w),int(h)
        data=np.empty((h//2+2,4,w),np.uint8)
        for row in data:
            assert stream.read(4)==bytes([2,2,w>>8,w&255])
            for line in row:
                i=0
                while i<w:
                    n=stream.read(1)[0]
                    if n>128:
                        n-=128
                        line[i:i+n]=stream.read(1)[0]
                    else:
                        line[i:i+n]=np.frombuffer(stream.read(n),np.uint8)
                    i+=n
        rgb=data[:,:3].transpose((0,2,1)).astype('f')
        return np.ldexp(rgb,data[:,3,:,None].astype('i')-136)


def bake_sky(root):
    hdr = sky(root/'kloofendal_48d_partly_cloudy_puresky_4k.hdr')[:1024]
    # Compress highlights with a soft shoulder. Keep chroma in the open sky.
    h,w = hdr.shape[:2]
    row,col=np.unravel_index(hdr.mean(axis=2).argmax(),(h,w))
    print('sun',col/w,90-row*360/w)
    v = hdr * np.array([1.38,1.42,1.30],dtype='f')
    lum=v.mean(axis=2,keepdims=True)
    v=np.maximum((v-lum)*1.36+lum,0)
    v = v / (.67+v)
    v = v**.51
    v = np.clip((v-.65)*1.24+.66,0,1)
    save('sky',v*255,91)


def road(root):
    size=1536
    rng=np.random.default_rng(8511)
    def load(suffix,w=size):
        return np.asarray(Image.open(root/f'aerial_asphalt_01_{suffix}_1k.jpg')
                          .convert('RGB').resize((w,w),Image.Resampling.LANCZOS),dtype='f')
    a=load('diff').mean(axis=-1)
    # 17.2m across, 23.5m down the road. Repeat the surveyed grain at finer scale too.
    grit=np.tile(load('diff',size//3).mean(axis=-1),(3,3))
    grit-=grit.mean()
    grit+=rng.normal(0,3,a.shape)
    base=(a-a.mean())*.84+72+grit*.42
    y,x=np.mgrid[0:size,0:size].astype('f')/size
    x=(x-.5)*17.2
    wear=np.zeros_like(x)
    for lane in [-5.175,-1.725,1.725,5.175]:
        yaw=.06*np.sin(y*2*np.pi+lane)+.025*np.sin(y*6*np.pi+lane)
        for side in [-1,1]:
            wheel=(x-lane-yaw-side*.89)
            wear+=np.exp(-(wheel/.28)**2)*(.83+.17*np.cos(y*4*np.pi+side))
    shoulder=np.clip((np.abs(x)-6.65)*1.3,0,1)
    base=base-14*wear-12*shoulder
    for seam in [-5.8,1.15,5.7]:
        base-=np.exp(-((x-seam-.008*np.sin(y*8*np.pi))/.015)**2)*17
    # Slightly chipped high-build white lines. Two periods per tile.
    mask=np.zeros_like(x)
    for lane in [-6.9,-3.45,0,3.45,6.9]:
        edge=abs(lane)>6
        m=np.abs(x-lane)<((.092 if edge else .078)+grit*.0009)
        if not edge:
            m &= ((y*2+.05)%1)<.37+grit*.00008
        mask[m]=1
    mask*=np.clip(.98+grit*.013,.2,1)
    col=base[:,:,None]*np.array([.952,.99,1.044],dtype='f')
    paint=(214+grit*.91)[:,:,None]*np.array([1,.99,.946],dtype='f')
    col+=(paint-col)*mask[:,:,None]
    save('road',col,73)
    rough=load('rough').mean(axis=-1)
    rough=194+(rough-rough.mean())*.6+grit*.57-22*wear-18*mask+12*shoulder
    save('road-r',Image.fromarray(np.uint8(np.clip(rough,108,243))).resize((512,512)),82)
    n=load('nor_gl',1024)
    n[:,:,:2]=(n[:,:,:2]-127.5)*1.8+127.5
    save('road-n',Image.fromarray(np.uint8(np.clip(n,0,255))).resize((768,768)),80)


def cliffs(root):
    a=np.asarray(Image.open(root/'coast_sand_rocks_02_diff_1k.jpg').convert('RGB'),dtype='f')
    g=a.mean(axis=-1,keepdims=True)
    # Near-neutral rock can be tinted with the large-scale slope & height field.
    save('stone', (g-79)*1.62+161+(a-g)*1.8,75)
    n=Image.open(root/'coast_sand_rocks_02_nor_gl_1k.jpg').resize((512,512),Image.Resampling.LANCZOS)
    save('stone-n',n,83)

def foliage():
    # Left half is a pinnate frond, right side is a flowering oleander and a cypress.
    rng=random.Random(8012)
    rand=rng.uniform
    ss=2
    im=Image.new('RGBA',(1024*ss,1024*ss),(33,66,39,0))
    d=ImageDraw.Draw(im)
    def poly(points,rgb):
        d.polygon([(round(x*ss),round(y*ss)) for x,y in points],
                  fill=tuple(max(0,min(int(c),255)) for c in rgb)+(255,))
    def blade(x,y,tx,ty,w,lit,col):
        dx,dy=tx-x,ty-y
        scale=w/max(.01,math.hypot(dx,dy))
        p,q=-dy*scale,dx*scale
        spine=(x+dx*.43+p*.4,y+dy*.43+q*.4)
        for s in [-1,1]:
            poly([(x,y),(spine[0]+p*s,spine[1]+q*s),
                  (x+dx*.8+p*.6*s,y+dy*.8+q*.6*s),(tx,ty),spine],
                 [v*lit*(1.07 if s<0 else .85) for v in col])
    poly([(249,1018),(264,1018),(257,25),(253,25)],(171,157,78))
    for s in [-1,1]:
        for i in range(75):
            t=(i+.4+rand(-.35,.35))/75
            y=922-852*t
            x=256+s*2
            width=(50+math.sin(math.pi*(t**.7))**.82*177)*(1-t**5)*rand(.76,1.04)
            tip=max(10,y-(45+115*t)*rand(.76,1.4))
            blade(x,y,x+width*s,tip,rand(5.2,10.4)*(1-.46*t),rand(.63,1.25)*(.72+.4*t),
                  (103+rand(-18,12),145+rand(-12,16),49))
    blade(256,135,254,6,9,1,(132,166,74))
    # Many small leaves with local clusters of sunlight, seed heads and shadows.
    def cluster(x,y,r,shade,flower,cypress):
        for _ in range(95):
            a=rand(-math.pi,math.pi)
            l=rand(0,r)
            bx,by=x+math.cos(a)*l,y+math.sin(a)*l
            ang=a*.5+rand(-1,1)
            length=rand(5,17)
            tx=bx+math.sin(ang)*length
            ty=by-math.cos(ang)*length
            if not (526<tx<1011 and (530 if cypress else 12)<ty<(1008 if cypress else 497)):
                continue
            blade(bx,by,tx,ty,rand(2.4,5.7),shade*rand(.58,1.34)*(1-(by-y)/r*.28),
                  (72,102,66) if cypress else (102,138,63))
        if flower:
            for _ in range(13):
                bx=x+rand(-14,14)
                by=y+rand(-13,9)
                for j in range(5):
                    a=j*math.pi*.4
                    blade(bx,by,bx+6*math.sin(a),by+6*math.cos(a),3,
                          rand(.64,1.25),(244,85,107))
    flowers=[]
    for i in range(192):
        a=rand(0,2*math.pi)
        r=rand(.12,1)**.5
        x=768+math.cos(a)*r*195
        y=318+math.sin(a)*r*235
        if y>448: continue
        if i%5==0:
            poly([(764,502),(772,502),(x+2,y),(x-2,y)],(57,58,30))
        flowers.append((x,y,rand(21,39),rand(.82,1.12)*(1.35-y/543),rng.random()<.31,False))
    for bunch in flowers:
        cluster(*bunch)
    poly([(761,1013),(775,1013),(768,579)],(87,65,43))
    for i in range(290):
        t=rand(.03,.98)
        q=rand(-1,1)
        x=768+q*(math.sin(math.pi*t)**.39)*t**.41*206
        y=547+409*t
        cluster(x,y,rand(9,25),rand(.76,1.24)*(1.28-.45*t-.22*q),False,True)
    im=im.resize((1024,1024),Image.Resampling.LANCZOS)
    save('botanical',im,88)


if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('source',type=Path)
    ap.add_argument('--fetch',action='store_true')
    opt=ap.parse_args()
    check_inputs(opt.source,opt.fetch)
    DEST.mkdir(parents=True,exist_ok=True)
    bake_sky(opt.source)
    road(opt.source)
    cliffs(opt.source)
    foliage()
