"""Original ReValue web props; creates a separate scene and exports only its meshes."""
import bpy
import math
from mathutils import Vector
from pathlib import Path

OUT = Path(r'C:\Users\pakin\demo ebay\revalue-pitch')
scene = bpy.data.scenes.new('ReValuePitch')
bpy.context.window.scene = scene
collection = bpy.data.collections.new('ReValue_Web_Props')
scene.collection.children.link(collection)


def mat(name, color, metal=0, rough=.45):
    m = bpy.data.materials.new('RV_' + name)
    m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    return m


cream = mat('porcelain', (.84, .86, .77), rough=.55)
green = mat('forest', (.025, .18, .075), rough=.4)
gold = mat('brushed_gold', (.78, .5, .075), .7, .28)
ink = mat('graphite', (.012, .021, .029), .25, .32)
rubber = mat('soft_rubber', (.035, .042, .038), rough=.78)
navy = mat('navy', (.02, .045, .15), rough=.38)
paper = mat('paper', (.86, .82, .66), rough=.85)
clay = mat('terracotta', (.48, .15, .07), rough=.65)
glass = mat('screen', (.012, .065, .055), .7, .15)
roots = []


def group(name):
    o = bpy.data.objects.new(name, None)
    collection.objects.link(o)
    roots.append(o)
    return o


def finish(o, name, material, parent, bevel=0):
    o.name = name
    for c in list(o.users_collection):
        c.objects.unlink(o)
    collection.objects.link(o)
    o.parent = parent
    if material:
        o.data.materials.append(material)
    if bevel:
        m = o.modifiers.new('Crafted edges', 'BEVEL')
        m.width, m.segments = bevel, 3
    if o.type == 'MESH':
        for p in o.data.polygons:
            p.use_smooth = True
        if bevel:
            o.modifiers.new('Weighted normals', 'WEIGHTED_NORMAL')
    return o


def box(name, loc, size, material, parent, bevel=.04):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, name, material, parent, bevel)


