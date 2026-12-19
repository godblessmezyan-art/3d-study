"""Frostcrown, local metres with +Z up. Run with Blender -b --factory-startup."""
import bpy
import sys
from pathlib import Path
from math import cos, sin, pi, tau
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
STAGE = ROOT/'.tmp/frost'
STAGE.mkdir(parents=True, exist_ok=True)
if not bpy.app.background:
    raise RuntimeError('Bake the kit in a fresh background process')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
sys.path.insert(0, str(ROOT/'scripts'))
from skybound_masonry import (sweep, panel, block, beam, polar, turn, rim, lantern, canopy,
                              span, lodge, barrel, export_kit)

materials = {}
for name, col in dict(Ashlar='75849c', Limestone='cbc9c2', Oak='432727', Larch='965839',
                      Slate='183d56', Clay='87322a', Plaster='c99a71', Brass='edac48',
                      Glass='35424e', Iron='233143', Snow='e5f2ff', Ice='77d4e7',
                      Ivy='315952', Azure='207cb0', Wine='a4263a', Pale='ddd4b9',
                      Granite='546476', Walnut='623825', Patina='355e61', Banner='9d2734', Dial='183344').items():
    m = bpy.data.materials.new(name)
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = tuple((v/255)**2.2 for v in bytes.fromhex(col))+(1,)
    p.inputs['Roughness'].default_value = .31 if name in ('Glass','Ice','Brass') else .83
    p.inputs['Metallic'].default_value = .75 if name in ('Brass','Iron') else 0
    materials[name] = m


def pointed(w, rise, t):
    # Two intersecting circles meet at the crown.
    offset=(rise*rise-w*w)/(2*w)
    return max(0,(w+offset)**2-(abs(t)*w+offset)**2)**.5


def medallion(mat,x,y,z,r,thickness,n=16,fine=True):
    sweep(mat,[[(x+(r+d)*cos(a*tau/n),y+v,z+(r+d)*sin(a*tau/n))
                for d,v in ((-thickness,0),(0,thickness),(.75*thickness,0),(0,-thickness))]
               for a in range(n)],fine,True)


def rose():
    # Two levels of lobed tracery around the central stone oculus.
    z=11.43
    medallion('Limestone',0,-9.85,z,3.1,.18,40,False)
    medallion('Brass',0,-10.01,z,2.99,.05,40)
    for i in range(12):
        a=(i+.5)*pi/6
        def at(t,d=0):
            return (t*cos(a)-d*sin(a),z+t*sin(a)+d*cos(a))
        panel('Azure' if i%2 else 'Wine',[at(.74),at(1.6,.38),at(2.43),at(1.6,-.38)],-9.68,-9.72)
        x,h=at(2.1)
        medallion('Brass',x,-9.848,h,.436,.054,14)
        for sign in (-1,1):
            points=[at(r,v*sign) for r,v in ((.73,0),(1.19,.22),(1.65,.28),(1.95,.12))]
            for p,q in zip(points,points[1:]):
                beam('Pale',(p[0],-9.82,p[1]),(q[0],-9.82,q[1]),.083,fine=True)
    medallion('Pale',0,-9.86,z,.58,.076)
    for i in range(8):
        a=i*pi/4
        medallion('Brass',.37*cos(a),-9.87,z+.37*sin(a),.146,.035,10)


