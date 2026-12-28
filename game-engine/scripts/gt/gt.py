"""Author the production-ready GT adaptation. Run with python -B scripts/gt/gt.py."""
from math import pi
import io
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from body import Car, src, read_view, hub, parts, cut, unit
from interior import instrument, interior

car = Car()


def texture_height(h, scale):
    du = np.roll(h, 1, axis=1)-np.roll(h, -1, axis=1)
    dv = np.roll(h, 1, axis=0)-np.roll(h, -1, axis=0)
    n = unit(np.stack((du*scale, dv*scale, np.ones_like(h)), axis=-1))
    return car.texture(Image.fromarray((127.5*n+127.5).round().astype('uint8')))


def palette():
    # Only the baked occlusion map survives. No donor plates, dashboard images or tyre marks.
    def image(i):
        return Image.open(io.BytesIO(read_view(src['images'][i]['bufferView'])))
    ao = car.texture(image(2).convert('L').resize((1024, 1024), Image.Resampling.LANCZOS))
    dash = car.texture(instrument())
    y, x = np.mgrid[:256, :256]
    weave = np.where(((x//8+y//8) % 4) < 2,
                     1+np.sin(x*pi/8)**2+.2*np.sin(x*pi),
                     .78+.46*np.sin(y*pi/8)**2)
    carbon = car.texture(Image.fromarray((weave[:, :, None]*[27, 30, 34]).astype('uint8')))
    y, x = np.mgrid[:256, :512]
    block = np.mod(x + abs(y-128)*.65, 128)
    stripe = (np.minimum(abs(abs(y-128)-81), abs(abs(y-128)-35)) < 5)
    channel = (block < 9) & (abs(y-128) > 52)
    grooves = texture_height((~(stripe | channel)).astype(float), 1.8)
    tyre = Image.new('L', (2048, 128), 47)
    text = ImageDraw.Draw(tyre)
    for offset in (0, 1024):
        text.text((offset+40, 40), 'EXTREME    RUSH', 110, font=ImageFont.load_default(51))
        text.text((offset+550, 50), 'ZR  22    /    98 Y       GT   COMPETITION', 92, font=ImageFont.load_default(22))
    for line in [12, 15, 112, 115]:
        text.line((0, line, 2048, line), fill=63)
    lettering = car.texture(tyre)
    p = car.paint
    p('Enamel', [1., .118, .013], .57, .305, coat=1.)
    p('Graphite', [.024, .029, .041], .48, .26, coat=.76)
    p('Weave', [.74]*3, .35, .385, color_map=carbon, coat=.26, both=True)
    p('Duct', [.003, .004, .005], .04, .87, both=True)
    p('Louver', [.031, .035, .041], .62, .39, both=True)
    p('Rubber', [.009, .012, .014], .04, .69, ao=ao, both=True)
    p('Tread', [.018, .02, .023], 0., .8, normal=grooves, both=True)
    p('Sidewall', [.74, .78, .83], .08, .64, color_map=lettering, both=True)
    p('Mirror', [.84, .88, .9], 1., .055)
    p('Glass', [.009, .023, .031], .18, .068, coat=1., alpha=.70)
    p('Optics', [.03, .055, .075], .21, .062, coat=1., alpha=.23)
    p('Alloy', [.53, .575, .63], .91, .26, both=True)
    p('Forged', [.115, .122, .14], .85, .287, coat=.54)
    p('Ceramic', [.19, .184, .17], .83, .53, both=True)
    p('Caliper', [.78, .053, .013], .31, .32, coat=.59)
    p('Leather', [.038, .046, .059], .06, .55, ao=ao, both=True)
    p('Suede', [.285, .037, .009], .11, .57, ao=ao, both=True)
    p('Dash', [.08, .08, .08], .1, .43, color_map=dash, light=(1., 1., 1., 1.35))
    car.doc['materials'][car.mats['Dash']]['emissiveTexture'] = dash
    p('Headlight', [.82, .92, 1.], .2, .18, light=(.62, .84, 1., 3.6), both=True)
    p('Running', [.88, .96, 1.], .17, .24, light=(.65, .84, 1., 1.7), both=True)
    p('Brake', [.52, .001, .004], .24, .22, light=(1., .002, .004, 2.7), both=True)
    p('Ruby', [.19, .0005, .002], .34, .23, coat=.47, both=True)
    p('Indicator', [.65, .086, .002], .24, .3, coat=.6, both=True)
    plate = Image.new('RGB', (1024, 256), (16, 19, 24))
    ink = ImageDraw.Draw(plate)
    ink.rounded_rectangle((7, 7, 1016, 249), radius=24, outline=(91, 97, 103), width=6)
    for x in (36, 987):
        for y in (36, 220):
            ink.ellipse((x-9, y-9, x+9, y+9), fill=(106, 111, 120))
    ink.text((496, 117), 'ER  008', (235, 237, 241), font=ImageFont.load_default(184),
             anchor='mm', stroke_width=6)
    ink.text((505, 215), 'E X T R E M E    R U S H', (241, 111, 38),
             font=ImageFont.load_default(26), anchor='mm')
    p('Plate', [1., 1., 1.], .19, .46, color_map=car.texture(plate), both=True)


def outline(poly, radius=.024, quality=4, pitch=.055):
    """Fillet each design station, then resample long edges for curved panels."""
    poly = np.array(poly, float)
    rounded = []
    for i, q in enumerate(poly):
        a, b = poly[i-1]-q, poly[(i+1) % len(poly)]-q
        def tangent(d):
            return q + unit(d) * min(np.linalg.norm(d)*.36, radius)
        for t in np.linspace(0, 1, quality+1):
            rounded.append((1-t)**2*tangent(a)+2*t*(1-t)*q+t*t*tangent(b))
    dense = []
    for a, b in zip(rounded, rounded[1:]+rounded[:1]):
        dense.extend(np.linspace(a, b, int(np.linalg.norm(b-a)/pitch)+1, endpoint=False))
    return np.array(dense)


def skin(name, mat, grid, wrap=False, reverse=False, uv=None):
    points = np.asarray(grid)
    rows, cols = points.shape[:2]
    idx = np.arange(rows*cols).reshape(rows, cols)
    if wrap:
        idx = np.column_stack((idx, idx[:, 0]))
    a, b = idx[:-1, :-1].ravel(), idx[:-1, 1:].ravel()
    f = np.vstack((np.column_stack((a, b, a+cols)), np.column_stack((a+cols, b, b+cols))))
    if reverse:
        f = f[:, ::-1]
    car.add(name, mat, points, f, uv=uv)


def panel(name, mat, boundary, profiles, position, cap=False, reverse=False):
    # profiles are (scale along u, scale along v, depth) in panel coordinates
    center = boundary.mean(0)
    loops = []
    for su, sv, depth in profiles:
        u, v = (center+(boundary-center)*[su, sv]).T
        loops.append(position(u, v, depth))
    if cap:
        for t in (.78, .53, .27, 0.):
            u, v = (center+(boundary-center)*[su*t, sv*t]).T
            loops.append(position(u, v, depth))
    skin(name, mat, loops, True, reverse)


def closed_strip(name, mat, strip):
    skin(name, mat, strip, True, True)
    for end, flip in ((strip[0], False), (strip[-1], True)):
        skin(name, mat, [end, np.broadcast_to(end.mean(0), end.shape)], True, flip)


def blade(name, mat, path, width, height, axis=(0, 0, 1), segments=8):
    path = np.array(path, float)
    a = unit(np.gradient(path, axis=0))
    b = unit(np.cross(a, axis))
    c = unit(np.cross(b, a))
    t = np.arange(segments)*2*pi/segments
    w = (np.broadcast_to(width, (len(path),))*.5)[:, None, None]
    h = (np.broadcast_to(height, (len(path),))*.5)[:, None, None]
    strip = path[:, None, :] + b[:, None, :]*w*np.cos(t)[None, :, None] + c[:, None, :]*h*np.sin(t)[None, :, None]
    closed_strip(name, mat, strip)


# Front radiator, brake ducts, under-deck exhaust grille. Convex cuts continue behind
# the painted skin. The visible rolled rims and recessed walls are separate lofts.
RAD = [(-.518, .201), (.518, .201), (.439, .391), (.325, .415),
       (-.325, .415), (-.439, .391)]
INTAKE = [(.588, .198), (.897, .21), (.942, .345), (.9, .49), (.534, .453), (.505, .411)]
REAR = [(-.87, .424), (-.7, .385), (.7, .385), (.87, .424), (.968, .7),
        (.94, .755), (-.94, .755), (-.968, .7)]
PORTS = [(RAD, -1), (INTAKE, -1), (np.array(INTAKE)*[-1, 1], -1), (REAR, 1)]
GILL = np.array([(.649, -1.872), (.794, -1.94), (.91, -1.52), (.781, -1.48)])
SCOOP = np.array([(-.087, .248), (.405, .211), (.628, .374), (.607, .427), (.308, .356)])


def side_cuts(pts, tri):
    # Transform the clipping plane for the fender vents and door recesses.
    for sg in (-1, 1):
        if (pts[:, 0]*sg).max() < .56:
            continue
        for contour, axes, depth, sign in [(GILL*[sg, 1], [0, 2, 1], .671, 1),
                                           (SCOOP, [1, 0, 2], .91, sg)]:
            if not len(tri):
                break
            pts[:, :3] = pts[:, axes]
            tri = cut(pts, tri, contour, sign, depth)
            pts[:, :3] = pts[:, axes]
    return tri


def donor():
    for name, w, material, tri, att in parts():
        if name in ('BodyWindshieldWipers', 'License Plate', 'Engine', 'Axles') or material in (18, 19):
            continue
        group = 'Body'
        mat = {0: 'Duct', 1: 'Glass', 2: 'Rubber', 3: 'Leather', 4: 'Leather', 5: 'Louver',
               6: 'Suede', 7: 'Leather', 8: 'Dash', 10: 'Graphite', 11: 'Enamel', 12: 'Indicator',
               13: 'Brake', 14: 'Running', 15: 'Mirror', 16: 'Caliper', 17: 'Ceramic',
               20: 'Alloy', 21: 'Forged', 28: 'Leather'}[material]
        pos, n = att['POSITION'], att['NORMAL']
        uv1 = att.get('TEXCOORD_1', np.zeros((len(pos), 2)))
        if w:
            group = ('Fixed' if material == 16 else 'Roll') + w[5:]
            if material in (16, 17):
                pos[:, 0] += np.sign(hub(w)[0])*1.014 - np.mean([pos[:, 0].min(), pos[:, 0].max()])
                # Index the four calipers towards the cockpit, irrespective of donor wheel pose.
                if material == 16:
                    y, z = (pos[:, 1:]-hub(w)[1:]).mean(0)
                    t = (.14 if 'Front' in w else pi-.14)-np.arctan2(z, y)
                    rot = np.array([[np.cos(t), np.sin(t)], [-np.sin(t), np.cos(t)]])
                    pos[:, 1:] = (pos[:, 1:]-hub(w)[1:]) @ rot + hub(w)[1:]
                    n[:, 1:] = n[:, 1:] @ rot
        elif name.startswith('Interior'):
            if name.startswith(('InteriorDash', 'InteriorSteeringWheel')) or name in (
                    'InteriorSteeringDash', 'InteriorSteeringEmblem', 'InteriorSteeringCylinder'):
                continue
            group = 'Cabin'
            # Set the hidden door liners just inside the skin. On the source body the gap at
            # the front arch is under 4 mm, smaller than the simplification error on the cabin.
            pos[:, 0] -= np.sign(pos[:, 0]) * np.clip((np.abs(pos[:, 0])-.8)*.064, 0., .017)
        elif material == 1:
            group = 'Canopy'
        elif material in (12, 13, 14):
            group = 'Light'
        elif material in (0, 2, 10, 11):
            pts = np.column_stack((pos, n, uv1))
            for port, side in PORTS:
                tri = cut(pts, tri, port, side)
            tri = side_cuts(pts, tri)
            pos, n, uv1 = pts[:, :3], pts[:, 3:6], pts[:, 6:]
            # Keep the actual painted bumper shells addressable in the glTF.
            centers = pos[tri].mean(1)
            front = (centers[:, 1] < -1.89) & (centers[:, 2] < .54)
            rear = (centers[:, 1] > 1.68) & (centers[:, 2] < .79)
            for mask, label in ((front, 'FasciaFront'), (rear, 'FasciaRear')):
                car.add(label, mat, pos, tri[mask], n, uv1=uv1)
            tri = tri[~front & ~rear]
        car.add(group, mat, pos, tri, n, att.get('TEXCOORD_0'), uv1)


def tyres():
    for axle in ['Front', 'Rear']:
        for sign in (1, -1):
            suffix = axle+('L' if sign == 1 else 'R')
            group = 'Roll'+suffix
            center = hub('Wheel'+suffix)
            def turn(section, mat, repeats=1, resolution=96):
                th = np.linspace(0, 2*pi, resolution+1)
                circle = np.array([th*0, np.cos(th), np.sin(th)]).T
                grid, uv = [], []
                for v, (x, radius) in enumerate(section):
                    grid.append(center+[sign*x, 0., 0.]+radius*circle)
                    u_coord = th*repeats/(2*pi)
                    v_coord = th*0+v/(len(section)-1)
                    if mat == 'Sidewall':
                        u_coord = .47-sign*u_coord
                        v_coord = 1-v_coord
                    uv.append(np.column_stack((u_coord, v_coord)))
                skin(group, mat, grid, reverse=sign < 0, uv=uv)
            turn([(.126, .286), (.138, .3), (.142, .313), (.143, .326), (.143, .34),
                  (.14, .354), (.135, .368), (.126, .378), (.114, .382)], 'Sidewall')
            turn([(.114, .382), (.098, .384), (-.098, .384), (-.114, .382)], 'Tread', 13)
            turn([(-.114, .382), (-.137, .36), (-.14, .32), (-.13, .29)], 'Tread', 13, 64)
            turn([(.124, .29), (.14, .296), (.14, .302), (.13, .306)], 'Alloy')
            # Concentric stepped centre lock and a machined outer ring.
            turn([(.117, .046), (.15, .042), (.152, .037), (.151, .026)], 'Alloy', resolution=36)
            turn([(.146, .035), (.156, .032), (.16, .028), (.16, .001)], 'Louver', resolution=12)
            turn([(.159, .023), (.161, .022), (.161, .019)], 'Caliper', resolution=24)
            # Chamfered cross drillings on the rotating brake rotors.
            theta = np.arange(8)*pi/4
            for r, count in [(.185, 32), (.161, 24)]:
                for angle in np.arange(count)*2*pi/count + r*6:
                    x = 1.03*sign
                    y, z = center[1:] + r*np.array([np.cos(angle), np.sin(angle)])
                    ring = np.array([theta*0+x, y+.0058*np.cos(theta), z+.0058*np.sin(theta)]).T
                    skin(group, 'Duct', [ring, np.broadcast_to([x, y, z], ring.shape)], True)


def fascia(x, z, offset, side):
    # Longitudinal sections measured on the hood and tail of the donor (left/right mirrored).
    r = abs(x)
    if side < 0:
        curve = np.interp(z, [.14, .2, .25, .32, .40, .48, .54, .60, .67, .75],
                         [2.33, 2.354, 2.371, 2.393, 2.411, 2.399, 2.354, 2.292, 2.194, 2.024])
        crown = np.interp(r, [0, .22, .42, .55, .65, .75, .85, .9, .95, 1.02, 1.07],
                          [0, .005, .023, .052, .086, .133, .205, .267, .341, .435, .49])
        y = curve - crown*(1.-np.clip((.32-z)*1.65, 0., .26))
    else:
        curve = np.interp(z, [.12, .28, .4, .54, .60, .67, .75, .85, .91],
                         [1.87, 1.905, 1.933, 1.942, 1.936, 1.926, 1.904, 1.843, 1.784])
        y = curve-(.097*r**2+.033*r**4)*(1.+np.clip((z-.5)*1.4, 0., .7))
    return np.stack((x, side*(y+offset), z), axis=-1)


def grilles():
    for poly, side in PORTS:
        line = outline(poly, radius=.041)
        under = side > 0
        center = abs(line[:, 0].mean()) < .25
        name = 'FasciaRear' if under else 'FasciaFront'
        def prof(x, z, d):
            return fascia(x, z, d, side)
        lip = 1.033 if center else 1.11
        panel(name, 'Weave', line, [(lip, 1.11, -.069), (lip, 1.11, .018),
                                     (lip-.012, 1.08, .038), (.98, .935, .043), (.97, .89, .028)], prof)
        panel(name, 'Duct', line, [(.97, .89, .029), (.91, .77, -.081), (.9, .75, -.107)], prof, cap=True)
        # Recessed honeycomb. Each cell has a physical rim. No alpha cards across the intakes.
        if center:
            w, h = (.897, .123) if under else (.441, .070)
            r = .023 if under else .020
            cz = .566 if under else .306
            angles = np.linspace(0, 2*pi, 7)[:-1]
            for j in range(-6, 7):
                z = j*1.5*r
                if abs(z)+.7*r > h:
                    continue
                for i in range(-26, 27):
                    x = (i+j%2*.5)*np.sqrt(3)*r
                    if abs(x) > w + (.32*z if under else -.42*z)-.034:
                        continue
                    def cell(f, d):
                        return prof(x+np.sin(angles)*r*f, z+cz+np.cos(angles)*r*f, d)
                    skin(name, 'Louver', [cell(1, -.043), cell(.79, -.041), cell(.77, -.061)], True)
        else:
            sg = np.sign(line[:, 0].mean())
            for j in range(3):
                xx = np.linspace(.606-.019*j, .873+.014*j, 10)
                zz = np.linspace(.257, .274, 10)+j*.068
                skin(name, 'Louver', [prof(xx*sg, zz-.007, -.065), prof(xx*sg, zz, .016),
                                      prof(xx*sg, zz+.008, .016), prof(xx*sg, zz+.028, -.061)])
    # Splitter and upswept side fences follow the outline of the nose.
    half = [[0., -2.506], [.39, -2.485], [.558, -2.44], [.622, -2.45], [.86, -2.358],
            [1.055, -2.115], [1.114, -1.928], [1.086, -1.899]]
    plan = np.array(half+[[1.03, -1.9]])
    # Sweeping a profile instead of triangulating a concave fan avoids protruding triangles.
    strip = []
    for u in np.linspace(-1., 1., 93):
        x = 1.115*u
        tip = abs(u)**14
        y = np.interp(abs(x), plan[:-2, 0], plan[:-2, 1])
        z = .082+.039*abs(u)**3
        strip.append([(x, y+.019, z), (x, y, z+.012), (x, y, z+.033), (x, y+.015, z+.046),
                      (x, y+.033, z+.049+.093*tip), (x, -1.896, z+.059+.089*tip),
                      (x, -1.896, z+.003)])
    closed_strip('Splitter', 'Weave', np.asarray(strip))
    for x in [-.535, .535]:
        wedge = outline([(-2.44, .117), (-2.41, .178), (-2.32, .274), (-2.24, .138)], .012)
        panel('Splitter', 'Duct', wedge, [(1., 1., -.025), (1., 1., .025)],
              lambda y, z, d: np.stack((y*0+x+d, y, z), axis=-1), True)
    for sg in [1, -1]:
        for j in range(2):
            u = np.linspace(0., 1., 17)
            x = .872+.174*u+.016*j
            z = .194+.075*j+.114*u**1.55
            def canard(d, h):
                return fascia(x*sg, z+h, d, -1)
            closed_strip('Splitter', 'Weave', np.stack([canard(-.052, .012),
                         canard(.067*np.sin(u*pi)**.55+.019, 0.), canard(.067*np.sin(u*pi)**.55+.021, -.011),
                         canard(-.052, -.025)], axis=1))
        # Progressive rocker flare with a rising vertical rear spat.
        t = np.linspace(0., 1., 37)
        y = -1.058+1.936*t
        rise = .018*(2*t-1)**2+.175*t**12
        closed_strip('Sill', 'Weave', np.stack([np.stack(((x-.021*np.sin(t*pi))*sg, y, z+rise*c), axis=-1)
                               for x, z, c in [(.974, .196, .98), (1.1, .162, 1.), (1.16, .129, .86),
                                          (1.16, .105, .4), (1.052, .092, .075), (.86, .099, .1)]], axis=1))
        blade('Sill', 'Louver', np.stack(((1.161-.021*np.sin(t*pi))*sg, y, .122+rise*.65), axis=-1),
              .006, .008)
    for x in [-.83, -.56, -.36, -.16, .16, .36, .56, .83]:
        line = outline([(1.36, .092), (1.78, .082), (2.017-.092*x*x, .119),
                        (1.979-.089*x*x, .293), (1.667, .214)], .026)
        def strake(y, z, d):
            return np.stack((x*(1+.3*(y-1.6))+d, y, z), axis=-1)
        panel('Diffuser', 'Weave', line, [(1., 1., -.009), (1., 1., .009)], strake, True)
        panel('Diffuser', 'Weave', line, [(1., 1., -.009)], strake, True)
    x = np.linspace(-1.03, 1.03, 33)
    closed_strip('Diffuser', 'Weave', np.stack([np.stack((x, y-.139*x*x, z-.072*x*x), axis=-1)
                              for y, z in [(1.28, .17), (1.58, .165), (1.883, .229), (1.997, .267),
                                           (1.994, .31), (1.91, .389), (1.77, .41)]], axis=1))


def lamps():
    for sg in [1, -1]:
        # Projectors sit below the original running light. The lens curves over the bezel.
        contour = outline([(.422, .595), (.535, .543), (.811, .545), (.864, .611), (.812, .625),
                           (.617, .607)], .027, pitch=.017)
        def lamp(x, z, d):
            return fascia(sg*x, z, d, -1)
        panel('Projector', 'Graphite', contour, [(1., 1., -.061), (1., 1., .035),
              (.987, .92, .047), (.95, .79, .049)], lamp, cap=True, reverse=sg < 0)
        panel('Projector', 'Optics', contour, [(.99, .94, .041), (.958, .85, .073)],
              lamp, cap=True, reverse=sg < 0)
        for x0 in [.589, .663, .737, .801]:
            u = np.linspace(-1., 1., 11)
            z = .571+.027*(x0-.58)+.014*u
            x = x0+u*.022
            skin('Projector', 'Alloy', [lamp(x, z-.013, .048), lamp(x, z-.013, .061),
                                        lamp(x, z+.014, .062), lamp(x, z+.014, .044)])
            skin('Projector', 'Headlight', [lamp(x, z-.007, .062), lamp(x, z+.009, .063)])
        u = np.linspace(0., 1., 24)
        blade('Projector', 'Running', lamp(.466+.354*u, .594+.015*u**2, .062),
              .009, .009*np.sin(pi*u)**.3)
        # Two thin continuous tail signatures with dark-red bezels and separate stop emitters.
        x = .09+.782*u
        for j in range(2):
            z = .676+.036*u**2 - j*(.071-.017*u)
            taper = np.maximum(.08, np.minimum(1., np.sin(u*pi)*3)**.45)
            x2 = x - (.06-.04*j)*(1-u)**2 - .037*j*u**4
            blade('Tail', 'Ruby', fascia(sg*x2, z, .002, 1), .098*taper, .056*taper, segments=10)
            blade('Tail', 'Brake', fascia(sg*x2, z+.006, .054*taper, 1), .011*taper, .017*taper, segments=6)
            blade('Tail', 'Ruby', fascia(sg*x2, z-.012, .048*taper, 1), .008*taper, .007*taper, segments=5)
        for j in range(6):
            x1 = np.linspace(.667+.028*j, .686+.028*j, 4)
            blade('Tail', 'Brake', fascia(sg*x1, np.linspace(.486, .56, 4)+j*.004, .006, 1), .02, .012)
        # Twin ceramic-lined titanium exhaust outlets with rolled rims.
        for xc in (.466, .613):
            edge = outline([(xc-.066, .285), (xc-.046, .398), (xc+.077, .398), (xc+.052, .285)], .037)
            def pipe(x, z, d):
                return np.stack((x*sg, d-.087*x*x+.18*(z-.34), z), axis=-1)
            panel('Exhaust', 'Alloy', edge, [(1., 1., 1.88), (1., 1., 2.048), (.97, .95, 2.058),
                                          (.84, .82, 2.056), (.82, .79, 2.044)], pipe)
            panel('Exhaust', 'Duct', edge, [(.82, .79, 2.046), (.78, .76, 2.004)], pipe, True)


def details():
    for sg in (-1, 1):
        def fender(x, y, d):
            height = np.interp(y, [-1.95, -1.88, -1.82, -1.76, -1.7, -1.64, -1.58, -1.52, -1.46],
                               [.782, .806, .821, .833, .842, .848, .853, .857, .86])
            return np.stack((x*sg, y, height+d-.48*(x-.77)**2), axis=-1)
        line = outline(GILL, .022)
        panel('Extractor', 'Weave', line, [(1.16, 1.08, -.034), (1.16, 1.08, .008),
              (1.1, 1.06, .013), (.98, .937, .012), (.93, .91, .004)], fender)
        panel('Extractor', 'Duct', line, [(.93, .91, .004), (.87, .89, -.044)], fender, True)
        for j in range(5):
            u = .121+j*.183
            a = GILL[0]*(1-u)+GILL[-1]*u
            b = GILL[1]*(1-u)+GILL[2]*u
            x, y = np.linspace(a, b, 7).T
            skin('Extractor', 'Louver', [fender(x, y-.029, -.014), fender(x, y+.003, .017),
                                         fender(x, y+.01, .017), fender(x, y+.013, .009)])
        def door(y, z, d):
            surface = np.interp(z, [.14, .22, .3, .36, .42, .48], [1.074, 1.051, 1.045, 1.067, 1.087, 1.105])
            return np.stack((sg*(surface-.035*(y-.3)+d*(.72+.92*y)), y, z), axis=-1)
        line = outline(SCOOP, .033)
        panel('Intake', 'Weave', line, [(1.107, 1.19, -.054), (1.107, 1.19, .009),
              (1.04, 1.1, .039), (.937, .84, .042), (.89, .81, .03)], door)
        panel('Intake', 'Duct', line, [(.89, .81, .03), (.78, .68, -.035)], door, True)
        for j in range(3):
            y = np.linspace(.273, .387, 7)+.074*j
            z = np.linspace(.235, .339, 7)+.023*j
            skin('Intake', 'Louver', [door(y-.032, z, -.018), door(y, z, .028),
                                      door(y+.009, z, .029), door(y+.026, z, -.024)])
    # A small recessed enamel marque on the nose. Three milled slashes repeat on the deck.
    def nose(x, z, d):
        return fascia(x, z, d, -1)
    crest = outline([(-.069, .565), (-.048, .516), (0, .494), (.048, .516), (.069, .565)], .011)
    panel('Insignia', 'Alloy', crest, [(1., 1., -.012), (1., 1., .013), (.9, .85, .016)], nose, True)
    panel('Insignia', 'Duct', crest, [(.883, .84, .018)], nose, True)
    for k in (-1, 0, 1):
        x = k*.022
        glyph = outline([(x-.014, .522), (x, .522), (x+.019, .55), (x+.005, .55)], .002, quality=1)
        panel('Insignia', 'Alloy' if k != 1 else 'Caliper', glyph, [(1., 1., .021)], nose, True)
    for k in (-1, 0, 1):
        x = k*.055
        glyph = outline([(x-.033, .812), (x-.003, .812), (x+.033, .858), (x+.003, .858)], .004)
        panel('Insignia', 'Alloy', glyph, [(1., 1., -.02), (1., 1., .018)],
              lambda x, z, d: fascia(x, z, d, 1), True)
    # Shallow plate plinth is mounted on the actual rear grille, with upright independent UVs.
    ticket = outline([(-.24, .407), (.24, .407), (.24, .53), (-.24, .53)], .021)
    panel('Register', 'Louver', ticket, [(1.05, 1.11, 1.841), (1.05, 1.11, 1.984), (1., 1., 1.99)],
          lambda x, z, d: np.stack((x, x*0+d, z), axis=-1), True)
    pts = np.array([[.233, 1.992, .526], [-.233, 1.992, .526], [.233, 1.992, .415], [-.233, 1.992, .415]])
    car.add('Register', 'Plate', pts, [[0, 2, 1], [1, 2, 3]], uv=[[0, 0], [1, 0], [0, 1], [1, 1]])


def wing():
    # Inverted cambered section with a kicked trailing edge and swept planform.
    profile = outline([(1.446, 1.12), (1.48, 1.141), (1.742, 1.164), (1.837, 1.189),
                       (1.842, 1.171), (1.785, 1.14), (1.583, 1.096), (1.502, 1.096)], .02, pitch=.06)
    grid = []
    for x in np.linspace(-1.087, 1.087, 41):
        y, z = profile.T
        grid.append(np.stack((y*0+x, y+.14*x*x, z+.046*x*x), axis=-1))
    closed_strip('Wing', 'Weave', np.array(grid))
    for sg in (1, -1):
        end = outline([(1.533, 1.183), (1.613, 1.224), (2.038, 1.285), (1.964, 1.06),
                       (1.785, 1.051), (1.609, 1.111)], .033)
        def plate(y, z, d):
            return np.stack((sg*(1.08+.24*(z-1.17)+d), y, z), axis=-1)
        panel('Wing', 'Weave', end, [(.984, .97, -.014), (1., 1., -.009), (1., 1., .009),
                                     (.984, .972, .014)], plate, True)
        panel('Wing', 'Weave', end, [(.984, .97, -.014)], plate, True)
        stripe = outline([(1.8, 1.124), (1.997, 1.227), (1.967, 1.123), (1.9, 1.1)], .009)
        panel('Wing', 'Enamel', stripe, [(1., 1., .015)], plate, True, reverse=sg > 0)
        post = outline([(1.601, .816), (1.765, .838), (1.696, 1.049), (1.777, 1.144),
                        (1.555, 1.128), (1.581, 1.056)], .026)
        def bracket(y, z, d):
            return np.stack((sg*(.433-.206*(z-.82)+d), y, z), axis=-1)
        panel('Upright', 'Louver', post, [(.98, .974, -.019), (1., 1., -.015),
                                          (1., 1., .015), (.98, .974, .019)], bracket, True)
        panel('Upright', 'Louver', post, [(.98, .974, -.019)], bracket, True)


if __name__ == '__main__':
    palette()
    donor()
    tyres()
    grilles()
    lamps()
    details()
    wing()
    interior(car, outline)
    car.export('ER008-GT.glb')
