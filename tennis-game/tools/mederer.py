"""Rebuild the Medero prototype with Blender 4.3.
blender --background --factory-startup --python tennis-game/tools/mederer.py
Coordinates used by the game are X right, Y up, -Z net. Author in metres.
"""
import base64
import bpy
import bmesh
from math import sin, cos, pi, exp
from pathlib import Path
from tempfile import TemporaryDirectory

root = Path(__file__).resolve().parents[1]
v, faces, slots, skin, ao = [], [], [], [], []
def xyz(x, y, z):
    return (x, -z, y)
def bell(x, w):
    return exp(-(x/w)**2)
def fade(x, a, b):
    t = min(1, max(0, (x-a)/(b-a)))
    return t*t*(3-2*t)
def mix(a, b, t):
    return a*(1-t)+b*t
def vertex(x, y, z, bone, other=None, t=0, tone=1, red=0):
    v.append(xyz(x,y,z))
    skin.append([(bone,1-t),(other,t)])
    ao.append((tone, tone-red, tone-1.18*red, 1))
    return len(v)-1
def bridge(a,b,slot,cut=False):
    assert len(a)==len(b)
    for i in range(len(a)):
        if cut and 5<=i%20<15:
            continue
        k=(i+1)%len(a)
        faces.append((a[i],a[k],b[k],b[i]))
        slots.append(slot)

# One continuous surface. The two armholes have 36 edges each. Loft the sleeve
# from their exact boundary vertices, avoiding intersecting shoulder caps.
def torso():
    sections=[
        (.847,.163,.112),(.853,.17,.116),(.859,.169,.116),(.875,.17,.112),
        (.896,.158,.111),(.914,.16,.108),(.935,.149,.106),(.952,.153,.107),
        (.977,.144,.105),(1.004,.146,.104),(1.046,.151,.109),(1.08,.164,.115),
        (1.111,.172,.119),(1.135,.18,.123),(1.154,.189,.128),(1.176,.192,.133),
        (1.203,.198,.132),(1.234,.205,.126),(1.263,.211,.115),(1.29,.207,.105),
        (1.309,.191,.093),(1.33,.164,.081),(1.347,.121,.077),(1.362,.096,.071),
        (1.367,.088,.066),(1.37,.072,.06),(1.366,.065,.053),(1.384,.06,.054),
        (1.411,.055,.053),(1.45,.054,.052),(1.484,.056,.054),(1.51,.058,.056)]
    loops=[]
    for i,(y,w,d) in enumerate(sections):
        row=[]
        for k in range(40):
            a=pi*k/20
            s,c=sin(a),cos(a)
            side=abs(s)
            n='R' if s>0 else 'L'
            if 13<i<21 and 5<k%20<15:
                row.append(None)
                continue
            if i>=27:
                ridge=bell(side-.38-.57*fade(y,1.36,1.5),.18)*fade(c,-.4,.2)
                row.append(vertex(s*(w+.005*ridge),y,-c*(d+.003*ridge),'chest','neck',
                                  fade(y,1.345,1.409),.91-.27*fade(y,1.37,1.507)-.066*ridge,.03))
                continue
            f=bell(y-.926,.098)
            drape=f*(.004*sin(115*y+3*cos(a*3))+.004*sin(86*y+8*s)+.0025*sin(11*a-43*y))
            pec=bell(side-.49,.295)*bell(y-1.185,.068)*max(c,0)
            lat=bell(side-.65,.29)*bell(y-1.2,.112)*max(-c,0)
            blade=fade(side,.24,.84)*fade(y,1.10,1.285)*(1-fade(y,1.31,1.367))
            x=s*(w+drape)
            z=-c*(d+drape)-.014*pec+.012*lat
            h=y+.006*f*sin(a*3-31*y)-.013*side*fade(y,1.256,1.35)
            h-=.033*max(c,0)**2*fade(y,1.28,1.37)
            shade=.98-.18*bell(y-1.128,.062)*side**4-.126*bell(y-.853,.004)
            shade+=.026*sin(11*a+6*y)+.041*pec-.092*bell(y-1.274,.033)*bell(side-.48,.23)
            if i>=24: shade*=.68 if i<26 else .39
            if blade>0:
                bones=('chest', ('blade' if c<0 else 'clav')+n,blade*.87)
            elif y>1.13:
                bones=('spine','chest',fade(y,1.13,1.23))
            else:
                bones=('hips','spine',fade(y,.893,1.013))
            row.append(vertex(x,h,z,*bones,shade))
        if loops: bridge(loops[-1],row,'Skin' if i>=27 else 'Shirt',13<i<=21)
        loops.append(row)
    return loops