def portico():
    # Deep archivolts, alternating voussoirs and engaged shafts.
    spring=4.42
    for k in range(3):
        w=2.19+.36*k
        y=-9.81-.4*k
        for side in (-1,1):
            x=side*w
            block('Ashlar',x,y+.23,.49,.43,.8,spring-.46,cut=.055)
            turn('Pale' if k!=1 else 'Granite',x,y-.23,
                 [(.314,.48),(.32,.82),(.244,.93),(.197,1.08),(.174,3.92),
                  (.263,4.11),(.274,4.23),(.35,4.28),(.339,spring)],8)
            for zz in (1.12,3.88):
                rim('Brass',x,y-.23,.164,zz,.042,.077,8)
        def p(t,r):
            return (t*(w+r),spring+pointed(w+r,1.26*(w+r),t))
        for i in range(-9,9):
            a,b=(i+.014)/9,(i+.986)/9
            panel('Granite' if k==1 else 'Pale' if i%4 else 'Limestone',
                  [p(a,-.17),p(b,-.17),p(b,.21),p(a,.21)],y-.25,y+.5)
            beam('Brass' if k==1 else 'Pale',(p(a,0)[0],y-.26,p(a,0)[1]),
                 (p(b,0)[0],y-.26,p(b,0)[1]),.13,.145,True)
    # Split oak leaves with hinges, raised ironwork and ring pulls.
    for j in range(16):
        x=(j-7.5)*.249
        block('Oak' if j%3 else 'Walnut',x,-9.732,.54,.24,.12,3.82,True,.018)
    for s in (-1,1):
        for h in (1.03,2.03,3.89):
            beam('Iron',(s*1.99,-9.844,h),(s*.34,-9.844,h),.092,.127,True)
            for j in range(4):
                x=s*(1.88-j*.444)
                block('Brass',x,-9.9,h-.04,.09,.066,.08,True,.022)
            for d in (-1,1):
                beam('Iron',(s*1.76,-9.842,h),(s*1.24,-9.842,h+d*.28),.1,.094,True)
        medallion('Brass',s*.32,-9.925,2.35,.148,.042,12)
        block('Brass',s*.32,-9.835,2.45,.11,.24,.13,True)
        x=s*3.02
        turn('Limestone',x,-10.62,[(.33,4),(.39,4.75),(.26,5.07),(.23,6.3),(.38,6.5),(.045,8.4)],6)
        beam('Brass',(x,-10.64,6.4),(s*.15,-10.65,8.02),.13)
        beam('Iron',(s*2.72,-10.76,3.6),(s*2.72,-11.36,3.6),.085)
        lantern(s*2.72,-11.32,2.53,.93,False)
    block('Pale',0,-9.81,4.28,4.29,.4,.2)
    beam('Oak',(0,-9.84,.53),(0,-9.84,4.3),.108,fine=True)
    medallion('Brass',0,-9.88,5.44,.61,.071,20)
    for i in range(6):
        a=i*pi/3
        medallion('Pale',.374*cos(a),-9.865,5.44+.374*sin(a),.197,.039,10)


def flying_buttress(side,y):
    # The arch bears on the outside pier and rises to the clerestory.
    x=side*12.35
    block('Ashlar',x,y,.46,1.4,1.32,6.65,cut=.15)
    for h in (.52,4.18,6.85):
        block('Limestone',x,y,h,1.63,1.56,.3,cut=.095)
        block('Snow',x,y,h+.285,1.66,1.6,.105,True,.15)
    turn('Limestone',x,y,[(1.02,7.03),(.72,7.98),(.58,8.25),(.56,9.17),(.68,9.42)],4,angle=pi/4)
    turn('Slate',x,y,[(.79,9.33),(.53,9.91),(.05,12.14)],4,angle=pi/4)
    turn('Brass',x,y,[(.12,11.76),(.047,12.8)],6)
    def segment(t):
        return side*(12.15-4.08*t),6.48+4.4*(1-(1-t)**2)**.5
    for i in range(8):
        a,b=i/8,(i+1)/8
        p,q=segment(a),segment(b)
        panel('Limestone' if i%3 else 'Ashlar',[p,q,(q[0],9.39+3.42*b),(p[0],9.39+3.42*a)],y-.38,y+.38)
    beam('Snow',(side*12.15,y,9.39),(side*8.07,y,12.81),.95,.19)


