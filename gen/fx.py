from PIL import Image
import colorsys
U='/mnt/user-data/uploads/Bugs Dungeon/Free pack/'
SP=U+'bugs/Foozle_2DC0027_Spire_EnemyPack_1_Flying/Flying/Spritesheets/'
O='/home/claude/garden-crawler/public/bd/'
def frames_row(im,row,size=64):
    out=[]
    for i in range(im.width//size):
        f=im.crop((i*size,row*size,i*size+size,row*size+size))
        if f.getbbox(): out.append(f)
    return out
def union(fr):
    bb=[f.getbbox() for f in fr if f.getbbox()]
    return min(b[0] for b in bb),min(b[1] for b in bb),max(b[2] for b in bb),max(b[3] for b in bb)
def square(box,pad=2,side=None):
    x0,y0,x1,y1=box; cx=(x0+x1)/2; cy=(y0+y1)/2
    s=side or max(x1-x0,y1-y0)+2*pad
    return (round(cx-s/2),round(cy-s/2),round(cx-s/2)+s,round(cy-s/2)+s),s
def strip(fr,box,out=64):
    st=Image.new('RGBA',(out*len(fr),out))
    for i,f in enumerate(fr):
        st.paste(f.crop(box).resize((out,out),Image.NEAREST if box[2]-box[0]<=out else Image.LANCZOS),(i*out,0))
    return st
def tint(im,h,sat=1.0,val=1.0):
    im=im.copy(); px=im.load()
    for y in range(im.height):
        for x in range(im.width):
            r,g,b,a=px[x,y]
            if not a: continue
            hh,s,v=colorsys.rgb_to_hsv(r/255,g/255,b/255)
            if s>0.12: hh=h; s=min(1,s*sat)
            v=min(1,v*val)
            r,g,b=colorsys.hsv_to_rgb(hh,s,v); px[x,y]=(int(r*255),int(g*255),int(b*255),a)
    return im
ENEM={'langosta':('Flying Locust',None),'avispa':('Firewasp',None),'escarabajo':('Clampbeetle',None),
      'cucaracha':('Clampbeetle',(0.07,0.75,0.85)),'polilla':('Voidbutterfly',None),'rey':('Voidbutterfly',(0.13,1.2,1.1))}
for name,(src,t) in ENEM.items():
    im=Image.open(SP+src+'.png').convert('RGBA')
    if t: im=tint(im,*t)
    fs=im.height//9; idle=frames_row(im,0,fs); atk=frames_row(im,3,fs); die=frames_row(im,6,fs)
    if name in('polilla','rey'): idle=[idle[0],idle[-1]]
    box,_=square(union(idle+atk+die))
    strip(idle,box).save(O+f'bicho-{name}.png'); strip(atk,box).save(O+f'bicho-{name}-ataque.png'); strip(die,box).save(O+f'bicho-{name}-muere.png')
    print(name,len(idle),len(atk),len(die),box)
TS=U+'Tiny Swords (Free Pack)/Units/'
def hero(name,idle,run,atk):
    I=[frames_row(Image.open(TS+p).convert('RGBA'),0,192) for p in (idle,run,atk)]
    box,side=square(union(I[0]+I[1]))
    strip(I[0],box).save(O+f'heroe-{name}.png'); strip(I[1],box).save(O+f'heroe-{name}-corre.png')
    big,_=square(box,side=side*2); strip(I[2],big,128).save(O+f'heroe-{name}-ataque.png')
    print(name,[len(x) for x in I],box)
hero('tejon','Blue Units/Warrior/Warrior_Idle.png','Blue Units/Warrior/Warrior_Run.png','Blue Units/Warrior/Warrior_Attack1.png')
hero('comadreja','Purple Units/Pawn/Pawn_Idle Knife.png','Purple Units/Pawn/Pawn_Run Knife.png','Purple Units/Pawn/Pawn_Interact Knife.png')
# corte: arco del ataque del guerrero (píxeles claros verdosos)
wa=frames_row(Image.open(TS+'Blue Units/Warrior/Warrior_Attack1.png').convert('RGBA'),0,192)
def slashonly(f):
    f=f.copy(); px=f.load()
    for y in range(f.height):
        for x in range(f.width):
            r,g,b,a=px[x,y]
            h,s,v=colorsys.rgb_to_hsv(r/255,g/255,b/255)
            if not(a and v>0.75 and s<0.35 and g>=r and g>=b-10): px[x,y]=(0,0,0,0)
            else: px[x,y]=(255,255,255,a)
    return f
sl=[slashonly(f) for f in wa[1:]]
box,_=square(union(sl))
strip(sl,box,96).save(O+'fx-corte.png')
ex=frames_row(Image.open(U+'Tiny Swords (Free Pack)/Particle FX/Explosion_01.png').convert('RGBA'),0,192)
box,_=square(union(ex)); strip(ex,box,64).save(O+'fx-golpe.png')
du=frames_row(Image.open(U+'Tiny Swords (Free Pack)/Particle FX/Dust_01.png').convert('RGBA'),0,64)
box,_=square(union(du)); strip(du,box,48).save(O+'fx-polvo.png')
