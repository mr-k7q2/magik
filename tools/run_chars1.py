import cv2, numpy as np
from seg import *
img=cv2.imread('chars1.png'); h,w=img.shape[:2]
known=np.zeros((h,w),np.uint8); known[:85]=1; known[:, :30]=1; known[:, -25:]=1; known[1005:]=1
fg,score=segment(img,known,hi=24,lo=6); fg=clean(fg)
cv2.imwrite('chars1_fg.png',fg)

def geo_split(fg, seeds):
    L=np.zeros(fg.shape,np.uint8)
    for i,(x,y0,y1) in enumerate(seeds):
        band=np.zeros_like(fg); cv2.line(band,(x,y0),(x,y1),255,24)
        L[(band>0)&(fg>0)]=i+1
    k=np.ones((3,3),np.uint8)
    for it in range(2000):
        un=(L==0)&(fg>0)
        if not un.any(): break
        changed=False
        for i in range(len(seeds)):
            d=cv2.dilate((L==i+1).astype(np.uint8),k)
            add=(d>0)&un
            if add.any(): L[add]=i+1; un&=~add; changed=True
        if not changed: break
    return L

if __name__=='__main__':
    L=geo_split(fg,[(260,300,900),(590,350,900),(930,350,900),(1300,300,900)])
    ys,xs=np.mgrid[0:h,0:w]
    B=img[...,0].astype(int); R=img[...,2].astype(int)
    reg=(xs<485)&(ys<350)&(xs>380)
    bl=cv2.cvtColor(img,cv2.COLOR_BGR2LAB)[...,2].astype(int)
    L[(L==2)&reg&((B>R+5)|(bl<128))]=1
    for _ in range(2):
      for lab_id,other,cond in [(2,1,lambda cx:cx<480),(1,2,lambda cx:cx>470)]:
        mm=(L==lab_id).astype(np.uint8)
        n,cc,st,cen=cv2.connectedComponentsWithStats(mm,8)
        big=1+np.argmax(st[1:,4])
        for k in range(1,n):
            if k!=big and cond(cen[k][0]): L[cc==k]=other
    for i,n in enumerate(['hero','apprentice','mushroom','sniper']):
        m=np.where(L==i+1,255,0).astype(np.uint8)
        print(n,cutout(img,m,(0,0,w,h),f'../src/{n}_raw.png'))
