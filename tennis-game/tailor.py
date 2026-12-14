"""Run blender -b -P tailor.py from tennis-game. Source is models/body.js."""
import bpy,base64,re,tempfile,pathlib,math
from mathutils import Vector
from math import sin,cos,pi
P=pathlib.Path
bpy.ops.wm.read_factory_settings(use_empty=True)
root=P(tempfile.mkdtemp())
src=root/'source.glb'
src.write_bytes(base64.b64decode(re.search('Z2xU[A-Za-z0-9+/=]+',P('models/body.js').read_text())[0]))
bpy.ops.import_scene.gltf(filepath=str(src))
body=bpy.data.objects['Body']
mesh=body.data
# Slightly taper the waist and add folds to the jersey and shorts.
for mat in ('Shirt','Shorts'):
 ids={i for f in mesh.polygons if mesh.materials[f.material_index].name==mat for i in f.vertices}
 for i in ids:
  v=mesh.vertices[i]; x,y,z=v.co
  if abs(x)<.23:
   v.co.x*=1-.065*math.exp(-((z-.96)/.12)**2)
   v.co.y*=1+.034*sin(90*z+sin(x*21)*1.6)*sin(37*x+z*12)
for f in mesh.polygons:f.use_smooth=True
bpy.context.view_layer.objects.active=body
bpy.ops.object.select_all(action='DESELECT')
body.select_set(True)
def band(center,axis,r,length,group,name,depth=1):
 d=Vector(axis).normalized();u=d.cross(Vector((0,1,0))).normalized();v=d.cross(u)
 pts=[];faces=[];N=24
 for j in range(2):
  for i in range(N):
   a=i*2*pi/N
   pts.append(Vector(center)+d*(j-.5)*length+r*(u*cos(a)+v*sin(a)*depth))
   if j:faces.append((i,(i+1)%N,(i+1)%N+N,i+N))
 m=bpy.data.meshes.new(name);m.from_pydata(pts,[],faces);m.update()
 for face in m.polygons:face.use_smooth=True
 m.materials.append(bpy.data.materials.get(name) or bpy.data.materials.new(name))
 obj=bpy.data.objects.new(name,m);bpy.context.collection.objects.link(obj)
 obj.vertex_groups.new(name=group).add(list(range(len(pts))),1,'REPLACE');obj.select_set(True)
for s,n in [(1,'R'),(-1,'L')]:
 band((s*.445,0,.724),(s*.12,0,-.329),.048,.076,'farm'+n,'Trim')
 band((s*.452,0,.705),(s*.12,0,-.329),.049,.009,'farm'+n,'Stripe')
 for z in [.223,.244]:band((s*.115,0,z),(0,0,1),.055,.009,'shin'+n,'Stripe',1.06)
band((0,0,1.39),(0,-.19,1),.106,.034,'neck','Trim',.95)
bpy.ops.object.join()
out=root/'athlete.glb'
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_animations=False,export_yup=True)
P('models/athlete.js').write_text('window.ATHLETE_GLB_B64="'+base64.b64encode(out.read_bytes()).decode()+'";\n')
bpy.ops.wm.save_as_mainfile(filepath=str(root/'athlete.blend'))
# Match-distance meshes, decimated separately so the player rig keeps all skin weights.
bpy.ops.wm.read_factory_settings(use_empty=True)
for file,ratio in [('head',.052),('hand',.12),('shoe',.11),('racket',.29),('props',.10)]:
 src.write_bytes(base64.b64decode(re.search('Z2xU[A-Za-z0-9+/=]+',P('models/'+file+'.js').read_text())[0]))
 bpy.ops.import_scene.gltf(filepath=str(src))
 for obj in list(bpy.context.selected_objects):
  if file=='props' and not obj.name.startswith('Hair_'):
   bpy.data.objects.remove(obj,do_unlink=True)
   continue
  if obj.type!='MESH':continue
  mod=obj.modifiers.new('Match distance','DECIMATE');mod.ratio=ratio
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_animations=False,export_apply=True)
with P('models/athlete.js').open('a') as fd:
 fd.write('window.KIT_GLB_B64="'+base64.b64encode(out.read_bytes()).decode()+'";\n')