def inn():
    lodge(0,0,12,8,7.42,5.1,'Slate')
    # Open centre bay in front of the entrance. Snow rests on a continuous
    # rake and sill, with twin attic dormers let into the steep main roof.
    block('Oak',0,-5.06,3.35,7.36,2.28,.29,cut=.085)
    block('Larch',0,-6.08,4.71,7.5,.27,.17)
    block('Snow',0,-6.08,4.86,7.49,.28,.08,True)
    for x in (-3.47,-1.36,1.36,3.47):
        block('Oak',x,-5.97,0,.27,.28,6.34,cut=.04)
        turn('Granite',x,-5.97,[(.33,-.52),(.3,.41),(.22,.57)],8,True)
        for z in (.64,3.14,4.5,5.76):
            block('Larch',x,-5.97,z,.36,.37,.15,True,.055)
        for d in (-1,1):
            if abs(x+d)>3.55:continue
            for z in (3.35,6.12):
                beam('Larch',(x,-5.99,z-.82),(x+d*.77,-5.99,z),.15,.18)
        beam('Oak',(x,-5.97,2.25),(x,-4.25,3.36),.22,.19)
        if abs(x)<2:
            beam('Iron',(x,-6,3.18),(x,-6.4,3.18),.09,fine=True)
            lantern(x,-6.4,2.25,.82,False)
    for i in range(24):
        x=-3.32+i*.288
        turn('Larch',x,-6.08,[(.058,3.64),(.051,4),(.104,4.26),(.05,4.53),(.065,4.73)],5,True)
    for s in (-1,1):
        for i in range(7):
            block('Larch',3.47*s,-5.91+i*.28,3.62,.09,.085,1.16,True)
        block('Oak',s*3.47,-5.05,4.71,.2,2.2,.18)
        barrel(s*4.9,-4.85,.01,1.12)
        # Hood over gallery and pitched gable over the open middle bay.
        path=[(s*1.54,6.2),(0,7.75)]
        for mat,offset in [('Slate',0),('Snow',.18)]:
            sweep(mat,[[(x,y,z+offset+dz) for y,dz in [(-6.86,0),(-4.1,0),(-4.1,.19),(-6.86,.19)]] for x,z in path])
            sweep(mat,[[(x,y,z+offset+dz) for x,dz in [(s*1.36,0),(s*3.95,0),(s*3.95,.18),(s*1.36,.18)]]
                       for y,z in [(-6.64,6.13),(-4,6.86)]])
        beam('Oak',(0,-6.86,7.74),(s*1.61,-6.86,6.09),.22,.24)
        beam('Larch',(0,-6.63,6.29),(s*.63,-6.63,7.09),.124,fine=True)
        # Two gabled dormers on the front, with recessed leaded casements.
        cx=s*3.29
        panel('Larch',[(cx-1.08,8.03),(cx+1.08,8.03),(cx+1.08,10.1),(cx,11.29),(cx-1.08,10.1)],-3.42,-.94)
        block('Oak',cx,-3.55,8.54,2.51,.42,.16)
        block('Glass',cx,-3.49,8.68,1.38,.16,1.34)
        for n in (-1,0,1):
            block('Oak',cx+n*.69,-3.6,8.67,.105,.16,1.42)
        block('Larch',cx,-3.62,9.35,1.51,.15,.066,True)
        for j in (-1,1):
            def roof(y,h):
                return [(cx+j*x,y,z+h) for x,z in [(-.04,11.29),(1.49,9.73),(1.49,9.96),(-.04,11.52)]]
            sweep('Slate',[roof(-3.89,0),roof(-.7,0)])
            sweep('Snow',[roof(-3.92,.21),roof(-.74,.21)])
            beam('Oak',(cx,-3.93,11.32),(cx+j*1.47,-3.93,9.72),.185,.18)
        # Vary snow depth along the eaves. Anchor the lower lip to the roof.
        strips=[]
        for i in range(27):
            x=-6.82+13.64*i/26
            run=1.95+.168*cos(7*i)+.091*sin(i*1.4)
            strips.append([(x,5*s,6.96),(x,(5-run)*s,6.96+.75*run),
                           (x,(5-run)*s,7.24+.75*run),(x,5*s,7.21+.046*sin(i*3.7))])
        sweep('Snow',strips)
        for i in range(29):
            x=-6.43+i*.46
            turn('Ice',x,s*4.98,[(.012,6.65+.22*sin(i*43)),(.072,7.04)],5,True)
        for i in range(-2,3):
            x=i*2.2
            for k in (-1,1):
                u=x+k*.842
                block('Patina',u,4.1*s,4.24,.421,.162,1.72,True,.027)
                for h in (4.55,5.52):
                    block('Iron',u,4.206*s,h,.45,.075,.083,True)
    panel('Plaster',[(-1.52,6.13),(1.52,6.13),(0,7.71)],-6.52,-5.91)
    block('Oak',0,-6.64,6.03,7.86,.2,.233)
    block('Oak',0,-6.67,6.12,.18,.22,1.63)
    block('Snow',0,0,12.84,13.7,.62,.133)
    # Individual planks and strap irons in the entry reveal.
    for i in range(9):
        block('Walnut' if i%3 else 'Larch',(i-4)*.18,-4.136,.16,.169,.098,1.78,True,.013)
    for z in (.39,1.68):
        block('Iron',0,-4.2,z,1.68,.084,.113,True)
    medallion('Brass',.55,-4.27,1.18,.105,.033,12)
    block('Oak',0,-4.17,2,1.87,.22,.16)
    for j in range(3):
        block('Granite',0,-5.83+.64*j,-.41,2.22,.68,.45+.05*j,True,.075)


