import bpy, sys, math
from mathutils import Vector
OUT, LOGO, QUE = sys.argv[sys.argv.index('--')+1:][:3]
import os; OUT, LOGO = os.path.abspath(OUT), os.path.abspath(LOGO)
S=bpy.context.scene; S.render.engine='BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
S.view_settings.view_transform='Standard'; S.render.film_transparent=True; S.render.filter_size=0.6
S.world=bpy.data.worlds.new('w'); S.world.use_nodes=True; S.world.node_tree.nodes['Background'].inputs[0].default_value=(.55,.62,.75,1); S.world.node_tree.nodes['Background'].inputs[1].default_value=.75
def lin(h): return tuple((int(h[i:i+2],16)/255)**2.2 for i in (1,3,5))+(1,)
M={}
def mat(h,rough=.55,emit=0,metal=0):
    k=(h,rough,emit,metal)
    if k in M: return M[k]
    m=bpy.data.materials.new(h); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=lin(h); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if emit: b.inputs['Emission Color'].default_value=lin(h); b.inputs['Emission Strength'].default_value=emit
    M[k]=m; return m
def fin(o,m,bev=0):
    o.data.materials.clear(); o.data.materials.append(m)
    if bev: x=o.modifiers.new('b','BEVEL'); x.width=bev; x.segments=1
    return o
def box(x,y,z,a,b,c,m,bev=0,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z),rotation=rot); o=bpy.context.object; o.scale=(a,b,c); bpy.ops.object.transform_apply(location=False,rotation=False,scale=True); return fin(o,m,bev)
def cyl(x,y,z,r,h,m,rot=(0,0,0),n=20,r2=None,bev=0):
    bpy.ops.mesh.primitive_cone_add(vertices=n,radius1=r,radius2=r if r2 is None else r2,depth=h,location=(x,y,z),rotation=rot); return fin(bpy.context.object,m,bev)
