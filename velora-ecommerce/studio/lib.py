"""The VELORA product studio: packaging models, labels, lights and textures, built in Blender (Cycles)."""
import bpy, math, sys, os
from mathutils import Vector
from PIL import Image, ImageDraw, ImageFont
B=os.path.dirname(os.path.abspath(__file__))
os.makedirs(B+'/out',exist_ok=True)
def font(package,name):
    """Pillow cannot read woff2, so the site's own fonts are unpacked to TTF once."""
    from fontTools.ttLib import TTFont
    from fontTools.varLib.instancer import instantiateVariableFont
    ttf=f'{B}/out/{name}.ttf'
    if not os.path.exists(ttf):
        f=TTFont(f'{B}/../node_modules/@fontsource{package}/files/{name}.woff2'); f.flavor=None
        if 'fvar' in f: f=instantiateVariableFont(f,{'wght':500})
        f.save(ttf)
    return ttf
SERIF=font('/hedvig-letters-serif','hedvig-letters-serif-latin-400-normal')
SANS=font('-variable/figtree','figtree-latin-wght-normal')
PLUM='#43142f'
TINT=dict(cleanse='#cfc0e6',treat='#f7b98a',moisturise='#d8949c',protect='#f4d678',body='#b9cba0')
PACK=dict(cleanse='#e6dcf5',treat='#f59a5c',moisturise='#f2d3d2',protect='#fbe9ae',body='#dbe6cb')
def lin(h,a=1):
    c=[int(h[i:i+2],16)/255 for i in (1,3,5)]
    return (*[x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c],a)
def reset(w,h,samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=samples
    s.cycles.use_denoising=True; s.cycles.max_bounces=10; s.cycles.transmission_bounces=8; s.cycles.adaptive_threshold=.03; s.cycles.caustics_refractive=False; s.cycles.caustics_reflective=False
    s.render.resolution_x=w; s.render.resolution_y=h; s.view_settings.view_transform='Khronos PBR Neutral'
    s.render.image_settings.file_format='PNG'; s.render.threads_mode='AUTO'
    wd=bpy.data.worlds.new('w'); s.world=wd; wd.use_nodes=True; wd.node_tree.nodes['Background'].inputs[0].default_value=(1,.97,.95,1); wd.node_tree.nodes['Background'].inputs[1].default_value=.55
    return s
def mat(col,rough=.35,trans=0,coat=0,sss=0,metal=0,ior=1.45,img=None,alpha=False):
    m=bpy.data.materials.new('m'); m.use_nodes=True; n=m.node_tree; p=n.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value=lin(col); p.inputs['Roughness'].default_value=rough; p.inputs['Transmission Weight'].default_value=trans
    p.inputs['Coat Weight'].default_value=coat; p.inputs['Coat Roughness'].default_value=.08; p.inputs['Metallic'].default_value=metal; p.inputs['IOR'].default_value=ior
    if sss: p.inputs['Subsurface Weight'].default_value=sss; p.inputs['Subsurface Radius'].default_value=(.3,.15,.1); p.inputs['Subsurface Scale'].default_value=.3
    if img:
        t=n.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(img); t.interpolation='Cubic'
        n.links.new(t.outputs['Color'],p.inputs['Base Color'])
        if alpha: n.links.new(t.outputs['Alpha'],p.inputs['Alpha'])
    if trans:  # light passes through instead of leaving a black shadow
        out=n.nodes['Material Output']; mx=n.nodes.new('ShaderNodeMixShader'); lp=n.nodes.new('ShaderNodeLightPath'); mt=n.nodes.new('ShaderNodeMath'); mt.operation='MAXIMUM'
        tr=n.nodes.new('ShaderNodeBsdfTransparent'); c=lin(col); tr.inputs[0].default_value=(*[x**.5 for x in c[:3]],1)
        n.links.new(lp.outputs['Is Shadow Ray'],mt.inputs[0]); n.links.new(lp.outputs['Is Diffuse Ray'],mt.inputs[1]); n.links.new(mt.outputs[0],mx.inputs[0]); n.links.new(p.outputs[0],mx.inputs[1]); n.links.new(tr.outputs[0],mx.inputs[2]); n.links.new(mx.outputs[0],out.inputs[0])
    return m
def prof(r,h,b=.08,b2=None,z=0,neck=None):
    """rounded cylinder profile, bottom centre to top centre"""
    b2=b if b2 is None else b2; P=[(0,z),(r-b-.002,z)]
    P+=[(r-b+b*math.sin(a),z+b-b*math.cos(a)) for a in [i*math.pi/20 for i in range(11)]]
    P+=[(r,z+b+.01),(r,z+h-b2-.01)]
    P+=[(r-b2+b2*math.cos(a),z+h-b2+b2*math.sin(a)) for a in [i*math.pi/20 for i in range(11)]]
    return P+[(r-b2-.002,z+h),(0,z+h)]
def mesh(verts,faces,uvs,m,name='o'):
    me=bpy.data.meshes.new(name); me.from_pydata(verts,[],faces); uv=me.uv_layers.new()
    i=0
    for f,u in zip(me.polygons,uvs):
        f.use_smooth=True
        for k in range(len(f.vertices)): uv.data[i].uv=u[k]; i+=1
    o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); me.materials.append(m); return o
