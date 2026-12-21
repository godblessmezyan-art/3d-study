"""Eastern marches. Blender 5.1, metres, local -Y faces the visitor."""
import bpy
import runpy
import sys
from pathlib import Path
from random import Random
from math import pi,tau,sin,cos
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[1]
STAGE=ROOT/'.tmp/marches'
STAGE.mkdir(parents=True,exist_ok=True)
if str(ROOT/'scripts') not in sys.path:
    sys.path.insert(0,str(ROOT/'scripts'))
from skybound_masonry import (sweep,block,beam,panel,polar,turn,rim,canopy,lantern,
                               lodge,barrel,gallery,export_kit)
common=runpy.run_path(str(ROOT/'scripts/bake-skybound-saints.py'))
pillar,rose,ogive,pennon,circle,orb,foliage=[common[k] for k in
    ('pillar','rose','ogive','pennon','circle','orb','foliage')]
sides=(-1,1)
palette=dict(common['palette'],Plaster='f5e7c4',Ivy='38864b',Copper='ba6d37',Rose='ff8da1',
             Violet='c49cf6',Leaf='74b54f',Pine='16624c',Ivory='fff3d7',Lagoon='219caa')

def string(mat,path,width,fine=False):
    for p,q in zip(path,path[1:]):
        beam(mat,p,q,width,fine=fine)

def oval(mat,x,y,z,rx,ry,rz,fine=False,n=16):
    rings=[]
    for a in [-1.53,-1.18,-.82,-.42,0,.42,.82,1.18,1.53]:
        rings.append([(x+rx*cos(a)*cos(i*tau/n),y+ry*cos(a)*sin(i*tau/n),z+rz*sin(a)) for i in range(n)])
    sweep(mat,rings,fine)

def spire(x,y,h,r):
    turn('Limestone',x,y,[(r*1.11,-3),(r*1.11,2),(r,2.5),(.88*r,h-1.3),(1.04*r,h)],12)
    for z in (2.5,h*.48,h-1.2):
        rim('Brass',x,y,r*.86,z,.22*r,.34,12,False)
    for i in range(8):
        u,v,_=polar(x,y,.82*r,i*pi/4,h)
        pillar(u,v,h,3.6,.16*r,detail=False)
    lantern(x,y,h,2.6,False)
    canopy(x,y,h+3.65,1.42*r,2.46*r)

def battlements(x,y,z,w,d,n):
    block('Limestone',x,y,z,w+.32,d+.32,.39,cut=.15)
    for i in range(n):
        u=x+w*((i+.5)/n-.5)
        block('Ashlar',u,y,z+.39,w/n*.59,d,.99,cut=.08)
        block('Pale',u,y,z+1.33,w/n*.65,d+.16,.16,True,cut=.07)

def wall():
    block('Ashlar',0,0,-4,12,2.2,10)
    block('Limestone',0,0,.2,12,2.57,.78)
    for s in sides:
        for u in (-4,0,4):
            block('Limestone',u,s*1.14,-.35,.8,.6,6.35,cut=.13)
            block('Brass',u,s*1.15,4.85,1,.75,.16,True)
            block('Iron',u+1,s*1.11,3,.2,.14,1.34,True)
    battlements(0,0,6,12,2.2,7)

def tower():
    turn('Ashlar',0,0,[(4.75,-4),(4.75,2.4),(4,3.2),(4,11.3),(4.85,12.1),(4.85,13.4)],12)
    for h in (3,7.4,11.71,13.32):
        rim('Limestone',0,0,3.87,h,1 if h>9 else .48,.42,12,False)
    for j in range(12):
        a=j*tau/12
        beam('Iron',polar(0,0,4,a,8.55),polar(0,0,4,a,10.41),.32)
        beam('Limestone',polar(0,0,4,a,10.9),polar(0,0,4.65,a,12.06),.63,fine=True)
        u,v,_=polar(0,0,4.12,a,0)
        turn('Limestone',u,v,[(.31,13.4),(.27,16.4)],8)
    canopy(0,0,16.36,5.7,10.4,12)
    lantern(0,0,13.38,2.41,False)

def arch(x,y,z,r,d,mat='Ashlar'):
    for i in range(19):
        a=(i+.012)*pi/19
        b=(i+.988)*pi/19
        q=r*(1.31 if i==9 else 1.22)
        panel('Brass' if i==9 else mat,[(x+k*cos(t),z+k*sin(t)) for k,t in
               [(r,a),(r,b),(q,b),(q,a)]],y-d,y+d)