def cyl(name, loc, radius, depth, material, parent, rotation=(0,0,0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=radius, depth=depth, location=loc, rotation=rotation)
    return finish(bpy.context.object, name, material, parent, .025)


def tube(name, coords, radius, material, parent):
    c = bpy.data.curves.new(name, 'CURVE')
    c.dimensions = '3D'
    c.resolution_u = 2
    c.bevel_depth = radius
    c.bevel_resolution = 3
    s = c.splines.new('POLY')
    s.points.add(len(coords)-1)
    for p, xyz in zip(s.points, coords):
        p.co = (*xyz,1)
    o = bpy.data.objects.new(name,c)
    collection.objects.link(o)
    o.parent = parent
    c.materials.append(material)
    return o


def ring_mesh(name, rings, material, parent):
    n = len(rings[0])
    vertices = [p for ring in rings for p in ring]
    faces = [tuple(reversed(range(n)))]
    for j in range(len(rings)-1):
        for i in range(n):
            k = (i+1)%n
            faces.append((j*n+i,j*n+k,(j+1)*n+k,(j+1)*n+i))
    faces.append(tuple(range((len(rings)-1)*n,len(rings)*n)))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    o = bpy.data.objects.new(name,mesh)
    collection.objects.link(o)
    return finish(o,name,material,parent,.025)


sneakers = group('sneakers')
outline = [(-1.22,-.18),(-1.15,-.34),(-.8,-.43),(-.25,-.43),(.48,-.34),(.95,-.31),(1.08,-.18),(1.08,.18),(.95,.31),(.48,.34),(-.25,.43),(-.8,.43),(-1.15,.34),(-1.22,.18)]
for j,y in enumerate((-.55,.55)):
    def sole(z,s=1): return [(x*s,yy*s+y,z) for x,yy in outline]
    ring_mesh('Shoe_%s_outsole'%j,[sole(-.23),sole(-.1,1.015)],rubber,sneakers)
    ring_mesh('Shoe_%s_midsole'%j,[sole(-.1,1.015),sole(.09)],cream,sneakers)
    # Cross sections form the toe, vamp, and raised heel, rather than a box silhouette.
    sections=[(-1.12,.16,.24),(-.95,.34,.34),(-.55,.38,.39),(-.05,.34,.56),(.4,.29,.72),(.85,.27,.68),(1,.2,.55)]
    rings=[]
    for x,w,h in sections:
        rings.append([(x,y-w,.08),(x,y-w*.95,h*.7),(x,y-w*.55,h),(x,y+w*.55,h),(x,y+w*.95,h*.7),(x,y+w,.08)])
    ring_mesh('Shoe_%s_upper'%j,rings,cream,sneakers)
    tongue=box('Shoe_%s_tongue'%j,(.18,y,.64),(.66,.34,.07),green,sneakers,.035)
    tongue.rotation_euler.y=-.22
    for k in range(5):
        x=-.12+k*.12
        z=.56+k*.036
        tube('Shoe_%s_lace_%s'%(j,k),[(x-.06,y-.18,z),(x+.08,y+.18,z+.04)],.018,cream,sneakers)
    for side in (-1,1):
        tube('Shoe_%s_side_%s'%(j,side),[(-.45,y+side*.38,.18),(.05,y+side*.34,.29),(.65,y+side*.29,.57)],.06,green,sneakers)
        tube('Shoe_%s_trim_%s'%(j,side),[(-1.05,y+side*.3,.13),(-.5,y+side*.39,.14),(.1,y+side*.34,.15),(.8,y+side*.28,.16)],.012,gold,sneakers)
    box('Shoe_%s_heel'%j,(.88,y,.53),(.17,.49,.27),green,sneakers,.045)
    box('Shoe_%s_label'%j,(.35,y,.76),(.16,.16,.025),gold,sneakers,.018)
    for k in range(8):
        x=-.9+k*.24
        box('Shoe_%s_tread_%s'%(j,k),(x,y,-.235),(.045,.65,.018),ink,sneakers,.008)

headphones = group('headphones')
for radius,thick,material in [(1.06,.075,gold),(.98,.105,ink),(.89,.07,rubber)]:
    pts=[(radius*math.cos(a),0,radius*math.sin(a)-.15) for a in [math.pi*i/56 for i in range(57)]]
    tube('Headband',pts,thick,material,headphones)
for side in (-1,1):
    arm=box('Adjustable arm',(side*.95,0,-.19),(.105,.16,.56),gold,headphones,.025)
    arm.rotation_euler.y=side*.12
    cyl('Ear shell',(side*1.02,0,-.53),.4,.24,green,headphones,(0,math.pi/2,0))
    cyl('Ear trim',(side*.88,0,-.53),.355,.045,gold,headphones,(0,math.pi/2,0))
    cyl('Ear cushion',(side*.80,0,-.53),.32,.16,rubber,headphones,(0,math.pi/2,0))
    cyl('Outer emblem',(side*1.15,0,-.53),.095,.015,gold,headphones,(0,math.pi/2,0))

books = group('books')
for i,(z,w,d,m,angle) in enumerate([(-.29,1.8,1.23,green,-.08),(.02,1.65,1.15,navy,.07),(.32,1.72,1.2,clay,-.035)]):
    b = bpy.data.objects.new('Volume_%s'%i,None)
    collection.objects.link(b)
    b.parent=books
    for face in (-1,1):
        box('Book cover',(0,0,z+face*.13),(w,d,.045),m,b,.018)
    box('Book pages',(.02,0,z),(w-.09,d-.09,.22),paper,b,.012)
    box('Book spine',(-w/2+.035,0,z),(.07,d,.29),m,b,.018)
    for k in range(4):
        box('Spine foil',(-w/2-.003,-.35+k*.23,z),(.008,.035,.16),gold,b,.003)
    for k in range(8):
        box('Page edge',(w/2-.025,0,z-.09+k*.025),(.008,d-.12,.003),cream,b,.001)
    b.rotation_euler.z=angle
box('Bookmark',(.48,.38,.49),(.18,.58,.016),gold,books,.008)

phone = group('phone')
box('Phone titanium frame',(0,0,0),(1.02,.12,1.97),gold,phone,.095)
box('Phone body',(0,-.012,0),(.97,.13,1.92),ink,phone,.09)
box('Phone display',(0,-.085,0),(.89,.018,1.78),glass,phone,.07)
box('Dynamic island',(0,-.1,.74),(.27,.012,.065),rubber,phone,.028)
for i in range(3):
    box('Screen card',(0,-.101,.35-i*.37),(.68,.012,.27),green if i!=1 else navy,phone,.026)
    box('Screen highlight',(-.12,-.111,.39-i*.37),(.31,.008,.025),gold,phone,.008)
    box('Screen text',(-.04,-.111,.31-i*.37),(.47,.008,.018),cream,phone,.005)
box('Volume rocker',(-.52,0,.38),(.03,.065,.24),gold,phone,.012)
box('Power button',(.52,0,.3),(.03,.065,.2),gold,phone,.012)
box('Home bar',(0,-.101,-.78),(.27,.007,.025),cream,phone,.012)

# Convert curves so export is self-contained geometry, with no external image textures.
bpy.ops.object.select_all(action='DESELECT')
for o in list(collection.objects):
    if o.type=='CURVE':
        bpy.context.view_layer.objects.active=o
        o.select_set(True)
        bpy.ops.object.convert(target='MESH')
        o.select_set(False)
for o in collection.objects:
    o.select_set(True)
OUT.joinpath('dist/assets').mkdir(parents=True,exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(OUT/'dist/assets/revalue-objects.glb'),export_format='GLB',use_selection=True,export_apply=True)

# Arrange only the new scene for an editable studio overview, after the web export.
for o,x in zip(roots,(-4.6,-1.5,1.6,4.4)):
    o.location.x=x
world=bpy.data.worlds.new('ReValue_Studio_World')
world.use_nodes=True
world.node_tree.nodes.get('Background').inputs[0].default_value=(.025,.035,.045,1)
world.node_tree.nodes.get('Background').inputs[1].default_value=.35
scene.world=world
def light(name,loc,power,size,color):
    d=bpy.data.lights.new(name,'AREA')
    d.energy=power
    d.shape='DISK'
    d.size=size
    d.color=color
    o=bpy.data.objects.new(name,d)
    scene.collection.objects.link(o)
    o.location=loc
    o.rotation_euler=(Vector((0,0,0))-o.location).to_track_quat('-Z','Y').to_euler()
light('RV_Key',(0,-5,7),1800,7,(1,.88,.65))
light('RV_Rim',(0,4,4),2200,6,(.65,1,.79))
light('RV_Fill',(-6,-2,2),800,5,(.6,.72,1))
d=bpy.data.cameras.new('RV_Studio_Camera')
c=bpy.data.objects.new('RV_Studio_Camera',d)
scene.collection.objects.link(c)
c.location=(7,-13,8)
c.rotation_euler=(Vector((0,0,0))-c.location).to_track_quat('-Z','Y').to_euler()
d.type='ORTHO'
d.ortho_scale=12.6
scene.camera=c
scene.render.resolution_x=1500
scene.render.resolution_y=820
scene.render.resolution_percentage=100
try: scene.render.engine='CYCLES'
except TypeError: pass
if hasattr(scene,'cycles'): scene.cycles.samples=24
scene.render.filepath=str(OUT/'qa/blender-props.png')
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'source-assets/revalue-objects.blend'))
print('REVALUE_EXPORT',str(OUT/'dist/assets/revalue-objects.glb'))
print('GROUPS',[o.name for o in roots])
print('OBJECTS',len(collection.objects))