def cutwaters():
    # Battered piers and pointed ice breakers, beneath the springing.
    for s in (-1,1):
        def stone(mat,profile,fine=False):
            sweep(mat,[[(-5.43+x*scale,s*(2.22+y*scale),z) for x,y in
                        ((-1.03,-.37),(1.03,-.37),(.98,.57),(.61,1.04),(0,1.76),(-.61,1.04),(-.98,.57))]
                       for z,scale in profile],fine)
        stone('Ashlar',[(-16.8,1.12),(-9.6,1.03),(-4.1,.85)])
        stone('Limestone',[(-4.22,.9),(-3.89,.96),(-3.69,.96),(-3.53,.81)])
        stone('Granite',[(-3.57,.84),(-2.09,.24)])
        stone('Snow',[(-3.36,.82),(-1.97,.22)],True)
        for z in (-8.2,-6.17):
            k=.91-.034*(z+5)
            stone('Granite',[(z,k+.043),(z+.215,k+.043)],True)
        for x in (-4.22,4.22):
            medallion('Granite',x,s*2.4,-.976,.41,.075,12)
            panel('Brass',[(x,-.695),(x+.15,-.985),(x,-1.275),(x-.15,-.985)],s*2.397,s*2.451,True)
        for i in range(12):
            block('Granite',i-5.5,s*2.398,-.44,.97,.235,.145,True,.065)
    for i in range(16):
        block('Granite',-5.624+i*.75,0,-.031,.026,4.22,.035,True)


def lancet(x, y, z, w, h, side=-1, portal=False):
    # Paired ogee arcs, lintel, jambs, leaded panes and iron door straps.
    def point(i):
        t = i/6
        return (x+w*t,z+h-.94*w+pointed(w,.94*w,t))
    arc = [point(i) for i in range(-6,7)]
    panel('Oak' if portal else 'Glass', [(x-w,z),(x+w,z)]+arc[::-1], y, y+.14*side)
    for j in (-1,1):
        block('Limestone',x+j*(w+.12),y,z,.25,.48,h-w*.89)
    for a,b in zip(arc,arc[1:]):
        beam('Limestone',(a[0],y+.14*side,a[1]+.08),(b[0],y+.14*side,b[1]+.08),.28,.27)
    block('Limestone',x,y,z-.16,2*w+.78,.68,.22,cut=.055)
    for j in (-.5,0,.5):
        block('Iron',x+j*w,y+.15*side,z,.08,.1,point(j*6)[1]-z,True)
    for j in (.21,.46,.7):
        block('Brass' if portal else 'Iron',x,y+.16*side,z+h*j,1.95*w,.1,.13,True)
    if portal:
        portico()