def gateway():
    for s in sides:
        spire(s*5.88,0,10.3,2.1)
        pennon(s*5.86,-2.39,3.7,6.4)
    arch(0,0,4,3.71,1.16,'Limestone')
    block('Ashlar',0,0,8.56,10.6,3.4,2.3,cut=.24)
    battlements(0,0,10.8,10.6,3.4,6)
    rose(0,-1.87,9.68,1.02)

def chapel():
    block('Ashlar',0,0,-4,20,14,5,cut=.7)
    block('Limestone',0,0,.9,18.2,12.7,10,cut=.36)
    for s in sides:
        spire(7.45*s,-4.81,15.2,2.17)
        for i in range(4):
            ogive(s*(1.4+i*1.91),-6.42,2.12,.71,6.46)
        for j in (-3,1,5):
            block('Ashlar',s*9,j,.14,1.44,1.36,11,cut=.24)
            beam('Brass',(s*9,j,11),(s*6.5,j,13.15),.17,fine=True)
    turn('Pale',0,0,[(7.41,10.83),(7,12),(6.56,17)],16)
    for j in range(16):
        x,y,_=polar(0,0,6.92,tau*j/16,0)
        pillar(x,y,11,6.21,.43,detail=False)
    turn('Slate',0,0,[(7.9,17),(7.89,17.37),(7,20),(5.6,22.6),(2,24.33)],24)
    for j in range(12):
        string('Brass',[polar(0,0,r,j*pi/6,h) for r,h in [(8,17.5),(7.08,20),(5.7,22.6),(2,24.5)]],.17)
    spire(0,0,25.5,2.25)
    block('Limestone',0,-6.55,.52,7.51,2.37,12.9)
    panel('Limestone',[(-3.76,13.4),(3.76,13.4),(0,17.6)],-7.75,-5.35)
    ogive(0,-7.88,.15,2.19,6.7,'Walnut')
    rose(0,-7.97,10.4,2.74)

def guild(interior=False):
    lodge(0,0,10.8,8,10.23,4.2,'Slate',False,interior=interior)
    gallery(0,-4.44,3.55,8.34,3 if interior else 4)
    for x in (-2.6,2.6):
        block('Plaster',x,-2.55,10.08,2.62,2.7,1.96)
        canopy(x,-2.55,12,2.14,2.15,4)
        ogive(x,-3.97,10.46,.54,1.47,'Glass',True)
    pennon(4.9,-4.82,4,6.46)
    barrel(-4.25,-5,.04,.95)

def chalet():
    lodge(0,0,11.9,9,7.48,5.18,'Slate')
    gallery(0,-5.26,3.63,11.66,7)
    for i in range(9):
        x=(i-4)*1.36
        beam('Oak',(x,-4.3,6.87),(x,-6.89,6.21),.23)
        beam('Oak',(x,-4.38,5.67),(x,-6.66,6.29),.16,fine=True)
    for s in sides:
        beam('Brass',(s*6.53,-5.42,7.14),(s*6.53,0,12.96),.16,fine=True)
        barrel(4*s,-5,.15,1.24)
        lantern(5.38*s,-6.15,4.81,.93,False)
    sweep('Clay',[[(x,y,z) for x,z in [(-7,h-.24),(7,h-.24),(7,h),(-7,h)]]
                  for y,h in [(-4.31,7.29),(-6.99,6.41)]])

def stall():
    for x in sides:
        for y in sides:
            beam('Oak',(2.1*x,1.36*y,-.33),(2.1*x,1.36*y,2.72),.14)
        barrel(x*1.94,-1.39,0,.83)
    block('Walnut',0,-.96,0,4.65,1.12,.98,cut=.1)
    for j in range(9):
        x=(j-4)*.56
        sweep('Wine' if j%2 else 'Silk',[[(x+i,y,z+k) for i,k in [(-.28,0),(.28,0),(.28,.12),(-.28,.12)]]
              for y,z in [(-1.82,2.16),(-1.75,2.54),(0,3.52),(1.7,2.56)]])
        for l in range(3):
            orb(('Rose','Leaf','Dawn')[j%3],x*.76,-1.31+l*.28,1.08,.15,True,6)

