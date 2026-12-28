"""Offline geometry and glTF writer for the ER-008 GT. Units in the shop are metres, Z up, nose -Y."""
from pathlib import Path
from collections import defaultdict
from hashlib import sha256
import io
import json
import struct
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2] / "assets/car"
SOURCE = (ROOT / 'CarConcept.glb').read_bytes()
assert sha256(SOURCE).hexdigest() == 'c272098089d78c5cd9fd9f24ff50ee8acf8d932c55f2d55fc10adb6c8998966b'
L = struct.unpack_from('<I', SOURCE, 12)[0]
src = json.loads(SOURCE[20:20+L])
raw = memoryview(SOURCE)[28+L:]
nodes = src['nodes']


def read_view(i):
    v = src['bufferViews'][i]
    a = v.get('byteOffset', 0)
    return raw[a:a+v['byteLength']]


def read_data(i):
    a = src['accessors'][i]
    t = {5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]
    size = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    return np.frombuffer(read_view(a['bufferView']), t, a['count']*size,
                         a.get('byteOffset', 0)).reshape(-1, size)


def unit(x):
    return x / np.maximum(1.e-10, np.linalg.norm(x, axis=-1, keepdims=True))


def parts(i=0, parent=np.eye(4), wheel=None):
    n = nodes[i]
    name = n.get('name', 'Tire')
    m = np.eye(4)
    if i in (80, 85, 90, 95):
        # The published sample is posed. Restore neutral axes, not the rotated bounding box.
        wheel = name
        m[:3, 3] = hub(name)
    elif i:
        if 'matrix' in n:
            m = np.array(n['matrix']).reshape(4, 4).T
        elif 'translation' in n:
            assert abs(n['rotation'][3]) == 1 and n['scale'] == [1, 1, 1]
            m[:3, 3] = n['translation']
    m = parent @ m
    if 'mesh' in n:
        for p in src['meshes'][n['mesh']]['primitives']:
            att = {k: read_data(a).astype(float) for k, a in p['attributes'].items()}
            att['POSITION'] = att['POSITION'] @ m[:3, :3].T + m[:3, 3]
            att['NORMAL'] = unit(att['NORMAL'] @ m[:3, :3].T)
            yield name, wheel, p['material'], read_data(p['indices']).reshape(-1, 3), att
    for child in n.get('children', []):
        yield from parts(child, m, wheel)


def hub(name):
    return np.array([(.954 if 'Front' in name else .964) * (1 if name.endswith('L') else -1),
                     -1.485 if 'Front' in name else 1.314, .384])


def game(v):
    return np.asarray(v)[..., [0, 2, 1]] * [-.926, 1.045, 1.045]


def cut(points, faces, profile, side, depth=None):
    """Subtract an extruded convex aperture. Interpolate every edge attribute at the cut."""
    a, b = np.min(profile, axis=0), np.max(profile, axis=0)
    t = points[faces, :3]
    if depth is None:
        depth = 1.81 if side < 0 else 1.64
    mask = ((t[:, :, 1] * side).max(1) > depth)
    mask &= (t[:, :, [0, 2]].max(1) >= a).all(1) & (t[:, :, [0, 2]].min(1) <= b).all(1)
    if not mask.any():
        return faces
    poly = np.array(profile)
    edges = np.roll(poly, -1, axis=0) - poly
    planes = np.stack((-edges[:, 1], np.zeros(len(edges)), edges[:, 0]), axis=1)
    offsets = (planes[:, [0, 2]] * poly).sum(axis=1)
    if (planes[:, [0, 2]] @ poly.mean(axis=0) - offsets).sum() < 0:
        planes, offsets = -planes, -offsets
    dist = np.column_stack((points[:, :3] @ planes.T - offsets, side * points[:, 1] - depth))
    ds = dist[faces[mask]]
    # Triangles strictly outside a plane are untouched. Interior fragments are discarded.
    outside = (ds.max(1) < -1e-8).any(1)
    output = [faces[~mask], faces[mask][outside]]
    extra = []
    for v, d in zip(faces[mask][~outside], ds[~outside]):
        piece = list(points[v])
        signed = list(d)
        for j in range(dist.shape[1]):
            if len(piece) < 3:
                break
            left, values, fragment = [], [], []
            for k, q in enumerate(piece):
                x, y = signed[k-1][j], signed[k][j]
                if (x < 0) != (y < 0):
                    alpha = x/(x-y)
                    mid = piece[k-1] + alpha*(q-piece[k-1])
                    left.append(mid)
                    fragment.append(mid)
                    values.append(signed[k-1]+alpha*(signed[k]-signed[k-1]))
                if y >= 0:
                    left.append(q)
                    values.append(signed[k])
                else:
                    fragment.append(q)
            for k in range(2, len(fragment)):
                extra.extend((fragment[0], fragment[k-1], fragment[k]))
            piece, signed = left, values
    if extra:
        start = len(points)
        points.resize((start+len(extra), points.shape[1]), refcheck=False)
        points[start:] = extra
        output.append(np.arange(start, len(points)).reshape(-1, 3))
    return np.vstack(output)


