import cv2, numpy as np
from seg import *
from run_chars1 import geo_split
img=cv2.imread('s2.png'); h,w=img.shape[:2]
top=img[:668].copy(); th=top.shape[0]
known=np.zeros((th,w),np.uint8); known[:12]=1; known[:, :18]=1; known[:, -15:]=1; known[655:]=1
fg,_=segment(top,known,hi=24,lo=6); fg=clean(fg)
L=geo_split(fg,[(200,150,600),(580,150,600),(930,150,600),(1330,150,600)])
for i,n in enumerate(['bomber','stealth','dodger','rapid']):
    m=np.where(L==i+1,255,0).astype(np.uint8)
    print(n,cutout(top,m,(0,0,w,th),f'../src/{n}_raw.png'))
# bottom elements: segment whole lower panel region
bot=img[668:].copy(); bh=bot.shape[0]
known=np.zeros((bh,w),np.uint8); known[:6]=1; known[-6:]=1; known[:, :8]=1; known[:, -8:]=1; known[:, 735:752]=1
fg2,_=segment(bot,known,hi=24,lo=8); fg2=clean(fg2,min_area=300)
cv2.imwrite('s2bot_fg.png',fg2)
items={'floorA':(30,15,202,172),'floorB':(208,15,374,172),'floorC':(30,170,202,330),'floorD':(208,170,374,330),
       'wallA':(383,12,563,175),'wallB':(570,12,725,175),
       'amberA':(385,180,492,330),'amberB':(490,180,588,330),'amberC':(586,180,724,330),
       'orb':(765,70,895,205),'bomb':(905,30,1068,220),'boom':(1045,30,1392,332),
       'starBig':(1380,30,1495,140),'starS':(1430,140,1495,205)}
for k,b in items.items():
    print(k,cutout(bot,fg2,b,f'../src/{k}_raw.png',feather=1.0))
