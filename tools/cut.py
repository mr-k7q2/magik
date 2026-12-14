import cv2, numpy as np
from seg import segment, clean
img=cv2.imread('4ca2da0f.png'); H,W=img.shape[:2]
panels={'forest':(0,0,768,342),'cave':(768,0,1536,342),'desert':(0,342,768,682),'glacier':(768,342,1536,682),'volcano':(0,682,768,1024),'space':(768,682,1536,1024)}
out={}
for name,(x0,y0,x1,y1) in panels.items():
    p=img[y0:y1,x0:x1].copy(); h,w=p.shape[:2]
    known=np.zeros((h,w),np.uint8); m=12; known[:m]=1; known[-m:]=1; known[:,:m]=1; known[:,-m:]=1
    fg,_=segment(p,known,hi=22,lo=7); fg=clean(fg,min_area=800)
    n,cc,st,cen=cv2.connectedComponentsWithStats(fg,8)
    comps=sorted([i for i in range(1,n) if st[i,4]>4000], key=lambda i: st[i,0])
    print(name,[tuple(st[i][:5]) for i in comps])
    out[name]=(p,fg,cc,st,comps)
    vis=p.copy(); vis[fg==0]=(255,0,255); cv2.imwrite(f'chk_{name}.jpg',cv2.resize(vis,None,fx=0.5,fy=0.5))
import pickle; pickle.dump({k:(v[0],v[1]) for k,v in out.items()},open('segs.pkl','wb'))
