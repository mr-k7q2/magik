import cv2, numpy as np
img=cv2.imread('wand.png'); h,w=img.shape[:2]
fg=cv2.imread('fg.png',0)
b,g,r=[img[...,i].astype(int) for i in range(3)]
rows=np.arange(h)[:,None]
beige=(r>150)&(g>130)&(b>110)&(r-b>5)&(r-b<60)&(np.abs(g-(r+b)/2)<18)
fg[(beige)&(rows>855)]=0
fg=cv2.morphologyEx(fg,cv2.MORPH_OPEN,np.ones((3,3),np.uint8))
def geo_split(fg, seeds):
    L=np.zeros(fg.shape,np.uint8)
    for i,(x0,y0,x1,y1) in enumerate(seeds):
        band=np.zeros_like(fg); cv2.line(band,(x0,y0),(x1,y1),255,30); L[(band>0)&(fg>0)]=i+1
    k=np.ones((3,3),np.uint8)
    for it in range(4000):
        un=(L==0)&(fg>0)
        if not un.any(): break
        ch=False
        for i in range(len(seeds)):
            d=cv2.dilate((L==i+1).astype(np.uint8),k); add=(d>0)&un
            if add.any(): L[add]=i+1; un&=~add; ch=True
        if not ch: break
    return L
xs=[150,405,640,880,1105,1330,1575,1790]
L=geo_split(fg,[(x,480,x,700) for x in xs])
np.save('L.npy',L); cv2.imwrite('fg2.png',fg)
cols=[(255,0,0),(0,255,0),(0,0,255),(255,255,0),(255,0,255),(0,255,255),(128,0,255),(255,128,0)]
vis=img.copy()
for i,c in enumerate(cols): vis[L==i+1]=(vis[L==i+1]*0.5+np.array(c)*0.5).astype(np.uint8)
vis[fg==0]=(30,30,30); cv2.imwrite('split.jpg',cv2.resize(vis,None,fx=0.5,fy=0.5))