def ledge():
    block('Ashlar',0,0,-6,12,1.12,5.96)
    block('Oak',0,.48,-.23,12,2,.29)
    for i in range(6):
        x=2*i-5
        beam('Oak',(x,-.43,-5.58),(x,-.48,1.12),.28)
        beam('Larch',(x,-.58,-2.9),(x,-.75,-.24),.26,fine=True)
        for j in range(4):
            block('Larch',x-1+j*.5,.44,.04,.471,2,.082,True)
    for z in (.41,1.06):
        beam('Larch',(-6,-.48,z),(6,-.48,z),.15)

def lamp():
    turn('Ashlar',0,0,[(.48,-.56),(.48,.38),(.25,.68)],8)
    turn('Iron',0,0,[(.21,.55),(.12,3.05),(.34,3.25)],8)
    lantern(0,0,3.23,1.07,False)
    rim('Brass',0,0,.12,2.84,.081,.16,8)

def skybridge():
    # Twin belfries and a parabolic chain over the original eight arches.
    for end in sides:
        y=end*36
        for s in sides:
            x=s*3.57
            spire(x,y,21.3,1.54)
            beam('Ashlar',(s*2.18,y,-5.5),(x,y,1),1.9,2.34)
            pennon(x,y-1.8,8.7,8.7)
            beam('Brass',(x,y,21),(s*2.29,end*47.6,1.25),.21)
        arch(0,y,15.8,2.14,1.02,'Limestone')
        block('Limestone',0,y,18.3,7.1,2.2,1.72,cut=.26)
        rose(0,y-1.16,19.11,.87)
    for s in sides:
        def chain(t):
            return (s*(2.45+1.12*t*t),36*t,9+12*t*t)
        string('Brass',[chain(i/26) for i in range(-26,27)],.25)
        for j in range(-11,12):
            p=chain(j/12)
            beam('Brass',(2.31*s,p[1],1.09),p,.11, fine=True)
            orb('Glass',*p,.265,True,8)

def lotus():
    # Gold openwork over the existing Silvermere rotunda. The causeway
    # enters from the east, leaving the central floor accessible.
    for s in sides:
        circle('Brass',(s*.98,.74,14.21),8.71,.34,.22,s*.31,.14,n=64)
    for j in range(12):
        a=j*pi/6
        if abs(sin(a))<.2:
            continue
        u,v,_=polar(0,0,8,a,0)
        turn('Limestone',u,v,[(.61,-3.9),(.5,.09),(.33,.73),(.55,.94)],8)
        lantern(u,v,.94,.96,False)
        for k in range(3):
            b=a+(k-1)*.14
            rings=[]
            for z,r,w in [(-.42,7.76,.51),(.36,8.5,.79),(1.17,9.1,.69),(2.12,9.33,.035)]:
                rings.append([polar(0,0,r+t,b+q*w/9,z) for t,q in [(0,1),(.23,1),(.23,-1),(0,-1)]])
            sweep('Ivory' if k==1 else 'Jade',rings,k!=1)
        for s in sides:
            u,v,_=polar(0,0,8.84,a+.074*s,0)
            orb('Glass',u,v,.84,.17,True,8)