def lathe(P,m,seg=128,squash=None,z0=None,z1=None):
    zs=[p[1] for p in P]; a0=min(zs) if z0 is None else z0; a1=max(zs) if z1 is None else z1
    V=[];F=[];U=[]
    for r,z in P:
        for s in range(seg):
            t=-math.pi/2+2*math.pi*(s/seg-.5)  # u=.5 faces the camera at -Y
            x,y=(r*math.cos(t),r*math.sin(t)) if squash is None else squash(r,z,t)
            V.append((x,y,z))
    v=lambda z:(z-a0)/(a1-a0)
    for i in range(len(P)-1):
        for s in range(seg):
            n=(s+1)%seg; F.append((i*seg+s,i*seg+n,(i+1)*seg+n,(i+1)*seg+s))
            U.append(((s/seg,v(P[i][1])),((s+1)/seg,v(P[i][1])),((s+1)/seg,v(P[i+1][1])),(s/seg,v(P[i+1][1]))))
    return mesh(V,F,U,m)
def label(path,r,h,bg,name,kind,size,cy=.5,scale=1,ink=PLUM,brand=1):
    """wraps the full circumference; bg None gives transparent print"""
    px=300; W,H=int(2*math.pi*r*px),int(h*px); im=Image.new('RGBA',(W,H),(0,0,0,0) if bg is None else bg); d=ImageDraw.Draw(im)
    vis=2*r*px; f=ImageFont.truetype(SERIF,int(vis*.205*scale*brand)); 
    y=H*cy
    d.text((W/2,y-vis*.2*scale),'Velora',font=f,fill=ink,anchor='mm')
    f2=ImageFont.truetype(SANS,int(vis*.082*scale)); 
    for i,l in enumerate(name.split('|')): d.text((W/2,y+vis*(.04+.1*i)*scale),l,font=f2,fill=ink,anchor='mm')
    f3=ImageFont.truetype(SANS,int(vis*.06*scale)); d.text((W/2,y+vis*(.1+.1*len(name.split('|')))*scale),size,font=f3,fill=ink,anchor='mm')
    im.save(path); return path
def group(objs,x,y,rz=0,z=0):
    e=bpy.data.objects.new('g',None); bpy.context.collection.objects.link(e)
    for o in objs: o.parent=e
    e.location=(x,y,z); e.rotation_euler=(0,0,rz); return e
