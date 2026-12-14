import cv2, numpy as np, pickle
from seg import segment, clean
img=cv2.imread('4ca2da0f.png')
panels={'forest':(0,0),'cave':(768,0),'desert':(0,342),'glacier':(768,342),'volcano':(0,682),'space':(768,682)}
cols={'floor':(26,264),'wall':(264,532),'brk':(532,758)}
segs=pickle.load(open('segs.pkl','rb'))
def tight(rgba):
    ys,xs=np.nonzero(rgba[...,3]>20); return rgba[ys.min():ys.max()+1, xs.min():xs.max()+1]
def defringe(rgba):
    a=rgba[...,3].astype(np.float32)/255; edge=(a>0.02)&(a<0.95)
    blur=cv2.GaussianBlur(rgba[...,:3].astype(np.float32)*a[...,None],(0,0),3); ws=cv2.GaussianBlur(a,(0,0),3)[...,None]+1e-4
    rgb=rgba[...,:3].astype(np.float32); rgb[edge]=(blur/ws)[edge]; rgba[...,:3]=np.clip(rgb,0,255).astype(np.uint8); return rgba
def kill_shadow(rgba):
    b,g,r=[rgba[...,i].astype(int) for i in range(3)]; h=rgba.shape[0]
    beige=(r>170)&(g>150)&(b>130)&(r-b>8)&(r-b<55)&(abs(g-(r+b)/2)<16)
    rows=np.arange(h)[:,None]; rgba[...,3][beige&(rows>h*0.75)]=0
    m=(rgba[...,3]>40).astype(np.uint8); n,cc,st,_=cv2.connectedComponentsWithStats(m,8); big=1+np.argmax(st[1:,4])
    for k in range(1,n):
        if st[k,4]<st[big,4]*0.01: rgba[...,3][cc==k]=0
    return rgba
for name,(px,py) in panels.items():
    p,fg=segs[name]; h,w=p.shape[:2]
    for item,(c0,c1) in cols.items():
        sub=p[:,c0:c1]
        if name=='glacier':
            m=np.zeros(sub.shape[:2],np.uint8); bgd=np.zeros((1,65)); fgd=np.zeros((1,65))
            ys,xs=np.nonzero(fg[:,c0:c1]>0)
            rect=(6, 20, sub.shape[1]-12, h-40)
            cv2.grabCut(sub,m,rect,bgd,fgd,6,cv2.GC_INIT_WITH_RECT)
            a=np.where((m==1)|(m==3),255,0).astype(np.uint8)
            a=cv2.morphologyEx(a,cv2.MORPH_OPEN,np.ones((5,5),np.uint8))
        else:
            a=fg[:,c0:c1].copy()
        n,cc,st,_=cv2.connectedComponentsWithStats(a,8)
        big=1+np.argmax(st[1:,4]); keep=np.zeros_like(a)
        for k in range(1,n):
            if st[k,4]>st[big,4]*0.05: keep[cc==k]=255
        # fill holes
        inv=cv2.bitwise_not(keep); n2,cc2,st2,_=cv2.connectedComponentsWithStats(inv,4)
        for k in range(1,n2):
            x,y,ww,hh,ar=st2[k]
            if x>0 and y>0 and x+ww<keep.shape[1] and y+hh<keep.shape[0]: keep[cc2==k]=255
        a=cv2.GaussianBlur(keep,(0,0),1.0)
        rgba=np.dstack([sub,a]); rgba=kill_shadow(defringe(tight(rgba)))
        rgba=tight(rgba)
        cv2.imwrite(f'raw_{name}_{item}.png',rgba)
        print(name,item,rgba.shape)