def garden():
    rand=Random(55641)
    turn('Limestone',0,0,[(21,-3),(21,.36),(19.5,.54),(19.5,1.05)],40)
    turn('Lagoon',0,0,[(19,1.05),(19,1.21)],40)
    rim('Brass',0,0,18.61,1.13,.45,.27,40,False)
    def terrace(x,y,z,r,n):
        turn('Limestone',x,y,[(.18*r,z-4),(.46*r,z-3),(.88*r,z-1.84),(r,z-.38),(r,z)],n)
        for h,radius in ((-.52,r),(-2.37,.735*r)):
            rim('Brass',x,y,radius,z+h,.31,.29,n,False)
        turn('Moss',x,y,[(r-.24,z-.05),(r-.4,z+.46)],n)
        for j in range(n):
            a=j*tau/n
            u,v,_=polar(x,y,r-.51,a,0)
            foliage(rand,(u,v,z+.81),1.69,'Ivy' if j%2 else 'Leaf')
            for k in range(5):
                foliage(rand,(u+rand.uniform(-1,1),v+rand.uniform(-1,1),z+1.63),.43,
                        ['Rose','Violet','Silk'][(j+k)%3],True)
            if j%2==0:
                for k in range(rand.randint(4,11)):
                    U,V,_=polar(x,y,r+.33+.24*sin(k),a,0)
                    foliage(rand,(U,V,z-.45*k),.88-.032*k,'Ivy')
            if j%3==0:
                U,V,_=polar(x,y,r-2.38,a,0)
                turn('Pine',U,V,[(.32,z),(.94,z+1.33),(.81,z+3.9),(.04,z+7.1)],8)
    for i in range(6):
        a=i*tau/6
        x,y,_=polar(0,0,15,a,0)
        h=10+(i%3)*4
        pillar(x,y,1.17,h-4,1.54)
        terrace(x,y,h,6.28,14)
        for j in sides:
            p=polar(x,y,3.55,a+j*pi/3,h)
            string('Lagoon',[(p[0]+k*.06*cos(a),p[1]+k*.06*sin(a),h-k) for k in range(h)],.27,True)
    pillar(0,0,1.1,21.12,3.83)
    terrace(0,0,25.1,12,28)
    for i in range(8):
        u,v,_=polar(0,0,5.82,i*pi/4,0)
        pillar(u,v,25.32,7.32,.46)
    canopy(0,0,32.63,7.46,9.4,8,'Jade')

def fort():
    # Gate court, flanking watch towers and a higher keep behind the curtain.
    for s in sides:
        for t in sides:
            x,y=s*27,t*18
            turn('Ashlar',x,y,[(6.65,-5),(6.6,3.2),(5.8,5.4),(5.5,17),(6.77,18.51),(6.77,20)],12)
            for h in (5.35,12.8,19.3):
                rim('Limestone',x,y,5.31,h,1.54 if h>18 else .74,.63,12,False)
            for j in range(12):
                a=j*pi/6
                beam('Iron',polar(x,y,5.71,a,8),polar(x,y,5.68,a,11.23),.47)
                u,v,_=polar(x,y,6.11,a,0)
                block('Pale',u,v,19.88,1.64,1.64,1.79,cut=.21)
                beam('Limestone',polar(x,y,5.52,a,16.27),polar(x,y,6.8,a,18.88),.69, fine=True)
            canopy(x,y,21,5.33,7.22,12)
            pennon(x,y-6.25,8.46,8.26)
        block('Ashlar',s*27,0,-3,3.81,37,15)
        block('Limestone',s*27,0,11.88,4.36,36,.53)
        for i in range(-5,6):
            block('Ashlar',s*27,i*2.6,12.4,3.7,1.57,1.6,cut=.1)
        block('Ashlar',0,18*s,-4,54,3.68,16)
        battlements(0,18*s,12,54,4.15,22)
        for i in range(-2,3):
            block('Limestone',i*9,19.94*s,0,1.18,1.2,12.36,cut=.11)
        spire(s*7.78,-20.6,15,3.54)
        pennon(s*7.78,-24.55,6.7,8)
    block('Limestone',0,3,-2,30,24,27,cut=2.15)
    battlements(0,-8.97,25,31,2.2,13)
    for i in range(-3,4):
        ogive(3.65*i,-9.23,15,1.16,7.46)
    for x in [-11,11]:
        spire(x,8,26,4.66)
    spire(0,2,32,3.12)
    block('Walnut',0,-20.71,.01,9,2.2,10,cut=.14)
    arch(0,-21.44,6,4.47,1.14,'Limestone')
    for i in range(-5,6):
        block('Iron',.73*i,-22.02,.16,.14,.23,6+3.8*cos(i*.24),True)
    for z in (1,4,6.06):
        block('Brass',0,-22.14,z,8.45,.32,.25,True)

