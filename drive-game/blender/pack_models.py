"""Blender から書き出した ../*.json (glTF) を、小さく分割した ../m/<name>.<k>.json にまとめ直す。
座標と法線を16bitに丸め、base64で1ファイル約1MB以下に区切る。index.html の loadPack() が元に戻す。
使い方: python3 pack_models.py"""
import json, base64, os, glob
import numpy as np
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); out = os.path.join(root, 'm'); os.makedirs(out, exist_ok=True)
CH = 960000
for f in glob.glob(out + '/*.json'): os.remove(f)
man = {}
for name in ['models', 'human', 'cockpit', 'cars1', 'cars2', 'cars3', 'cars4', 'cars5']:
    g = json.load(open(f'{root}/{name}.json')); raw = base64.b64decode(g['buffers'][0]['uri'].split(',', 1)[1]); sem = {}
    for m in g['meshes']:
        for p in m['primitives']:
            for k, v in p['attributes'].items(): sem[v] = k
    blob = b''; q = []
    for i, a in enumerate(g['accessors']):
        b = g['bufferViews'][a['bufferView']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; o = b.get('byteOffset', 0) + a.get('byteOffset', 0)
        s = sem.get(i, 'IDX'); dt = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1'}[a['componentType']]; A = np.frombuffer(raw, dt, a['count'] * n, o).reshape(-1, n)
        while len(blob) % 4: blob += b'\0'
        e = [len(blob), a['count'], n]
        if s == 'NORMAL': blob += np.round(np.clip(A, -1, 1) * 32767).astype('<i2').tobytes(); e += ['n']
        elif a['componentType'] == 5126:
            lo, hi = A.min(0), A.max(0); d = np.where(hi > lo, hi - lo, 1); blob += np.round((A - lo) / d * 65535).astype('<u2').tobytes(); e += ['f', lo.tolist(), d.tolist()]
        elif s.startswith('COLOR'): assert a['componentType'] == 5123; blob += np.round(A / 257).astype('u1').tobytes(); e += ['c']
        else: blob += A.tobytes(); e += ['i', a['componentType']]
        q.append(e)
    g.pop('buffers'); g.pop('bufferViews'); d = base64.b64encode(blob).decode(); parts = [d[i:i + CH] for i in range(0, len(d), CH)]; man[name] = len(parts)
    for k, p in enumerate(parts): json.dump({'n': len(parts), 'len': len(p), **({'g': g, 'q': q} if k == 0 else {}), 'd': p}, open(f'{out}/{name}.{k}.json', 'w'), separators=(',', ':'), ensure_ascii=False)
print(man, sum(os.path.getsize(f) for f in glob.glob(out + '/*.json')) / 1e6, 'MB')
