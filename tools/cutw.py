import cv2, numpy as np
from seg import segment, clean
img=cv2.imread('wand.png'); h,w=img.shape[:2]
known=np.zeros((h,w),np.uint8); known[:300]=1; known[1000:]=1; known[:, :8]=1; known[:, -8:]=1
fg,score=segment(img,known,hi=22,lo=7)
# own clean: remove specks, fill only small holes (big enclosed gaps between figures are background)
n,cc,st,_=cv2.connectedComponentsWithStats(fg,8); out=np.zeros_like(fg)
for i in range(1,n):
    if st[i,4]>=600: out[cc==i]=255
inv=cv2.bitwise_not(out); n,cc,st,_=cv2.connectedComponentsWithStats(inv,4)
for i in range(1,n):
    x,y,ww,hh,a=st[i]
    if x>0 and y>0 and a<350: out[cc==i]=255
fg=cv2.morphologyEx(out,cv2.MORPH_OPEN,np.ones((3,3),np.uint8))
cv2.imwrite('fg.png',fg)
vis=img.copy(); vis[fg==0]=(255,0,255); cv2.imwrite('fgvis.jpg',cv2.resize(vis,None,fx=0.5,fy=0.5))