def port():
    # Mooring gallery, twin winches, gas cells and a suspended passenger keel.
    block('Ashlar',0,0,-4,54,21,6,cut=3)
    block('Limestone',0,0,1.92,55,22,.66,cut=3.2)
    for i in range(6):
        block('Pale',0,-12.6+i*.48,i*.43,11,.59,.45)
    for i in range(-5,6):
        pillar(i*4.51,-6.14,2.53,6.52,.58)
        if i<5:
            arch(i*4.51+2.26,-6.14,6.42,1.96,.41,'Limestone')
    block('Walnut',0,0,9,49.2,14,.71,cut=1)
    for s in sides:
        spire(22*s,0,15,3.02)
        pennon(22*s,-3.55,9.62,6.4)
        for i in range(4):
            barrel(8*s+i*1.27*s,-8,2.61,1.24)
        for y in sides:
            beam('Brass',(22*s,2*y,16),(18*s,4*y,31),.18)
    block('Walnut',0,0,20.24,25,5.8,3.37,cut=2.24)
    block('Brass',0,0,19.84,24.14,5.33,.54,cut=2.24)
    for s in sides:
        for i in range(-6,7):
            block('Glass',i*1.64,2.9*s,21.16,1.13,.14,1.73,cut=.1)
            block('Brass',i*1.64,2.91*s,20.81,1.43,.33,.11,True)
        for j in (-10,-6,0,6,10):
            beam('Iron',(j,2.52*s,23.3),(j,7.41*s,34),.19)
    # A ribbed, tapered envelope with a narrow golden bow and swallow fins.
    def cell(a,t,bias=0):
        return (30.24*cos(a), (9.87*sin(a)+bias)*cos(t),36.8+(10.43*sin(a)+bias)*sin(t))
    for j in range(24):
        a=j*pi/24+.002
        b=(j+1)*pi/24-.002
        def ring(t):
            return [cell(t,k*tau/32) for k in range(32)]
        sweep('Brass' if j in (0,1,5,11,12,18,22,23) else 'Wine' if j in (2,3,4,19,20,21) else 'Silk',
              [ring(a),ring((a+b)/2),ring(b)])
    for j in range(16):
        string('Brass',[cell(.015+i*(pi-.03)/32,j*pi/8,.09) for i in range(33)],.16,True)
    for s in sides:
        panel('Wine',[(-29,36.8),(-32.1,36.8+12*s),(-27,36.8+12*s),(-15,36.8+4*s)],-.55,.55)
        string('Brass',[(-29,0,36.8),(-32.1,0,36.8+12*s),(-27,0,36.8+12*s),(-15,0,36.8+4*s)],.68)
        beam('Jade',(-18,0,36.8),(-29,14*s,36.8),4,1)
        circle('Brass',(0,9.82*s,36.8),3.64,.39,.16)
        panel('Jade',[(0,42),(2,36.8),(0,31.6),(-2,36.8)],9.79*s,10.13*s)
    orb('Brass',30.2,0,36.8,1.22)