def dial(x, y, h, r, clock=False):
    panel('Dial' if clock else 'Glass',
          [(x+cos(i*tau/32)*r,h+sin(i*tau/32)*r) for i in range(32)],y,y-.12)
    for radius in (r*.24,r*.84,r):
        sweep('Brass' if radius<r else 'Limestone',
              [[(x+(radius+u)*cos(i*tau/32),y+v,h+(radius+u)*sin(i*tau/32))
                for u,v in [(-.096,-.1),(.096,-.1),(.096,-.3),(-.096,-.3)]]
               for i in range(32)],loop=True)
    for i in range(12):
        a=i*pi/6
        def at(t,b=a,depth=.24):
            return (x+t*r*cos(b),y-depth,h+t*r*sin(b))
        beam('Brass', at(.66 if clock else .21),at(.89),.1)
        if not clock:
            for s in (-1,1):
                beam('Brass',at(.35),at(.79,a+s*.24),.085,fine=True)
    if clock:
        beam('Brass',at(0,0,.34),at(.63,2.28,.34),.13)
        beam('Brass',at(0,0,.34),at(.46,-.3,.34),.17)


def steeple(x,y,h):
    block('Ashlar',x,y,-2,5.4,5.4,h+2,cut=.38)
    for i in (-1,1):
        for j in (-1,1):
            block('Limestone',x+2.54*i,y+2.54*j,0,.64,.64,h+.4,cut=.12)
        lancet(x,y+2.7*i,h-5.8,.94,4.76,i)
        for j in (-.77,.77):
            block('Dial',x+2.706*i,y+j,h-5.95,.12,1.03,4.34)
            for k in range(6):
                block('Larch',x+2.75*i,y+j,h-5.7+.62*k,.21,1.03,.1,True)
    for level in (1.3,h*.48,h-6.6,h):
        block('Limestone',x,y,level,5.96,5.96,.49,cut=.16)
        block('Snow',x,y,level+.48,6,6,.14,cut=.16)
    for s in (-1,1):
        lancet(x,y+2.7*s,3,.77,5.8,s)
    dial(x,y-2.71,h-9.6,1.66,True)
    canopy(x,y,h+.84,4.63,11.5,4)
    turn('Snow',x,y,[(4.68,h+.88),(4.69,h+1.11),(3.79,h+1.88),(3.2,h+2.31)],4,angle=pi/4)
    for i in (-1,1):
        for j in (-1,1):
            turn('Slate',x+2.78*i,y+2.78*j,[(.57,h+.53),(.5,h+1.88),(.07,h+4.1)],6)


