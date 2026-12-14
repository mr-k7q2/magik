import cv2, numpy as np, sys
sys.path.insert(0,'.')
from seg import segment, clean, cutout
import importlib.util
spec=importlib.util.spec_from_file_location('rc','run_chars1.py')
src=open('run_chars1.py').read().split("if __name__")[0].split("img=cv2.imread")[0]
exec(src)  # imports only
def geo_split(fg, seeds):
    L=np.zeros(fg.shape,np.uint8)
    for i,(x0,y0,x1,y1) in enumerate(seeds):
        band=np.zeros_like(fg); cv2.line(band,(x0,y0),(x1,y1),255,24)
        L[(band>0)&(fg>0)]=i+1
    k=np.ones((3,3),np.uint8)
    for it in range(3000):
        un=(L==0)&(fg>0)
        if not un.any(): break
        ch=False
        for i in range(len(seeds)):
            d=cv2.dilate((L==i+1).astype(np.uint8),k); add=(d>0)&un
            if add.any(): L[add]=i+1; un&=~add; ch=True
        if not ch: break
    return L
img=cv2.imread('ride.png'); h,w=img.shape[:2]
known=np.zeros((h,w),np.uint8); known[:8]=1; known[-10:]=1; known[:, :20]=1; known[:, -15:]=1
fg,_=segment(img,known,hi=24,lo=6); fg=clean(fg)
cv2.imwrite('fg.png',fg)
# seeds: vertical strokes through each figure's face/body
seeds=[(230,180,230,420),(560,180,560,420),(920,180,920,400),(1290,180,1290,420),
       (200,640,200,900),(570,640,570,900),(950,640,950,900),(1300,640,1300,900)]
L=geo_split(fg,seeds)
names=['hero','apprentice','mushroom','sniper','bomber','stealth','dodger','rapid']
for i,n in enumerate(names):
    m=np.where(L==i+1,255,0).astype(np.uint8)
    print(n,cutout(img,m,(0,0,w,h),f'{n}_raw.png'))