def goddess():
    for j in range(13):
        radius=12.6-.37*j
        turn('Limestone' if j%3 else 'Ashlar',0,0,[(radius,-3 if not j else j*.64),(radius,(j+1)*.64)],24)
    for i in range(12):
        u,v,_=polar(0,0,10.96,i*pi/6,0)
        turn('Pale',u,v,[(.55,2.07),(.36,4.5),(.65,4.98)],8)
        lantern(u,v,4.97,1.55,False)
    # Pleats run from the hem to the gathered sash. Slight contrapposto,
    # with the weight on the left leg.
    profile=[(8.3,8,5.37,.12),(10,7.4,5.1,.07),(20,5.66,3.41,.61),
             (28,4.32,3.02,1.07),(32,4.42,3.32,.64),(35,3.32,2.67,.26),
             (39,4.53,3.34,-.16),(41,5.76,2.83,-.22),(42.2,4.91,2.49,-.28),(43.16,1.62,1.65,-.33)]
    def drape(i,j):
        a=tau*i/104+.17*sin(j*.73)
        z,w,d,dx=profile[j]
        f=1+(.08 if j<6 else .028)*cos(13*tau*i/104)
        return (dx+f*w*cos(a),f*d*sin(a),z)
    sweep('Ivory',[[drape(i,j) for i in range(104)] for j in range(len(profile))])
    for i in range(0,104,8):
        string('Brass',[drape(i,j) for j in range(6)],.13,True)
    turn('Brass',.32,0,[(4.37,34.1),(4.11,35.2),(4.31,35.62)],32)
    turn('Ivory',-.33,0,[(1.92,41.68),(1.36,44.6),(1.83,46.53)],16)
    oval('Brass',-.33,.81,47.88,3.93,4,4.51)
    oval('Ivory',-.33,-.81,47.7,3.18,3.12,4.06,n=26)
    for s in sides:
        oval('Copper',-.33+s*1.22,-3.66,47.66,.63,.085,.105,True)
        beam('Brass',(-.33+s*.53,-3.84,48.26),(-.33+s*1.97,-3.47,48.5),.19, fine=True)
        for i in range(3):
            string('Brass',[(-.33+s*(1.14+i),-2.01,50.92),(-.33+s*(2.86+i*.42),-2.26,48),
                             (-.33+s*(2.74+i*.73),-1.96,44),(-.33+s*(3.7+i*.49),-.87,41)],.91)
        # Layered carved feathers radiate behind the shoulders.
        for i in range(7):
            x=s*(19.5-1.06*i)
            h=56-i*3.87
            panel('Pale' if i%2 else 'Ivory',[(s*1.94,39-i*1.58),(s*2.4,44-i*1.8),
                 (x,h),(x-s*.87,h-4.41),(x-s*4.62,h-7.75)],3+i*.19,4.43+i*.19)
            beam('Brass',(s*3,2.84+i*.19,40.76-i*1.77),(x,2.84+i*.19,h),.42)
    oval('Pale',-.33,-3.91,47.21,.31,.51,.84)
    oval('Copper',-.33,-3.57,46.28,.65,.13,.117,True)
    circle('Brass',(-.33,5.4,48.4),8.61,.52,.22,n=64)
    for i in range(24):
        a=i*pi/12
        def ray(r): return (-.33+r*cos(a),5.37,48.4+r*sin(a))
        beam('Brass',ray(8.98),ray(12.15 if i%3==0 else 10.27),.37)
    for j in range(7):
        a=(j-3)*.404
        x=-.33+3.21*sin(a)
        y=-.32-3.26*cos(a)
        turn('Brass',x,y,[(.64,49.86),(.5,51.3),(.04,54.44-abs(j-3)*.8)],8)
    for s in sides:
        arm=[(s*4.82,0,40.59),(s*7.93,-1.56,38 if s<0 else 42),
             (s*10.61,-3.5,35 if s<0 else 46),(s*12.73,-5.21,32 if s<0 else 50)]
        common['branch'](arm,[2.46,1.91,1.43,1.04],'Ivory',16)
        for i in range(2):
            beam('Brass',Vector(arm[3]).lerp(Vector(arm[2]),.14+i*.16),
                 Vector(arm[3]).lerp(Vector(arm[2]),.22+i*.16),2.37)
        x,y,z=arm[-1]
        oval('Ivory',x,y,z,1.81,1.33,1.07)
        for i in range(4):
            beam('Ivory',(x+s*.28,y+i*.52-.78,z),(x+2.33*s,y+i*.55-.88,z+.48*s),.47,fine=True)
    # A chalice of dawn and a ceremonial staff.
    turn('Brass',12.7,-5.21,[(1.25,50.47),(3.22,52.12),(3.24,52.6),(1.47,53.21)],16)
    turn('Glass',12.7,-5.21,[(1.33,53),(2.69,55),(2.28,56.71),(.42,59.12),(.07,62.4)],16)
    turn('Limestone',-12.73,-5.21,[(1.31,-1),(1.31,.86),(.76,1.72),(.51,3.68)],12)
    turn('Brass',-12.73,-5.21,[(.53,3.15),(.31,42),(.82,42.8)],12)
    circle('Brass',(-12.73,-5.21,45.14),2.37,.28,.28)
    orb('Jade',-12.73,-5.21,45.14,1.32)
    # Ceremonial mantle with a sun clasp, breast chain and long sash.
    for s in sides:
        for i in range(3):
            string('Brass',[(s*4.12,-1.84,41.97-i*.52),(s*2.46,-2.76,40.12-i*.51),
                            (0,-3.52,38.66-i*.45)],.19)
    circle('Brass',(0,-3.64,38),1.21,.29,.23)
    oval('Jade',0,-3.64,38,1.17,.53,1.17)
    panel('Jade',[(-1.65,34.2),(1.65,34.2),(1.13,19.1),(0,15.9),(-1.13,19.1)],-4.25,-3.66)
    for s in sides:
        string('Brass',[(s*1.65,-4.29,34.2),(s*1.13,-4.29,19.1),(0,-4.29,15.9)],.18)
    panel('Ivory',[(0,33),(.82,26),(0,19.7),(-.82,26)],-4.45,-4.24)