def abbey():
    # West hospice chapel, a raised nave, two unequal watch spires and a
    # crenellated undercroft above the lake.
    block('Ashlar',0,0,-6,31,20,6.3,cut=.53)
    block('Limestone',0,0,.26,31.2,20.2,.26,cut=.6)
    for i in range(3):
        block('Limestone',0,-10.9+.36*i,i*.17,6.5-i*.41,.82,.18,cut=.08)
    block('Ashlar',0,0,.52,16.5,19,14,cut=.24)
    panel('Limestone',[(-8.25,14.42),(8.25,14.42),(0,24.2)],-9.5,9.5)
    for s in (-1,1):
        profile=[(9.25*s,13.76),(6.3*s,16.98),(0,25.25)]
        def slope(mat, start, end, layer, fine=False):
            sweep(mat,[[(u,v,z+layer+dz) for v,dz in [(-10.3,0),(10.3,0),(10.3,.28),(-10.3,.28)]]
                       for u,z in (start,end)],fine)
        for a,b in zip(profile,profile[1:]):
            slope('Slate',a,b,0)
            for j in (-1,1):
                beam('Brass',(a[0],10.29*j,a[1]+.26),(b[0],10.29*j,b[1]+.26),.24)
            for j in range(-9,10,2):
                beam('Iron',(a[0],j,a[1]+.31),(b[0],j,b[1]+.31),.085,fine=True)
        slope('Snow',profile[0],(7*s,16.24),.26)
        slope('Snow',(2.1*s,22.51),profile[-1],.29)
        steeple(s*11.95,-6.5,26 if s==-1 else 21.5)
        for j in range(4):
            y=-2.5+j*3.8
            if j: flying_buttress(s,y)
            else: panel('Limestone',[(s*8,.48),(s*10.24,.48),(s*9.56,8),(s*8,13)],y-.37,y+.37)
            block('Glass',s*8.26,y+1.57,5,.18,1.5,6.7)
            block('Iron',s*8.4,y+1.57,5,.12,.11,6.7,True)
        lancet(s*5.62,-9.5,3.4,.99,8.5)
        block('Banner',s*3.65,-9.72,2,1.31,.12,6.88)
        panel('Banner',[(s*3.65-.66,2.02),(s*3.65+.66,2.02),(s*3.65,1.17)],-9.68,-9.78)
        block('Brass',s*3.65,-9.83,4,.11,.07,4.6,True)
        block('Brass',s*3.65,-9.84,6.9,1,.07,.12,True)
        for j in (-1,1):
            lancet(s*(3.44+j*1.93),9.5,5,1.16,7,1)
    dial(0,-9.52,11.43,3)
    rose()
    lancet(0,-9.5,.55,2.07,6.6,portal=True)
    for i in range(-3,4):
        lancet(i*1.45,-9.52,15.45,.39,5.45-abs(i)*1.26)
    beam('Brass',(0,-10,25.45),(0,10,25.45),.29)
    for j in (-8,8):
        turn('Brass',0,j,[(.21,25),(.12,27.4),(.37,27.78),(.04,28.34)],8)


def meridian():
    # Armillary instrument on an octagonal gallery with a sheltered drum.
    turn('Ashlar',0,0,[(9,-4),(9,.32),(7.67,.52),(7.32,2),(6.24,2.3),
                       (6.24,12.1),(7.53,13.78)],12,angle=pi/12)
    for h,r in ((2,7.46),(11.94,6.6),(13.8,7.8)):
        turn('Limestone',0,0,[(r-.21,h-.16),(r,h),(r,h+.36)],12,angle=pi/12)
        rim('Snow',0,0,r-.63,h+.36,.69,.16,12,False,pi/12)
    for i in range(12):
        a=tau*i/12
        x,y,_=polar(0,0,6.18,a+pi/12,0)
        turn('Limestone',x,y,[(.65,.1),(.43,4),(.41,11.85),(.76,12.31)],8)
        sweep('Glass',[[polar(0,0,r,a+t,z) for t,r in ((-.113,6.04),(.113,6.04),(.113,6.2),(-.113,6.2))]
                       for z in (3.8,10.93)])
        beam('Brass',polar(0,0,6.21,a,3.8),polar(0,0,6.21,a,10.93),.082,fine=True)
        turn('Brass',x*1.17,y*1.17,[(.15,14.12),(.11,15.32),(.24,15.62)],6)
    rim('Brass',0,0,7.2,15.2,.22,.14,12,False,pi/12)
    turn('Slate',0,0,[(5.4,14.08),(4.3,15),(2.3,15.73),(.83,16.75)],20)
    for radius, tilt, turn_angle in ((6.6,.3,0),(6,1.25,.39),(5.5,1.59,1.83),(5,.84,2.2)):
        u=Vector((cos(turn_angle),sin(turn_angle),0))
        v=Vector((-sin(turn_angle)*cos(tilt),cos(turn_angle)*cos(tilt),sin(tilt)))
        n=u.cross(v)
        def orbit(a,r):
            return Vector((0,0,22.4))+(u*cos(a)+v*sin(a))*r
        sweep('Brass',[[orbit(i*tau/48,radius+dr)+n*dz for dr,dz in
                        ((-.14,-.16),(.14,-.16),(.14,.16),(-.14,.16))] for i in range(48)],loop=True)
        for j in range(24):
            beam('Iron',orbit(j*pi/12,radius),orbit(j*pi/12,radius+.39),.1,fine=True)
    turn('Brass',0,0,[(.21,15),(.17,29),(.52,29.36),(.04,30.3)])
    turn('Ice',0,0,[(.15,20.3),(1.8,21.7),(1.8,23),(.15,24.45)],16)