N=[0]
def lab(*a,**k): N[0]+=1; return label(f'{B}/out/l{os.getpid()}_{N[0]}.png',*a,**k)
cap=lambda r,h,z,b=.05: lathe(prof(r,h,b,z=z),mat(PLUM,.22,coat=.6))
# ---- packs. units: 1 = about 5 cm
def pump(c,name,size,r=.62,h=2.3):
    o=[lathe(prof(r,h,.12,.2),mat('#ffffff',.38,coat=.25,img=lab(r,h,PACK[c],name,'',size,.52)))]
    o+=[cap(.3,.28,h-.02,.03),lathe(prof(.09,.28,.02,z=h+.2),mat(PLUM,.25))]
    o+=[lathe(prof(.27,.2,.06,z=h+.44),mat(PLUM,.22,coat=.6))]
    n=lathe(prof(.085,.62,.05),mat(PLUM,.22,coat=.6),48); n.rotation_euler=(math.pi/2,0,math.radians(62)); n.location=(0,0,h+.55); o.append(n); return o
def dropper(c,name,size,r=.56,h=1.5):
    P=prof(r,h,.1,.22)[:-2]; P=[p for p in P if not(p[0]<.24 and p[1]>.5)]+[(.24,h),(.24,h+.12),(0,h+.12)]
    o=[lathe(P,mat(PACK[c],.04,trans=1,ior=1.36))]
    sh=[(r+.006,.12),(r+.006,h-.24)]; o.append(lathe(sh,mat(PLUM,.4,img=lab(r,h-.36,None,name,'',size,.52),alpha=True)))
    o+=[cap(.29,.42,h+.03,.03),lathe(prof(.2,.62,.17,.19,z=h+.43),mat(TINT[c],.5,sss=.1))]; return o
def jar(c,name,size,r=.92,h=.86,lid=.42):
    return [lathe(prof(r,h,.14,.06),mat('#ffffff',.3,coat=.4,img=lab(r,h,PACK[c],name,'',size,.47,.58))),cap(r+.02,lid,h+.02,.07)]
def tube(c,name,size,r=.52,h=2.5,ch=.42):
    def sq(rr,z,t):
        k=max(0,min(1,(z-ch)/(h-.05))); k=k*k*(3-2*k)*.985
        return rr*(1+.2*k)*math.cos(t),rr*(1-k)*math.sin(t)
    P=[(r*.96,ch)]+[(r,ch+.03+i*(h-.03)/40) for i in range(41)]+[(0,ch+h)]
    o=[lathe(P,mat('#ffffff',.42,coat=.2,img=lab(r,h,PACK[c],name,'',size,.5)),128,sq),cap(r*.93,ch,0,.06)]; return o
def bottle(c,name,size,r=.5,h=2.3,glass=False,capr=.3,caph=.62):
    if glass:
        P=prof(r,h,.1,.26)[:-2]; P=[p for p in P if not(p[0]<.25 and p[1]>.5)]+[(.25,h),(.25,h+.1),(0,h+.1)]
        o=[lathe(P,mat(PACK[c],.04,trans=1,ior=1.36)),lathe([(r+.006,.14),(r+.006,h-.3)],mat(PLUM,.4,img=lab(r,h-.44,None,name,'',size,.52),alpha=True))]
    else: o=[lathe(prof(r,h,.1,.24),mat('#ffffff',.36,coat=.25,img=lab(r,h,PACK[c],name,'',size,.52)))]
    return o+[cap(capr,caph,h+.02,.05)]
def airless(c,name,size,r=.48,h=1.75):
    return [lathe(prof(r,h,.06,.04),mat('#ffffff',.34,coat=.3,img=lab(r,h,PACK[c],name,'',size,.5))),cap(r,.85,h+.03,.07)]
def stick(c,name,size,r=.36,h=1.0):
    return [lathe(prof(r,h,.05,.03),mat('#ffffff',.34,coat=.3,img=lab(r,h,PACK[c],name,'',size,.5,1.05))),cap(r,.75,h+.03,.1)]
