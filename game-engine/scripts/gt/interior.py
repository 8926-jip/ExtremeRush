"""ER-008 GT interior tooling. Surfaces in final metres, Z towards the driver."""
from math import pi
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from body import unit


def instrument():
    # Self-contained resting display for glTF viewers. Race data replaces it on the same UVs.
    s = 2
    image = Image.new('RGB', (768*s, 192*s), (4, 9, 15))
    draw = ImageDraw.Draw(image)
    for j in range(44):
        x = 26 + 16.4*j
        y = 28 - 10*np.sin(j*pi/43)
        color = (117, 222, 207) if j < 4 else (117, 45, 21) if j >= 35 else (38, 51, 66)
        draw.polygon([(int((x+u)*s), int((y+v)*s)) for u, v in [(4, 0), (16, 0), (12, 16), (0, 16)]], fill=color)

    def label(x, y, text, size, col=(243, 248, 255)):
        draw.text((x*s, y*s), text, col, font=ImageFont.load_default(s*size), anchor='mm', stroke_width=max(0, size//18))

    for x in [211, 557]:
        draw.line((x*s, 65*s, x*s, 163*s), fill=(52, 69, 90), width=4)
    label(94, 104, '1', 73, (255, 92, 37))
    label(155, 113, 'GEAR', 18, (169, 189, 208))
    label(358, 103, '0', 112)
    label(472, 137, 'KM/H', 22, (169, 189, 208))
    label(652, 94, 'ER 008', 30)
    label(652, 133, 'G T   /   R A C E', 16, (255, 103, 50))
    return image.resize((768, 192),Image.Resampling.LANCZOS)


def interior(car, outline):
    # A small, tiling two-scale grain for the upper dash, centre pad and hand grips.
    rng = np.random.default_rng(8)
    y, x = np.mgrid[:128, :128]
    grain = 1 + .074*rng.standard_normal(x.shape) + .031*np.cos(x*.88+y*.68)
    surface = car.texture(Image.fromarray(np.clip(grain[...,None]*[47, 50, 57],0,255).astype('uint8')))
    car.paint('Nappa', [.94, .94, .94], .025, .69, color_map=surface, both=True)
    car.paint('Satin', [.258, .284, .313], .83, .32, both=True)
    car.paint('Stitch', [.63, .086, .012], .14, .49, both=True)

    def sheet(name, material, rows, closed=False, uv=None, flip=False):
        grid = np.asarray(rows)
        h, w = grid.shape[:2]
        ids = np.arange(h*w).reshape(h,w)
        if closed:
            ids = np.column_stack((ids, ids[:,0]))
        a, b = ids[:-1,:-1].flatten(), ids[:-1,1:].flatten()
        tri = np.vstack((np.column_stack((a,b,a+w)),np.column_stack((a+w,b,b+w))))
        if flip:
            tri = tri[:,::-1]
        if uv is None and material in ('Nappa','Weave'):
            uv = (grid[:,:,:2] + grid[:,:,2:]*[.44,.8]) * (8 if material=='Nappa' else 10.5)
        car.add(name,material,grid,tri,uv=uv)

    def press(name, mat, points, transform, profile, fillet=.007, solid=True, quality=3, pitch=.12):
        # Rounded perimeter stations with a sequence of machined bevels. The last
        # ring can be left open to receive a screen, louvres or a separate insert.
        line = outline(points,fillet,quality,pitch)
        a,b = line.T
        if (a*np.roll(b,-1)-b*np.roll(a,-1)).sum()<0:
            line = line[::-1]
        mid = line.mean(0)
        rings = []
        for width, height, depth in profile:
            u,v = (mid+(line-mid)*[width,height]).T
            rings.append(transform(u,v,depth))
        if solid:
            # One interior ring avoids stretching the highlight over the flat face.
            for k in ([.935,.756,.57,.38,.19,0] if name=='Console' else [.935,0]):
                u,v = (mid+(line-mid)*[width*k,height*k]).T
                rings.append(transform(u,v,depth))
        sheet(name,mat,rings,True)

    def point(x,y,z):
        u,v,w = np.broadcast_arrays(x,y,z)
        return np.stack((u,v,w),axis=-1)

    def strip(name, mat, path, radius, axis=(0,0,1), quality=7):
        tangent = unit(np.gradient(path,axis=0))
        lateral = unit(np.cross(tangent,axis))
        normal = unit(np.cross(lateral,tangent))
        a = np.arange(quality)*2*pi/quality
        ring = lateral[:,None,:]*np.cos(a)[None,:,None]+normal[:,None,:]*np.sin(a)[None,:,None]
        sheet(name,mat,path[:,None,:]+radius*ring,True,flip=True)

    def button(name, mat, x, y, z, r, height, n=14):
        a = np.arange(n)*2*pi/n
        rings = [point(x+np.cos(a)*k*r,y+np.sin(a)*k*r,z+h*height)
                 for k,h in [(1,0),(1,.74),(.88,.98),(.74,1.),(0,1.)]]
        sheet(name,mat,rings,True)

    # Continuous dashboard, formed along the lower edge of the actual windshield.
    # A very shallow central crown clears the display and falls away towards each A pillar.
    def fascia(x,y,z):
        t = np.abs(x)/.83
        return point(x, y+.036*t*t+.012*np.cos(6.4*x),
                     -.996 + .296*t**2 + z - .21*(y-.77))

    X = np.linspace(-.837,.837,49)
    def mould(mat, profile):
        sheet('Console',mat,[fascia(X,y,z) for y,z in profile])

    mould('Nappa',[(.236,-.176),(.448,-.056),(.558,-.017),(.65,.004),(.683,.009),(.695,.006)])
    mould('Weave',[(.687,.001),(.694,.007),(.704,.009),(.79,.004),(.807,.002),(.812,-.008)])
    mould('Satin',[(.683,.005),(.685,.009),(.691,.009),(.694,.006)])
    mould('Nappa',[(.80,-.003),(.804,.009),(.814,.016),(.834,.016),(.846,.01),
                   (.854,-.006),(.858,-.026),(.859,-.078),(.853,-.171),(.835,-.294),(.808,-.395),(.764,-.477)])
    mould('Stitch',[(.789,.002),(.791,.008),(.796,.008),(.798,.002)])
    mould('Louver',[(.798,.002),(.801,.006),(.805,.003)])
    # Warm running stitch across both shoulder pads.
    for sg in (-1,1):
        for i in range(52):
            x=sg*np.array([.24+i*.0105,.247+i*.0105])
            sheet('Console','Stitch',[fascia(x,y,.01662) for y in [.824,.8257]])

    # Paired recessed vents. Follow the lateral camber rather than stamping
    # vertical rectangles over a tilted, swept surface.
    for sg in (-1,1):
        lip = np.array([(.31,.717),(.555,.712),(.607,.745),(.58,.782),(.34,.78),(.289,.75)]) * [sg,1]
        press('Console','Satin',lip,fascia,[(.99,.97,.003),(1,1,.014),(.995,.969,.017),(.95,.8,.017)],.018,False,pitch=.03)
        press('Console','Duct',lip,fascia,[(.96,.82,.017),(.936,.715,.011)],.018,True,pitch=.032)
        for i in range(3):
            y = .732+.015*i
            x = sg*np.linspace([.337,.317,.343][i],[.545,.571,.554][i],18)
            sheet('Console','Louver',[fascia(x,y-.004,.011),fascia(x,y,.021),fascia(x,y+.003,.021),fascia(x,y+.005,.011)])
        vane = np.array([(.442,.721),(.454,.721),(.476,.774),(.464,.774)])*[sg,1]
        press('Console','Satin',vane,fascia,[(1,1,.016),(1,1,.023),(.7,.91,.026)],.004)
        # Outer, rising instrument shoulders and side seals
        x = sg*np.linspace(.67,.828,19)
        sheet('Console','Nappa',[fascia(x,.685,.004),fascia(x,.658,.001),fascia(x,.607,-.014)])
        for i in range(52):
            x=sg*np.array([.24+i*.0105,.247+i*.0105])
            sheet('Console','Stitch',[fascia(x,y,.0094) for y in [.672,.6736]])

    # Visor, dark recess and a slightly curved digital display with dedicated UVs.
    def glass(x,y,d):
        return point(x,y,-.927 - (y-.818)*.275 + .176*x*x + d)
    edge = [(-.262,.775),(-.229,.714),(.229,.714),(.262,.775),(.249,.872),
            (.211,.892),(-.211,.892),(-.249,.872)]
    press('Console','Nappa',edge,glass,[(1.15,1.03,-.21),(1.14,1.06,-.098),(1.08,1.05,-.012),
                                       (1,1,.019),(.969,.91,.021),(.955,.86,.014)],.023,False,pitch=.04)
    press('Console','Duct',edge,glass,[(.957,.868,.016),(.936,.819,-.005)],.023,pitch=.04)
    frame = [(-.222,.763),(.222,.763),(.222,.876),(-.222,.876)]
    press('Console','Satin',frame,glass,[(1.01,1.03,-.004),(1.01,1.02,.007),(.988,.967,.008)],.012,False,pitch=.045)
    press('Console','Graphite',frame,glass,[(.993,.98,.008),(.987,.962,.009)],.013,True,pitch=.045)
    u,v = np.meshgrid(np.linspace(0,1,23),np.linspace(0,1,3))
    sheet('Console','Dash',glass((u-.5)*.423,.768+.103*v,.0113),uv=np.stack((u,1-v),axis=2))

    # Non-rotating carbon shift paddles and the splined boss behind the wheel.
    button('Paddles','Louver',0,0,-.17,.049,.153,24)
    for sg in (-1,1):
        pad = np.array([(.046,-.028),(.084,-.07),(.127,-.102),(.133,-.048),(.126,.055),
                        (.113,.127),(.087,.105),(.077,.026),(.05,.012)])*[sg,1]
        press('Paddles','Weave',pad,point,[(1,1,-.094),(1,1,-.082),(.97,.98,-.078)],.009)
        strip('Paddles','Satin',point(sg*np.array([.079,.088,.1,.113]),[.063,.105,.115,.111],-.077),.00135)
        for dx,dy in [(1,0)]+([(0,1)] if sg>0 else []):
            t = np.linspace(-.009,.009,5)
            strip('Paddles','Satin',point(sg*.102+t*dx,.084+t*dy,-.076),.002)

    # A flattened race wheel, including the two thumb lobes and yellow index stripe.
    # Sweep a varying elliptical grip around a smooth four-lobe outline. Sections
    # share the end position and frame to avoid breaks where trim materials meet.
    def rim(t,extra=0.):
        c,s = np.cos(t),np.sin(t)
        q = 1/(np.abs(c)**2.5+np.abs(s)**2.5)**.4
        x = .168*c*q
        y = .146*s*q*(1-.205*np.maximum(0,-s)**8-.104*np.maximum(0,s)**5)
        z = .006*c*c
        lobe = np.exp(-((s-.21)/.27)**2)*c*c
        v = np.arange(14)*2*pi/14
        r = .0165 + .006*c*c + .0035*lobe + extra
        radial = q[:,None]+0*v
        return point(x[:,None]+r[:,None]*c[:,None]*np.cos(v)*radial,
                     y[:,None]+r[:,None]*s[:,None]*np.cos(v)*radial,
                     z[:,None]+(.018+extra+.003*np.abs(c))[:,None]*np.sin(v))
    bands = [(-pi/2,'Weave',16),(-.77,'Satin',2),(-.734,'Nappa',24),(.658,'Satin',2),
             (.699,'Weave',18),(pi/2-.073,'Stitch',6),(pi/2+.073,'Weave',18),
             (pi-.699,'Satin',2),(pi-.658,'Nappa',24),(pi+.734,'Satin',2),(pi+.77,'Weave',16)]
    for i,(t,mat,count) in enumerate(bands):
        t1=bands[i+1][0] if i+1<len(bands) else pi*1.5
        sheet('Handwheel',mat,rim(np.linspace(t,t1,count+1)),True,flip=True)

    # Spokes, switch housings, rotary encoders and machined button collars.
    for sg in (-1,1):
        spoke = np.array([(.027,-.019),(.092,-.042),(.139,-.032),(.181,-.009),
                          (.173,.035),(.097,.056),(.045,.04)])*[sg,1]
        press('Handwheel','Weave',spoke,point,[(.97,.94,-.018),(1,1,-.009),(1,1,.005),
                                             (.94,.91,.015)],.014)
        trim = np.array([(.045,.031),(.101,.05),(.15,.033),(.156,.025),(.107,.041),(.052,.024)])*[sg,1]
        press('Handwheel','Satin',trim,point,[(1,1,.011),(.97,.922,.018)],.006)
        keys = np.array([(.062,-.013),(.107,-.027),(.142,-.018),(.141,.022),
                         (.103,.039),(.059,.025)])*[sg,1]
        press('Handwheel','Duct',keys,point,[(1,1,.014),(.97,.92,.022)],.012)
        for x,y,r,mat in [(.118,.013,.012,'Stitch'),(.09,.014,.009,'Louver'),(.106,-.009,.008,'Satin')]:
            button('Handwheel','Satin',sg*x,y,.021,r+.002,.003,22)
            button('Handwheel',mat,sg*x,y,.024,r,.004,22)
        for dx,dy in [(1,0)]+([(0,1)] if sg>0 else []):
            t=np.linspace(-.006,.006,4)
            strip('Handwheel','Duct',point(sg*.118+t*dx,.013+t*dy,.02825),.00094,quality=5)
        arrow = np.array([(.091,.018),(.087,.014),(.091,.01)])
        strip('Handwheel','Satin',point(sg*arrow[:,0],arrow[:,1],.0283),.00085,quality=5)
        lo = np.array([(.013,-.027),(.025,-.106),(.065,-.121),(.072,-.117),
                      (.049,-.067),(.044,-.038)])*[sg,1]
        press('Handwheel','Satin',lo,point,[(1,1,-.014),(.998,.95,.004),(.94,.9,.008)],.012)
    boss = [(-.066,.022),(-.052,.056),(.052,.056),(.066,.022),(.048,-.048),
            (.021,-.065),(-.021,-.065),(-.048,-.048)]
    press('Handwheel','Louver',boss,point,[(.9,.9,-.042),(1,1,.025),(.966,.966,.031)],.023)
    press('Handwheel','Nappa',boss,point,[(.955,.958,.031),(.91,.91,.036),(.8,.8,.039)],.023)
    for i in range(3):
        stripe = np.array([(-.006,-.012),(.001,-.012),(.012,.012),(.005,.012)])+[(i-1)*.011-.003,.008]
        press('Handwheel','Stitch' if i==2 else 'Satin',stripe,point,[(1,1,.039),(.96,.96,.0405)],.001)
