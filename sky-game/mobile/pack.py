"""One-time importer for the game's static glTF meshes. No Blender or Python dependencies."""
from pathlib import Path
import json, struct, sys

root = Path(__file__).parent
data = (Path(sys.argv[1]) if len(sys.argv)>1 else root.parent/'models.glb').read_bytes()
size, = struct.unpack_from('<I', data, 12)
doc = json.loads(data[20:20+size])
raw = memoryview(data)[28+size:]
payload = bytearray()
models = []

def read(index):
    a = doc['accessors'][index]
    view = doc['bufferViews'][a['bufferView']]
    fmt = '<'+{'VEC3':'3','SCALAR':''}[a['type']]+{5126:'f',5123:'H',5125:'I',5121:'B'}[a['componentType']]
    start = view.get('byteOffset',0)+a.get('byteOffset',0)
    step = view.get('byteStride',struct.calcsize(fmt))
    return [struct.unpack_from(fmt,raw,start+i*step) for i in range(a['count'])]

for obj in doc['nodes']:
    name = obj['name']
    if name in {'Cylinder','hill','mesa','island','mountain','mountain_r','rock','tree','house_a','house_b'} or name.startswith('bld_'):
        continue
    parts=[]
    for part in doc['meshes'][obj['mesh']]['primitives']:
        points=read(part['attributes']['POSITION'])
        normals=read(part['attributes']['NORMAL'])
        indices=read(part['indices'])
        lo=list(map(min,zip(*points)))
        span=[max(x)-min(x) for x in zip(*points)]
        parts.append([part['material'],len(payload),len(points),len(indices),lo,span])
        for p,n in zip(points,normals):
            q=[round(65535*(x-a)/(b or 1)) for x,a,b in zip(p,lo,span)]
            payload.extend(struct.pack('<3H3bx',*q,*[round(x*127) for x in n]))
        for i, in indices:
            payload.extend(struct.pack('<H',i))
    models.append([name,parts,obj.get('translation'),obj.get('scale')])
header=json.dumps([doc['materials'],models],separators=(',',':')).encode()
header+=b' '*(-len(header)%4)
(root/'fleet.bin').write_bytes(struct.pack('<I',len(header))+header+payload)