def studio(tint,cam=(0,-13,2.6),look=(0,0,1.25),lens=85,plinth=1.35,ph=.35,floor=True,sun=3.0):
    s=bpy.context.scene; m=mat(tint,.75)
    if floor:
        V=[];F=[];prf=[(-14,0)]+[(3.5+3*math.sin(a),3-3*math.cos(a)) for a in [i*math.pi/32 for i in range(17)]]+[(6.5,16)]
        for y,z in prf: V+=[(-30,y,z),(30,y,z)]
        for i in range(len(prf)-1): F.append((2*i,2*i+1,2*i+3,2*i+2))
        mesh(V,F,[((0,0),)*4]*len(F),m)
    if plinth: o=lathe(prof(plinth,ph,.04),mat(tint,.6)); o.location.z=0
    def area(loc,size,e,col=(1,1,1),sy=None):
        l=bpy.data.lights.new('a','AREA'); l.energy=e; l.size=size; l.color=col
        if sy: l.shape='RECTANGLE'; l.size_y=sy
        ob=bpy.data.objects.new('a',l); bpy.context.collection.objects.link(ob); ob.location=loc; ob.rotation_euler=(Vector(look)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    area((-6,-4,5),4,420); area((6,-2,3.5),1.2,220,(1,.95,.9),5); area((0,1.5,8),5,260)
    l=bpy.data.lights.new('s','SUN'); l.energy=sun; l.angle=math.radians(3); l.color=(1,.93,.85); ob=bpy.data.objects.new('s',l); bpy.context.collection.objects.link(ob); ob.rotation_euler=(math.radians(52),0,math.radians(-48))
    c=bpy.data.cameras.new('c'); c.lens=lens; ob=bpy.data.objects.new('c',c); bpy.context.collection.objects.link(ob); ob.location=cam; ob.rotation_euler=(Vector(look)-Vector(cam)).to_track_quat('-Z','Y').to_euler(); s.camera=ob
def swirl(col,gloss=.25):
    V=[];F=[];n,mm=360,90;import random
    for i in range(mm+1):
        q=i/mm
        for s in range(n):
            t=2*math.pi*s/n; R=1.75*(1+.07*math.sin(2*t+.6)+.05*math.sin(3*t+2)); r=q*R
            ph=t+q*17; ridge=.5+.5*math.sin(ph); ridge=ridge**1.3
            z=.62*(1-q**2.6)**.6*(.4+.6*(1-q))+.34*ridge*(1-q)**.45*min(1,q*5+.15)*(1 if q<.93 else (1-q)/.07)
            if q<.1: z+=.22*(1-(q/.1)**2)
            V.append((r*math.cos(t),r*math.sin(t),max(0,z)))
    for i in range(mm):
        for s in range(n): F.append((i*n+s,(i+1)*n+s,(i+1)*n+(s+1)%n,i*n+(s+1)%n))
    return mesh(V,F,[((0,0),)*4]*len(F),mat(col,gloss,coat=.5,sss=.06))
def drops(col):
    m=mat(col,.02,trans=1,ior=1.36); o=[]
    for x,y,r,h,sx in [(0,0,1.25,.42,1.1),(1.55,-.95,.42,.24,1),(-1.45,-1.15,.55,.28,1.12),(-1.5,1.05,.3,.18,1),(1.35,1.3,.6,.3,.95),(.55,-1.75,.2,.13,1)]:
        P=[(0,.002),(r*.98,.002)]+[(r*math.cos(a),h*math.sin(a)**.8 if a else .004) for a in [i*math.pi/60 for i in range(1,30)]]+[(0,h)]
        def sq(rr,z,t,sx=sx): w=1+.06*math.sin(2*t+x)+.04*math.sin(3*t); return rr*sx*w*math.cos(t),rr*w*math.sin(t)
        q=lathe(P,m,128,sq); q.location=(x,y,0); o.append(q)
    return o
def render(p): bpy.context.scene.render.filepath=p; bpy.ops.render.render(write_still=True)