class Car:
    def __init__(self):
        self.doc = {
            'asset': {'version': '2.0', 'generator': 'ExtremeRush GT workshop',
                      'copyright': 'Car Concept (c) 2024 Eric Chadwick / Darmstadt Graphics Group GmbH. '
                      'Adapted by ExtremeRush, CC BY 4.0. https://creativecommons.org/licenses/by/4.0/'},
            'buffers': [], 'bufferViews': [], 'accessors': [], 'meshes': [], 'nodes': [],
            'images': [], 'textures': [], 'materials': [], 'scene': 0,
            'scenes': [{'nodes': [], 'name': 'ER008_GT'}],
            'extensionsUsed': ['KHR_materials_clearcoat', 'KHR_materials_emissive_strength']
        }
        self.buf = bytearray()
        self.groups = defaultdict(list)
        self.mats = {}

    def store(self, data, target=None):
        v = {'buffer': 0, 'byteOffset': len(self.buf), 'byteLength': len(data)}
        if target:
            v['target'] = target
        views = self.doc['bufferViews']
        views.append(v)
        self.buf.extend(data)
        self.buf.extend(bytes(-len(data) % 4))
        return len(views)-1

    def texture(self, im):
        f = io.BytesIO()
        im.save(f, 'PNG', compress_level=9)
        i = len(self.doc['images'])
        self.doc['images'].append({'bufferView': self.store(f.getvalue()), 'mimeType': 'image/png'})
        self.doc['textures'].append({'source': i})
        return {'index': i}

    def paint(self, name, rgb, metal, rough, *, coat=0., light=None, alpha=1.,
              color_map=None, normal=None, ao=None, both=False):
        pbr = {'baseColorFactor': [*rgb, alpha], 'metallicFactor': metal, 'roughnessFactor': rough}
        mat = {'name': name, 'pbrMetallicRoughness': pbr}
        if both:
            mat['doubleSided'] = True
        if alpha < 1.:
            mat['alphaMode'] = 'BLEND'
        if color_map:
            pbr['baseColorTexture'] = color_map
        if normal:
            mat['normalTexture'] = normal
        if ao:
            mat['occlusionTexture'] = dict(ao, strength=.82)
        ex = {}
        if coat:
            ex['KHR_materials_clearcoat'] = {'clearcoatFactor': coat, 'clearcoatRoughnessFactor': .095}
        if light:
            mat['emissiveFactor'] = list(light[:3])
            ex['KHR_materials_emissive_strength'] = {'emissiveStrength': light[3]}
        if ex:
            mat['extensions'] = ex
        self.mats[name] = len(self.doc['materials'])
        self.doc['materials'].append(mat)

    def add(self, name, mat, pos, tri, normals=None, uv=None, uv1=None):
        p = np.asarray(pos, float).reshape(-1, 3)
        f = np.asarray(tri, int).reshape(-1, 3)
        a, b, c = p[f].transpose(1, 0, 2)
        face = np.cross(b-a, c-a)
        good = np.linalg.norm(face, axis=1) > 1e-10
        if not np.any(good):
            return
        f = f[good]
        if normals is None:
            normals = np.zeros_like(p)
            for col in f.T:
                np.add.at(normals, col, face[good])
        ids, inds = np.unique(f.ravel(), return_inverse=True)
        data = {'POSITION': p[ids], 'NORMAL': unit(np.asarray(normals).reshape(-1, 3)[ids])}
        spec = self.doc['materials'][self.mats[mat]]
        if 'normalTexture' in spec or 'baseColorTexture' in spec['pbrMetallicRoughness']:
            data['TEXCOORD_0'] = np.asarray(uv).reshape(-1, 2)[ids] if uv is not None else p[ids][:, :2]*4
        if 'occlusionTexture' in spec:
            data['TEXCOORD_0'] = np.asarray(uv1).reshape(-1, 2)[ids] if uv1 is not None else np.zeros((len(ids), 2))
        self.groups[(name, mat)].append((data, inds))

    def access(self, data, idx=False, bounds=False):
        acc = self.doc['accessors']
        kind = ['SCALAR', 'VEC2', 'VEC3', 'VEC4'][data.shape[1]-1]
        desc = {'count': len(data), 'type': kind}
        if idx:
            small = data.max() < 65535
            desc['componentType'] = 5123 if small else 5125
            desc['bufferView'] = self.store(data.astype('<u2' if small else '<u4').tobytes(), 34963)
        else:
            desc['componentType'] = 5126
            ar = data.astype('<f4')
            assert np.isfinite(ar).all()
            desc['bufferView'] = self.store(ar.tobytes(), 34962)
            if bounds:
                desc.update(min=ar.min(0).tolist(), max=ar.max(0).tolist())
        acc.append(desc)
        return len(acc)-1

    def export(self, filename):
        doc = self.doc
        length = 0
        all_pos = []
        def link(node, parent=None):
            i = len(doc['nodes'])
            doc['nodes'].append(node)
            if parent is not None:
                doc['nodes'][parent].setdefault('children', []).append(i)
            else:
                doc['scenes'][0]['nodes'].append(i)
            return i
        body = link({'name': 'Chassis'})
        cabin = link({'name': 'Cabin'}, body)
        link({'name': 'DriverEye', 'translation': [0., 1.063, -.185]}, cabin)
        # Interior modules are modelled in final Y-up metres. The fixed, tilted
        # column carries both the paddle assembly and an independent steering shaft.
        column = link({'name': 'Column', 'translation': [0., .642, -.755],
                       'rotation': [-np.sin(.17), 0., 0., np.cos(.17)]}, cabin)
        shaft = link({'name': 'SteeringRim'}, column)
        parents = {'Console': (cabin, 0), 'Handwheel': (shaft, 0), 'Paddles': (column, 0)}
        for wheel in ['FrontL', 'FrontR', 'RearL', 'RearR']:
            center = game(hub('Wheel'+wheel)+[0, .23, 0])
            pivot = link({'name': 'Steer'+wheel, 'translation': center.tolist()})
            spin = link({'name': 'Spin'+wheel}, pivot)
            parents['Fixed'+wheel] = (pivot, center)
            parents['Roll'+wheel] = (spin, center)
        for (name, mat), chunks in self.groups.items():
            data = {k: np.vstack([d[k] for d, _ in chunks]) for k in chunks[0][0]}
            offsets = np.cumsum([0]+[len(d['POSITION']) for d, _ in chunks])
            faces = np.concatenate([f + offsets[i] for i, (_, f) in enumerate(chunks)])
            if name not in ('Console', 'Handwheel', 'Paddles'):
                data['POSITION'] = game(data['POSITION'] + [0., .23, 0.])
                data['NORMAL'] = unit(data['NORMAL'][:, [0, 2, 1]] / [-.926, 1.045, 1.045])
            if mat == 'Tread':
                n = data['NORMAL']
                t = unit(np.cross(n, [1., 0., 0.]))
                side = -1. if name.endswith('L') else 1.
                data['TANGENT'] = np.column_stack((side*t, np.full(len(t), side)))
            if name not in ('Handwheel','Paddles'):
                all_pos.append(data['POSITION'])
            parent, origin = parents.get(name, (cabin if name == 'Cabin' else body, 0))
            data['POSITION'] = data['POSITION'] - origin
            # Weld split edges only where all UVs and shading normals agree.
            _, select, mapping = np.unique(np.column_stack(list(data.values())).round(7), axis=0,
                                            return_index=True, return_inverse=True)
            idx = mapping[faces].reshape(-1, 3)
            idx = idx[(idx != np.roll(idx, 1, axis=1)).all(1)]
            attrs = {k: self.access(v[select], bounds=k=='POSITION') for k, v in data.items()}
            prim = {'attributes': attrs, 'indices': self.access(idx.reshape(-1, 1), True), 'material': self.mats[mat]}
            length += len(idx)
            link({'mesh': len(doc['meshes']), 'name': name+'_'+mat}, parent)
            doc['meshes'].append({'primitives': [prim], 'name': name+'_'+mat})
        doc['buffers'].append({'byteLength': len(self.buf)})
        j = json.dumps(doc, ensure_ascii=True, separators=(',', ':')).encode('ascii')
        j += b' ' * (-len(j) % 4)
        glb = struct.pack('<4sIII4s', b'glTF', 2, len(self.buf)+len(j)+28, len(j), b'JSON')
        glb += j + struct.pack('<I4s', len(self.buf), b'BIN\x00') + self.buf
        stage = ROOT.parents[1] / 'dist' / 'workshop'
        stage.mkdir(exist_ok=True, parents=True)
        (stage / filename).write_bytes(glb)
        print(filename, len(glb), 'bytes', length, 'triangles', len(doc['meshes']), 'batches')
        p = np.vstack(all_pos)
        print('AABB', p.min(0).round(4), p.max(0).round(4))
