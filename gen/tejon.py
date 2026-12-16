# Recorta los sprites propios del tejón (hechos por Max) en tiras para el juego.
import sys
from PIL import Image
import numpy as np
from scipy import ndimage
U='/mnt/user-data/uploads/Bugs Dungeon/Free pack/'
O=sys.argv[1] if len(sys.argv)>1 else 'public/bd/'
SHEETS={
 'chico':('smaller badger sprites.png',[(41,230),(284,473),(526,715)],[140,336,532,728,924,1121],186),
}
N=[4,6,6]
def clean(c):
    a=np.array(c); A=a[:,:,3]; semi=(A>0)&(A<240)
    for y in range(A.shape[0]):
        if semi[y].sum()>A.shape[1]*0.3: a[max(0,y-1):y+2][semi[max(0,y-1):y+2]]=0
    semi=(a[:,:,3]>0)&(a[:,:,3]<240)
    for x in range(A.shape[1]):
        if semi[:,x].sum()>A.shape[0]*0.3: a[:,max(0,x-1):x+2][semi[:,max(0,x-1):x+2]]=0
    al=a[:,:,3]>0
    lab,n=ndimage.label(al); sz=ndimage.sum(al,lab,range(1,n+1))
    for i,s in enumerate(sz):
        if s<150: a[lab==i+1]=0
    return Image.fromarray(a)
for tag,(f,rows,cols,w) in SHEETS.items():
    im=Image.open(U+f).convert('RGBA'); ins=6
    R=[[clean(im.crop((x+ins,y0+ins,x+w-ins,y1-ins))) for x in cols[:N[r]]] for r,(y0,y1) in enumerate(rows)]
    allf=[c for r in R for c in r]
    bb=[c.getbbox() for c in allf]
    x0=min(b[0] for b in bb);y0=min(b[1] for b in bb);x1=max(b[2] for b in bb);y1=max(b[3] for b in bb)
    s=max(x1-x0,y1-y0)+4; cx=(x0+x1)/2
    box=(round(cx-s/2),y1+2-s,round(cx-s/2)+s,y1+2)
    print(tag,box,s)
    for r,name in zip(R,['','-corre','-ataque']):
        st=Image.new('RGBA',(128*len(r),128))
        for i,c in enumerate(r): st.paste(c.crop(box).resize((128,128),Image.LANCZOS),(i*128,0))
        st.save(O+f'heroe-tejon{name}.png')