def sph(x,y,z,r,m,a=12,b=8,s=(1,1,1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=a,ring_count=b,radius=r,location=(x,y,z)); o=bpy.context.object; o.scale=s; return fin(o,m)
def tor(x,y,z,R,r,m,rot=(0,0,0),n=20):
    bpy.ops.mesh.primitive_torus_add(major_radius=R,minor_radius=r,major_segments=n,minor_segments=6,location=(x,y,z),rotation=rot); return fin(bpy.context.object,m)
def img(path,x,y,z,w,h,rot,emit=0):
    bpy.ops.mesh.primitive_plane_add(size=1,location=(x,y,z),rotation=rot); o=bpy.context.object; o.scale=(w,h,1)
    m=bpy.data.materials.new('i'); m.use_nodes=True; t=m.node_tree; b=t.nodes['Principled BSDF']; i=t.nodes.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(path); t.links.new(i.outputs[0],b.inputs['Base Color']); t.links.new(i.outputs[1],b.inputs['Alpha'])
    if emit: t.links.new(i.outputs[0],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=emit
    o.data.materials.append(m); return o
F=(math.pi/2,0,0)
ROJO,AM,VE,RO,CR,NE='#ff004a','#ffe600','#016239','#fee0ea','#f9f2e8','#15181f'
def disco(x,y,z,r,rot=F):
    cyl(x,y,z,r,.07,mat(NE,.25),rot,28); d=(0,-1,0) if rot==F else (0,0,1)
    for k in (.88,.74,.6): tor(x+d[0]*.036,y+d[1]*.036,z+d[2]*.036,r*k,.012,mat('#3d4454',.3),rot,28)
    cyl(x+d[0]*.02,y+d[1]*.02,z+d[2]*.02,r*.42,.08,mat(AM),rot,20); cyl(x+d[0]*.03,y+d[1]*.03,z+d[2]*.03,r*.08,.08,mat(NE),rot,10)
def cara(x,y,z,r,col=AM):
    cyl(x,y,z,r,.14,mat(col,.4),F,24,bev=.03)
    for s in (-1,1): sph(x+s*r*.34,y-.08,z+r*.25,r*.13,mat(NE),8,6,(1,.4,1.7))
    for i in range(9):
        a=math.pi*(1.15+.7*i/8); sph(x+math.cos(a)*r*.6,y-.08,z+math.sin(a)*r*.6,r*.075,mat(NE),6,4,(1,.5,1))
def bola(x,y,z,r):
    import random; random.seed(4); n=14
    c=[mat(h,.2,.25) for h in ('#dfe6f2','#aab6cc','#8b98b4','#ffffff',ROJO,AM,'#4fd0ff','#ff8fd0')]
    sph(x,y,z,r*.97,mat('#333a4a'),16,12)
    for j in range(1,n):
        th=math.pi*j/n; k=max(4,int(2*n*math.sin(th)))
        for i in range(k):
            ph=2*math.pi*i/k; v=Vector((math.sin(th)*math.cos(ph),math.sin(th)*math.sin(ph),math.cos(th)))
            if v.y>.35: continue
            bpy.ops.mesh.primitive_cube_add(size=1,location=Vector((x,y,z))+v*r); o=bpy.context.object; o.scale=(r*.19,r*.19,r*.04); o.rotation_euler=v.to_track_quat('Z','Y').to_euler(); o.data.materials.append(c[random.choices(range(8),[6,6,5,4,1,1,1,1])[0]])
def sets():
    box(-.12,.1,0,1.5,.12,1.5,mat(ROJO),.03,(0,-.12,0)); box(-.12,.03,0,1.36,.02,1.36,mat(CR),0,(0,-.12,0)); disco(.28,-.12,-.08,.72)
def fotos():
    box(0,0,-.05,1.7,.55,1.1,mat('#c9ced8',.35),.06); box(0,-.01,-.12,1.72,.56,.5,mat(NE,.6),.03); box(-.5,0,.58,.42,.4,.18,mat(NE),.03); box(.5,-.05,.6,.4,.35,.2,mat('#eef2ff',.2,.6),.03)
    cyl(.05,-.38,-.08,.42,.3,mat('#3a4150',.3),F,20,bev=.03); cyl(.05,-.52,-.08,.3,.06,mat('#1a2030',.1),F,20); sph(.05,-.5,-.08,.2,mat('#3d6fe0',.1,.2),12,8,(1,.4,1)); sph(-.03,-.6,0,.05,mat('#ffffff',.2,2)); sph(.68,-.3,.3,.07,mat(ROJO,.3,1))
def juegos():
    g=mat('#b9bcc8',.5); box(0,0,.1,1.5,.3,.75,g,.1)
    for s in (-1,1): cyl(s*.62,0,.08,.46,.3,g,F,18,bev=.05); box(s*.74,0,-.42,.36,.28,.8,g,.1,(0,s*.22,0)); box(s*.62,.05,.55,.4,.2,.14,mat('#6d7184'),.02)
    cyl(-.62,-.16,.08,.34,.03,mat('#a3a7b5'),F,18); cyl(.62,-.16,.08,.34,.03,mat('#a3a7b5'),F,18)
    box(-.62,-.2,.08,.42,.08,.14,mat(NE)); box(-.62,-.2,.08,.14,.08,.42,mat(NE))
    for x,z,c in((0,.2,'#24b47e'),(.2,0,ROJO),(0,-.2,'#4a86ff'),(-.2,0,'#ff7ac0')): cyl(.62+x,-.21,.08+z,.095,.08,mat(c,.3,.3),F,12)
    box(-.12,-.17,.02,.14,.05,.07,mat(NE)); box(.12,-.17,.02,.14,.05,.07,mat(NE))
def chat():
    cyl(0,0,.05,.82,.3,mat('#ffffff',.4),F,24,bev=.05); cyl(-.5,0,-.68,.26,.28,mat('#ffffff',.4),(0,2.5,0),4,0); cara(.0,-.2,.05,.62)
def boliche(): bola(0,0,-.08,.78); cyl(0,0,.76,.16,.14,mat('#6b7386',.3),n=10); tor(0,0,.9,.09,.025,mat('#6b7386'),F,12)
def papelera():
    disco(.15,.1,.52,.42,(1.2,.5,.2)); cyl(-.3,0,.6,.24,.5,mat(CR),(0.3,-.4,0),4)
    cyl(0,0,-.2,.5,1.15,mat('#5f9fd8',.4),n=14,r2=.66); tor(0,0,.38,.66,.05,mat('#8fc4f0',.3),n=14)
    for i in range(14):
        a=2*math.pi*(i+.5)/14
        if math.sin(a)<.3: cyl(math.cos(a)*.6,math.sin(a)*.6,-.2,.025,1.1,mat('#2f6aa8'),(math.sin(a)*-.13,math.cos(a)*.13,0),5)
def ritmos():
    box(0,0,0,1.7,.4,1.3,mat('#3a4150',.4),.06); box(0,-.2,.42,1.5,.06,.26,mat(NE,.3),.02); box(-.32,-.24,.42,.7,.04,.14,mat('#7dff6a',.3,1.2))
    for i in range(2): cyl(.28+i*.32,-.26,.42,.1,.12,mat(CR),F,14)
    c=[ROJO,AM,'#4fd0ff','#7dff6a','#ff8fd0','#ff8a1f',CR,'#8a3ab0']
    for i in range(8): box(-.57+(i%4)*.38,-.25,.02-(i//4)*.38,.3,.14,.3,mat(c[i],.4,.25),.03)
def paint():
    cyl(0,.1,-.05,.84,.14,mat('#d9a566',.6),F,22,bev=.03); cyl(.34,-.02,-.42,.17,.16,mat('#7a5a34',.8),F,14)
    for x,z,h in ((-.5,.1,ROJO),(-.32,.46,AM),(.08,.56,'#2f9e44'),(-.4,-.36,'#4fd0ff'),(-.02,-.56,'#8a3ab0')): sph(x,-.04,z,.17,mat(h,.25),10,7,(1,.6,1))
    r=(0,.7,0); box(.36,-.32,.3,.13,.13,1.15,mat('#2a63e0',.35),.03,r); box(-.09,-.32,-.24,.15,.15,.24,mat('#c9ced8',.25,0,.5),.02,r); cyl(-.24,-.32,-.42,.09,.3,mat(ROJO,.5),(0,.7+math.pi,0),10,.02)
def notocar():
    cyl(0,0,-.42,.85,.4,mat(AM,.5),n=8,bev=.04); cyl(0,0,-.18,.62,.12,mat(NE),n=20); cyl(0,0,.02,.5,.36,mat(ROJO,.25,.4),n=20,bev=.08)
def buscararos():
    m=mat(NE,.3); sph(0,0,-.05,.55,m,14,10); sph(-.2,-.46,.2,.1,mat('#ffffff',.2,1.5))
    for i in range(8):
        a=math.pi*i/4; cyl(math.cos(a)*.62,0,-.05+math.sin(a)*.62,.07,.34,m,(0,math.pi/2-a,0),8)
    for s in (-1,1): cyl(s*.2,-.5,.02,.13,.1,mat('#ffffff',.3,.4),F,14); cyl(s*.2,-.56,.0,.06,.08,mat(NE),F,10)
    box(0,-.53,-.25,.34,.08,.07,mat(ROJO,.4,.4)); cyl(.62,-.2,.42,.035,.95,mat('#c9ced8',.3),(0,0,0),8); box(.38,-.2,.72,.48,.05,.32,mat(ROJO,.4,.3),.02)
def records():
    o=mat('#ffc21f',.22,.12,.35); cyl(0,0,.32,.3,.72,o,n=16,r2=.56); tor(0,0,.68,.55,.05,o,n=16); cyl(0,0,-.16,.09,.3,o,n=10); cyl(0,0,-.36,.34,.14,o,n=14,r2=.12); box(0,0,-.64,.86,.7,.4,mat(NE),.05); box(0,-.36,-.64,.5,.04,.18,o,.01)
    for s in (-1,1): tor(s*.58,0,.36,.24,.055,o,F,14)
    disco(0,-.52,.36,.26)
def trencito():
    muneco(.5,.12,.66,'#7dff6a',AM,'#22283a','#3f49ad'); muneco(.0,.02,.72,'#e8c0a0','#4fd0ff','#7a0024','#3e2a1e'); muneco(-.5,-.1,.8,'#f0d0b8',ROJO,'#22283a',NE)
def pinball():
    box(0,.05,-.02,1.25,.2,1.7,mat('#2c2050',.5),.04)
    for s in (-1,1): box(s*.62,-.08,-.02,.09,.34,1.74,mat(ROJO,.4,.5),.02)
    box(0,-.08,.85,1.33,.34,.1,mat(ROJO,.4,.5),.02)
    for x,z,c in((-.27,.42,AM),(.27,.42,'#39d5ff'),(0,.08,'#ff2d8a')): cyl(x,-.12,z,.17,.2,mat(c,.4,.8),F,18); cyl(x,-.24,z,.09,.06,mat(NE),F,14)
    for s in (-1,1): box(s*.27,-.14,-.6,.42,.18,.13,mat(AM,.4,.3),.03,(0,s*-.45,0)); cyl(s*.44,-.16,-.52,.1,.2,mat(AM,.4,.3),F,14)
    bola(.1,-.28,-.28,.17)
def patova():
    o=mat('#d8b04a',.25,0,.6)
    for s in (-1,1): cyl(s*.66,0,-.1,.07,1.3,o,(0,0,0),12); cyl(s*.66,0,-.76,.26,.1,o,(0,0,0),18); sph(s*.66,0,.64,.14,o,12,8)
    for i in range(13):
        t=i/12*2-1; sph(t*.62,-.04,.36-.42*(1-t*t),.095,mat(ROJO,.7),8,6)
    box(0,-.08,.5,.86,.06,.5,mat(NE),.03); box(0,-.13,.5,.7,.03,.09,mat(CR,.4,.6),0,(0,.75,0)); box(0,-.13,.5,.7,.03,.09,mat(CR,.4,.6),0,(0,-.75,0))
def muneco(x,z,k,piel,rem,pan,pelo):
    b=lambda px,pz,a,h,c,y=0,p=.3:box(x+px*k,y*k,z+pz*k,a*k,p*k,h*k,mat(c),.02*k)
    b(0,.62,.5,.5,piel,p=.46); b(0,.83,.56,.2,pelo,p=.52); b(0,.68,.56,.4,pelo,.12,.34); b(-.12,.62,.09,.11,NE,-.24,.03); b(.12,.62,.09,.11,NE,-.24,.03); b(0,.46,.2,.05,'#8a2a30',-.24,.03)
    b(0,.05,.56,.6,rem); b(-.14,-.55,.24,.62,pan); b(.14,-.55,.24,.62,pan); b(-.14,-.9,.27,.14,CR,-.05,.42); b(.14,-.9,.27,.14,CR,-.05,.42)
    box(x-.42*k,0,z+.3*k,.18*k,.2*k,.62*k,mat(rem),.02*k,(0,-.9,0)); box(x+.38*k,0,z+.02*k,.18*k,.2*k,.62*k,mat(rem),.02*k,(0,-.2,0))
def raro(): muneco(0,.02,.96,'#7dff6a','#8a3ab0','#22283a',ROJO)
def perfil():
    muneco(-.42,.1,.72,'#e8c0a0',ROJO,'#22283a','#3e2a1e'); muneco(.45,-.1,.8,'#7dff6a',AM,'#22283a','#3f49ad')
def info():
    box(0,.05,.12,1.7,.16,1.3,mat('#d8d3c4'),.04); box(0,-.04,.14,1.45,.04,1.02,mat('#3a78d8',.3,.3)); box(0,.05,-.62,.35,.2,.25,mat('#c4bfae')); box(0,0,-.76,.9,.5,.1,mat('#d8d3c4'),.03); img(LOGO,0,-.09,.15,1.25,1.25*RAT,F,.7)
_i=bpy.data.images.load(LOGO); RAT=_i.size[1]/_i.size[0]
def local():
    n=mat('#2a2140',.8); o=mat('#171226',.8); ne=lambda c:mat(c,.4,3.2)
    box(0,0,1.1,4.2,2.6,2.2,n,.03); box(0,-1.32,.15,4.3,.12,.3,o); box(0,0,2.27,4.4,2.8,.16,o,.03)
    for i in range(9):
        for j in range(5): 
            if abs(-1.8+i*.45)>.75 or j>3: box(-1.8+i*.45+(j%2)*.1,-1.305,.5+j*.36,.4,.03,.3,mat(('#34294f','#2f2547','#3a2d58')[(i*3+j)%3],.9))
    box(0,-1.36,.8,1.3,.1,1.6,mat(NE)); box(0,-1.42,.76,1.06,.06,1.5,mat('#ff3b7a',.5,1.6)); box(0,-1.46,.76,.05,.04,1.5,mat(NE))
    for x in(-.68,.68): box(x,-1.44,.82,.07,.07,1.64,ne(AM))
    box(0,-1.44,1.66,1.44,.07,.07,ne(AM)); box(0,-1.75,1.85,1.9,.9,.1,mat(ROJO)); box(0,-2.21,1.85,1.9,.04,.14,ne(AM))
    for s in(-1,1): box(s*2.1,-1.36,1.15,.08,.08,2.1,ne('#ff2d8a' if s<0 else '#39d5ff')); box(s*1.45,-1.45,.42,.55,.4,.84,mat(NE),.03); cyl(s*1.45,-1.67,.3,.19,.05,mat('#4a5064'),F,14); cyl(s*1.45,-1.67,.63,.12,.05,mat('#4a5064'),F,12)
    for x in(-1.2,1.2): cyl(x,-.6,2.75,.05,1,mat('#555c70'))
    box(0,-.75,3.05,3.5,.12,3.5*RAT+.05,mat(NE),.05) if 0 else None
    img(LOGO,0,-1.0,3.32,3.1,3.1*RAT,F,.85); bola(0,.4,4.55,.62); cyl(0,.4,3.7,.05,1.6,mat('#555c70'))
    box(0,-2.3,.02,2.0,1.9,.05,mat('#7a0024'))
def fondo(w,h,vert):
    import random; from mathutils import noise
    S.render.film_transparent=False
    n=S.world.node_tree; bg=n.nodes['Background']; g=n.nodes.new('ShaderNodeValToRGB'); tc=n.nodes.new('ShaderNodeTexCoord'); sx=n.nodes.new('ShaderNodeSeparateXYZ'); n.links.new(tc.outputs['Generated'],sx.inputs[0]); n.links.new(sx.outputs[2],g.inputs[0]); lp=n.nodes.new('ShaderNodeLightPath')
    e=g.color_ramp.elements; e[0].position=.0; e[0].color=lin('#cfe4f7'); e[1].position=.5; e[1].color=lin('#2f6fd0'); x=e.new(.16); x.color=lin('#7fb2ec'); n.links.new(g.outputs[0],bg.inputs[0]); bg.inputs[1].default_value=1
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=110,y_subdivisions=90,size=1); o=bpy.context.object; me=o.data
    for v in me.vertices:
        X=v.co.x*90; Y=v.co.y*70+22; z=3.1*math.exp(-((X-(2 if vert else 5))/15)**2-((Y-10)/11)**2)+3.6*math.exp(-((X+26)/16)**2-((Y-30)/14)**2)+3*math.exp(-((X-34)/14)**2-((Y-34)/12)**2)+.55*noise.noise((X*.11,Y*.11,0))+.1*noise.noise((X*.7,Y*.7,3)); v.co=(X,Y,z)
    cs=[mat(c,.95) for c in('#5fae2c','#6cbc33','#54a028','#7cc83c')]; me.materials.clear(); [me.materials.append(c) for c in cs]; random.seed(2)
    for f in me.polygons: f.material_index=random.choices(range(4),[5,5,3,2])[0]
    nub=mat('#ffffff',1,.35); random.seed(9)
    for cx,cy,cz,k in ((-20,60,17,1.5),(16,62,22,1.8),(34,66,14,1.3),(-38,70,26,1.6),(2,75,31,1.5),(-9,72,42,1.7),(10,70,52,1.4)):
        for _ in range(9): bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=k*random.uniform(1.2,2.3),location=(cx+random.uniform(-5,5)*k,cy+random.uniform(-1,1),cz+random.uniform(-.5,1.1)*k)); q=bpy.context.object; q.scale=(1.3,.7,.62); fin(q,nub)
    random.seed(5)
    for _ in range(150):
        X=random.uniform(-14,18);Y=random.uniform(-9,8); hit,p,_,_,_,_=S.ray_cast(bpy.context.evaluated_depsgraph_get(),(X,Y,30),(0,0,-1))
        if hit and p.z<8: bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=.09,location=(X,Y,p.z+.12)); fin(bpy.context.object,mat(random.choice((AM,CR,'#ff6fa8')),.8,.2))
    c=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',c); S.collection.objects.link(co); S.camera=co; co.location=(0,-15,4.2); c.sensor_fit='VERTICAL' if vert else 'HORIZONTAL'; c.lens=26; c.sensor_width=36; c.sensor_height=36; c.clip_end=400
    co.rotation_euler=(math.radians(97 if not vert else 101),0,0); S.render.resolution_x=w; S.render.resolution_y=h
def camara(res,h,ort,tgt,frm):
    c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.ortho_scale=ort; o=bpy.data.objects.new('c',c); S.collection.objects.link(o); S.camera=o; o.location=frm; o.rotation_euler=(Vector(tgt)-Vector(frm)).to_track_quat('-Z','Y').to_euler(); S.render.resolution_x=res; S.render.resolution_y=h
def luz(e,rot):
    l=bpy.data.lights.new('s','SUN'); l.energy=e; l.angle=.05; o=bpy.data.objects.new('s',l); o.rotation_euler=rot; S.collection.objects.link(o)
for q in QUE.split(','):
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    luz(3.0,(math.radians(48),0,math.radians(-32)))
    if q=='fondo': fondo(1280,720,False)
    elif q=='fondoV': fondo(540,1080,True)
    elif q=='local': local(); camara(640,760,6.0,(0,-.5,2.45),(3.2,-14,4.6))
    else: globals()[q](); camara(144,144,2.15,(0,0,0),(1.9,-6,2.2))
    S.render.filepath=f'{OUT}/{q}.png'; S.render.image_settings.color_mode='RGB' if q.startswith('fondo') else 'RGBA'; bpy.ops.render.render(write_still=True)