def gate():
    for s in (-1,1):
        x=s*5.63
        block('Ashlar',x,0,-3,4.1,5.42,13,cut=.33)
        for z in (.32,5,9.68):
            block('Limestone',x,0,z,4.41,5.74,.42,cut=.14)
        for j in (-1,1):
            lancet(x,2.71*j,5.88,.59,2.83,j)
        canopy(x,0,10.24,4.41,5.42,4)
        turn('Snow',x,0,[(4.49,10.36),(4.47,10.56),(3.44,10.91),(2.37,11.56)],4,angle=pi/4)
        for sign in (-1,1):
            for j in (-1,1):
                block('Granite',x+1.91*sign,j*2.55,.5,.47,.48,9.44,cut=.096)
                for z in (1.27,4.47,8.94):
                    block('Limestone',x+1.91*sign,j*2.55,z,.617,.624,.26,True,.093)
            block('Iron',x,sign*2.87,4.13,2.35,.19,.14)
            panel('Banner',[(x-1,4.14),(x+1,4.14),(x+1,1.96),(x,1.29),(x-1,1.96)],sign*2.82,sign*2.95)
            medallion('Brass',x,sign*2.99,2.92,.56,.068)
            panel('Brass',[(x,3.84),(x+.21,2.93),(x,1.91),(x-.21,2.93)],sign*2.96,sign*3.035,True)
            for j in (-1,1):
                beam('Iron',(x+j*1.36,sign*2.57,4),(x+j*1.36,sign*3.2,4),.109)
                lantern(x+j*1.36,sign*3.15,3,.86,False)
    for i in range(15):
        a,b=pi*i/15,pi*(i+1)/15
        def edge(t,r):
            return (r*cos(t),4.6+r*1.09*sin(t))
        panel('Ashlar' if i%2 else 'Limestone',[edge(a,3.57),edge(b,3.57),
              edge(b,4.52),edge(a,4.52)],-2.18,2.18)
        panel('Ashlar',[edge(a,4.46),edge(b,4.46),(4.46*cos(b),9.59),(4.46*cos(a),9.59)],-2.04,2.04)
    for sign in (-1,1):
        for i in range(-3,4):
            beam('Oak',(i,2.08*sign,9.33),(i,2.55*sign,10.93),.18,.2)
            beam('Larch',(i,2*sign,8.94-.16*i*i),(i,2.49*sign,9.84),.18,.2,True)
        block('Larch',0,sign*2.42,10.71,7.58,.28,.22)
        block('Snow',0,sign*2.42,10.93,7.58,.34,.12)
    block('Oak',0,0,9.36,8.16,4.7,1.1)
    block('Snow',0,0,10.45,8.21,4.77,.22)
    dial(0,-2.65,9.56,.87,True)