def arm(side,n,loops):
    def ring_index(i,j):
        return loops[i][(side*j)%40]
    last=([ring_index(i,5) for i in range(17,21)]+[ring_index(21,j) for j in range(5,15)]
          +[ring_index(i,15) for i in range(21,13,-1)]+[ring_index(13,j) for j in range(15,5,-1)]
          +[ring_index(i,5) for i in range(13,17)])
    # Deltoid: smoothly turn the cross-section from the rib cage to the upper arm.
    for b in [0,.32,.63,1]:
        row=[]
        for i in range(36):
            a=i*pi/18
            s,c=sin(a),cos(a)
            x=.193+.041*s+.073*b
            y=1.231+.1*s-.061*b-.037*s*b
            z=-c*(.098-.022*b+.007*s)
            x+=.011*s*sin(pi*b)
            y+=.007*(.6+s)*sin(pi*b)-.021*max(s,0)*(1-b)
            w=fade(b+.082*(1-s),-.12,1.11)
            row.append(vertex(side*x,y,z,('clav' if c>=0 else 'blade')+n,'uarm'+n,w,
                              .98-.21*max(-s,0)**2+.02*s))
        bridge(last,row,'Shirt')
        last=row
    specs=[(-.221,.074,.075),(-.211,.073,.076),(-.203,.073,.075),(-.20,.072,.074),
        (-.2,.06,.064),(-.208,.053,.06),(-.188,.052,.06),(-.156,.051,.059),
        (-.124,.05,.056),(-.096,.046,.051),(-.063,.041,.045),(-.04,.039,.041),
        (-.022,.04,.04),(0,.043,.038),(.017,.042,.04),(.037,.043,.041),(.064,.045,.044),
        (.096,.044,.044),(.134,.041,.042),(.173,.038,.039),(.206,.034,.035),
        (.238,.031,.033),(.24,.037,.04),(.244,.038,.04),(.252,.037,.039),
        (.29,.035,.036),(.299,.035,.036),(.301,.029,.029),(.315,.027,.026),
        (.341,.029,.025),(.355,.025,.021),(.365,.018,.016)]
    for i,(t,w,d) in enumerate(specs):
        row=[]
        band=22<=i<=27
        slot='Shirt' if i<=5 else 'Socks' if band else 'Skin'
        for j in range(36):
            a=j*pi/18
            s,c=sin(a),cos(a)
            fold=(.0019*sin(6*a+24*t)+.0011*sin(13*a)) if i<5 else .0008*cos(a*16) if band else 0
            u=(w+fold)*s+.004*bell(t-.096,.062)+.002*bell(t-.213,.08)*bell(s-.3,.18)
            x=.363+.342*t+.94*u
            y=.952-.94*t+.342*u
            z=-(d+fold)*c-.005*bell(t+.136,.067)*max(c,0)+.008*bell(t,.029)
            shadow=.08*bell(t,.038)+.26*bell(t+.198,.013)+.12*bell(t-.298,.008)
            row.append(vertex(side*x,y,z,'uarm'+n,'farm'+n,fade(t,-.048,.048),
                              .99-shadow-.035*max(-s,0),.019+.06*bell(t,.04) if slot=='Skin' else 0))
        bridge(last,row,slot)
        last=row

def pelvis(top):
    for y,w,d in [(.843,.163,.112),(.838,.159,.108),(.821,.166,.11),(.796,.175,.117),
                  (.766,.188,.125),(.743,.194,.127),(.708,.199,.118)]:
        row=[]
        for i in range(40):
            a=pi*i/20
            s,c=sin(a),cos(a)
            t=fade(y,.823,.689)*fade(abs(s),0,.54)*.62
            row.append(vertex(w*s,y+.008*sin(a*3)*fade(y,.815,.73),-d*c+.009*fade(y,.823,.736),
                       'hips','thighR' if s>0 else 'thighL',t,.94-.23*bell(y-.839,.01)))
        bridge(top,row,'Shorts')
        top=row
    # Crotch curve is shared, with opposing winding around the leg openings.
    seam=[vertex(0,.708-.038*sin(pi*k/12),.009+.118*cos(pi*k/12),'hips',tone=.66) for k in range(1,12)]
    return top,seam