def parterre():
    # Boxed rose beds with a clipped lime crown.
    rand=Random(2861)
    turn('Ashlar',0,0,[(1.62,-.45),(1.72,.43),(1.82,.56)],10)
    rim('Limestone',0,0,1.63,.51,.26,.23,10,False)
    turn('Oak',0,0,[(.43,.44),(.34,2.26),(.16,5.23)],8)
    for j in range(8):
        a=j*pi/4
        q=polar(0,0,1.91,a,4.4+rand.random()*1.93)
        beam('Oak',(0,0,2.81),q,.21)
        foliage(rand,q,2.27,'Pine' if j%3 else 'Ivy')
        foliage(rand,polar(0,0,1.04,a,.93),.86,'Moss')
        for k in range(4):
            foliage(rand,polar(0,0,1.31,a+k*.196,1.34),.34,'Rose' if k%2 else 'Silk',True)
    foliage(rand,(0,0,6.47),2.92,'Leaf')

def fir():
    rand=Random(932)
    turn('Walnut',0,0,[(.41,-1),(.22,4.5),(.05,10.4)],7)
    for i in range(7):
        r=2.1-i*.24
        h=2+i*1.27
        turn('Pine' if i<5 else 'Ivy',0,0,[(r*.4,h-.2),(r,h),(r*.24,h+2.51)],9,angle=i)
        for j in range(7):
            a=j*tau/7+i
            foliage(rand,polar(0,0,.83*r,a,h+.26),.44*r,'Ivy' if i%3 else 'Pine',True)
    for k in range(7):
        foliage(rand,polar(0,0,.78,k*tau/7,.45),.86,'Moss')

def square():
    # Flush flagstone medallion. Narrow rings and eight compass points.
    turn('Ashlar',0,0,[(7.84,-.35),(7.84,.064)],32)
    turn('Limestone',0,0,[(6.95,.054),(6.95,.083)],32)
    for r in (5.4,6.87,7.61):
        rim('Brass',0,0,r,.064,.12,.049,48,False)
    for i in range(16):
        a=i*pi/8
        points=[(.38,a-.27),(1.55,a-.17),(6.44 if i%2==0 else 4.18,a),(1.55,a+.17),(.38,a+.27)]
        sweep('Jade' if i%2==0 else 'Brass',[[polar(0,0,r,t,h) for r,t in points] for h in (.079,.115)])
        beam('Pale',polar(0,0,1.56,a,.127),polar(0,0,5.81 if i%2==0 else 3.76,a,.127),.085,fine=True)
    turn('Brass',0,0,[(.88,.09),(.88,.135)],16)

layout=dict(garden=(-94,37),port=(-15,45),goddess=(56,42),fort=(103,-30),
            skybridge=(-110,-55),lotus=(-62,-44),chapel=(-21,-38),
            guild=(6,-32),chalet=(26,-32),tower=(51,-32),gateway=(8,-56),
            ledge=(-24,-63),stall=(31,-55),lamp=(46,-55),wall=(61,-55),
            parterre=(35,-10),fir=(22,-10),square=(-44,-10))

def bake():
    if not bpy.app.background:
        raise RuntimeError('Use Blender in background mode')
    original=bpy.context.window.scene
    owned=set(bpy.data.user_map())
    scene=bpy.data.scenes.new('圣辉王国 · 东行驿道')
    bpy.context.window.scene=scene
    try:
        materials=common['craft_materials'](palette)
        valley={'lotus','skybridge'}
        audit,_=export_kit(list(layout),lambda k:globals()[k](),materials,STAGE,ROOT/'apps/web/train',
                           {'eastroad':set(layout)-valley,'crossings':valley})
        for obj in scene.objects:
            key=obj.name[4:].split('_')[0]
            obj.location=(*layout[key],0)
            obj.select_set(False)
        common['studio']()
        scene.camera.data.ortho_scale=314
        scene.render.filepath=str(STAGE/'review.png')
        bpy.context.view_layer.update()
        for image in set(bpy.data.images)-owned:
            if image.source=='FILE' and image.filepath and not image.packed_file:
                image.pack()
        bpy.data.libraries.write(str(ROOT/'assets/Eastroad.blend'),{scene},compress=True)
        return {name:row['triangles'] for name,row in audit.items()}
    finally:
        bpy.context.window.scene=original
        bpy.data.batch_remove(ids=list(set(bpy.data.user_map())-owned))

if __name__=='__main__':
    result=bake()
    print(result)