def build(key):
    if key=='abbey':
        abbey()
    elif key=='observatory':
        meridian()
    elif key=='gate':
        gate()
    elif key=='span':
        span()
        cutwaters()
        # Close the spandrels above each half-pier, including the end bays.
        for x in (-5.42,5.42):
            block('Ashlar',x,0,-3.66,1.155,4.69,3.36)
            block('Limestone',x,0,-.86,1.23,4.86,.31,cut=.085)
        for side in (-1,1):
            block('Snow',0,side*2.27,1.18,12,.52,.14)
            for i in range(13):
                x=-5.4+.86*i
                turn('Ice',x,side*2.48,[(.012,.74+.23*sin(i*53)),(.092,1.17)],5,True)
    elif key=='refuge':
        inn()
    elif key=='shed':
        lodge(0,0,7,5,3.64,3.15,'Slate',True,False)
        for i in range(6):
            for j in range(4-i//2):
                beam('Larch',(-2+i*.4,-2.55,.26+j*.38),(-2+i*.4,-3.94,.26+j*.38),.355)
        for x in (.85,2):
            barrel(x,-3,0,.84)
    elif key=='ruin':
        for sign in (-1,1):
            for i,h in enumerate([7.4,3.6,8.1,2.1] if sign==1 else [10,9.1,4.3,6.1]):
                x,y=sign*5.71,5-i*3.45
                turn('Ashlar',x,y,[(1.13,-2),(1.12,.56),(.92,.82),(.69,1.1),(.68,h-.31),(.91,h)],8)
                turn('Snow',x,y,[(.94,h),(.79,h+.25)],8)
                for j in range(int(h//2)):
                    rim('Limestone',x,y,.64,j*2+1.48,.13,.22,8,True)
            for i in range(6):
                x=sign*(5.55-i*.4)
                block('Ashlar',x,5,6+.74*i,1.04,1.89,1.07,cut=.13)
        for i in range(6):
            block('Limestone',-8,4-i*1.5,-1,2,1.53,2.2+.59*cos(i),cut=.18)
    elif key=='pillar':
        turn('Ashlar',0,0,[(1,-2),(1,.53),(.72,.79),(.64,4.3),(.93,4.56),(.52,4.77)],8)
        turn('Snow',0,0,[(.93,4.54),(.48,4.96)],8)
        for h in (.83,3.9):
            rim('Brass',0,0,.62,h,.13,.14,8,False)
    elif key=='lamp':
        turn('Iron',0,0,[(.41,-1.7),(.39,.41),(.13,.78),(.09,2.73),(.33,2.95)],8)
        lantern(0,0,2.92,1.17,False)
    elif key=='ice':
        for i in range(7):
            a=i*tau/7
            x,y=cos(a),sin(a)
            sweep('Ice',[[polar(x*off,y*off,r,j*tau/5,h) for j in range(5)]
                   for off,r,h in ((.48,.79,-1.78),(.97,.62,1),(1.42,.45,2.8+sin(3*i)),(1.77,.04,4+sin(3*i)))])


scene=bpy.context.scene
scene.unit_settings.system='METRIC'
assets=['abbey','span','observatory','gate','refuge','shed','ruin','pillar','lamp','ice']
audit,_=export_kit(assets,build,materials,STAGE,ROOT/'apps/web/train')
for obj in scene.objects:
    i=assets.index(obj.name[4:].split('_')[0])
    obj.location=((i%4)*50,(i//4)*43,0)
    obj.select_set(False)
scene.world=bpy.data.worlds.new('Snow sky')
scene.world.color=(.38,.48,.64)
sun=bpy.data.objects.new('Sun',bpy.data.lights.new('Winter sun','SUN'))
sun.rotation_euler=(.72,-.46,-.41)
sun.data.energy=3.7
sun.data.angle=.12
scene.collection.objects.link(sun)
camera=bpy.data.objects.new('West front',bpy.data.cameras.new('Abbey'))
camera.location=(33,-60,24)
camera.rotation_euler=(Vector((0,0,16))-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.lens=47
scene.camera=camera
scene.collection.objects.link(camera)
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets/Frostcrown.blend'))
print({k:v['triangles'] for k,v in audit.items()})