def leg(side,n,waist,seam):
    last=[waist[(side*j)%40] for j in range(21)]+seam
    # Two panels shaped around each quad with a return at the hem.
    for i,(y,r) in enumerate([(.684,.098),(.656,.097),(.629,.095),(.602,.094),(.588,.094),
                             (.581,.095),(.578,.094),(.58,.084),(.591,.077)]):
        row=[]
        for j in range(32):
            a=(j/20 if j<=20 else 1+(j-20)/12)*pi
            a=mix(a,j*pi/16,fade(i,0,4))
            s,c=sin(a),cos(a)
            f=(.004*sin(6*a+17*y)+.003*sin(9*a-26*y))*bell(y-.65,.062)
            x=.103+(r+f)*s
            t=fade(i,-1,2)
            if s<0:x*=.38+.62*t
            row.append(vertex(side*x,y+.004*s-.009*max(-s,0),.004-(r+f+.006)*c,
                              'hips','thigh'+n,.42+.58*t if s>0 else t,
                              .97-.18*max(-s,0)-.16*bell(y-.588,.003)))
        bridge(last,row,'Shorts')
        last=row
    for y,w,d in [(.596,.069,.078),(.566,.068,.076),(.539,.066,.074),(.502,.06,.066),
        (.476,.054,.057),(.451,.05,.051),(.434,.048,.05),(.42,.048,.05),(.405,.047,.046),
        (.386,.046,.045),(.36,.047,.05),(.327,.052,.056),(.304,.054,.059),
        (.28,.053,.057),(.255,.049,.054),(.229,.044,.048),(.214,.042,.045),
        (.215,.047,.051),(.211,.048,.052),(.205,.047,.051),(.197,.046,.049),(.18,.043,.047),
        (.161,.039,.044),(.148,.04,.042),(.133,.038,.041),(.115,.038,.04),(.084,.036,.038),(.055,.034,.036)]:
        row=[]
        sock=y<=.215
        for i in range(32):
            a=i*pi/16
            s,c=sin(a),cos(a)
            calf=bell(y-.304-.021*s,.071)
            quad=bell(y-.54,.082)
            teardrop=bell(y-.48,.045)*bell(s+.6,.28)
            knee=bell(y-.42,.03)
            rib=.0009*cos(14*a) if sock else 0
            x=.11+(.42-y)*.029+(w+rib+.004*calf+.003*quad)*s-.006*teardrop
            z=-(d+rib)*c+.016*calf-.011*knee*max(0,c)-.007*quad-.006*teardrop
            shade=.99-.16*bell(y-.585,.018)-.073*knee-.065*bell(y-.389,.013)-.048*max(-s,0)
            if sock: shade-=.32*bell(y-.205,.004)+.1*bell(y-.16,.01)
            row.append(vertex(side*x,y,z,'thigh'+n,'shin'+n,fade(y,.474,.368),
                              shade,0 if sock else .024+.059*knee))
        bridge(last,row,'Socks' if sock else 'Skin')
        last=row

def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    armature=bpy.data.armatures.new('Medero')
    rig=bpy.data.objects.new('Medero',armature)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active=rig
    bpy.ops.object.mode_set(mode='EDIT')
    def bone(name, start, end):
        b=armature.edit_bones.new(name)
        b.head=xyz(*start)
        b.tail=xyz(*end)
    for name,y,z in [('hips',.78,.93),('spine',.93,1.18),('chest',1.18,1.34),('neck',1.34,1.54)]:
        bone(name,(0,y,0),(0,z,0))
    loops=torso()
    waist,seam=pelvis(loops[0])
    for side,n in [(1,'R'),(-1,'L')]:
        shoulder=(side*.24,1.29,0)
        elbow=(side*.363,.952,0)
        bone('clav'+n,(0,1.3,0),shoulder)
        bone('blade'+n,(side*.061,1.255,.068),shoulder)
        bone('uarm'+n,shoulder,elbow)
        bone('farm'+n,elbow,(side*.483,.623,0))
        bone('thigh'+n,(side*.1,.78,0),(side*.11,.42,0))
        bone('shin'+n,(side*.11,.42,0),(side*.12,.08,0))
        arm(side,n,loops)
        leg(side,n,waist,seam)
    bpy.ops.object.mode_set(mode='OBJECT')
    mesh=bpy.data.meshes.new('Court uniform')
    mesh.from_pydata(v,[],faces)
    body=bpy.data.objects.new('Medero body',mesh)
    bpy.context.collection.objects.link(body)
    names=['Skin','Shirt','Shorts','Socks']
    for name in names:
        mat=bpy.data.materials.new(name)
        mat.roughness=.8
        mesh.materials.append(mat)
    for face,slot in zip(mesh.polygons,slots):
        face.material_index=names.index(slot)
        face.use_smooth=True
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    # Only the five loops entering head, hands and shoes are left open.
    assert sum(1 for e in bm.edges if e.is_boundary)==40+2*36+2*32
    assert all(e.is_boundary or e.is_manifold for e in bm.edges)
    bm.to_mesh(mesh)
    bm.free()
    col=mesh.color_attributes.new(name='Tint',type='FLOAT_COLOR',domain='POINT')
    for i,color in enumerate(ao):
        col.data[i].color=[min(1, max(0, channel)) for channel in color]
    for b in armature.bones: body.vertex_groups.new(name=b.name)
    for i,pairs in enumerate(skin):
        for name,w in pairs:
            if w>0: body.vertex_groups[name].add([i],w,'REPLACE')
    body.parent=rig
    body.modifiers.new('Court rig','ARMATURE').object=rig
    with TemporaryDirectory() as tmp:
        file=Path(tmp)/'mederer.glb'
        bpy.ops.export_scene.gltf(filepath=str(file),export_format='GLB',export_vertex_color='ACTIVE',
            export_animations=False,export_skins=True,export_yup=True,export_texcoords=False)
        payload=base64.b64encode(file.read_bytes()).decode('ascii')
        (root/'models/mederer.js').write_text('window.MEDERER_GLB_B64="'+payload+'";\n')
    print(f'{len(v)} vertices, {len(faces)} quads, {len(armature.bones)} joints')

if __name__=='__main__':
    build()
