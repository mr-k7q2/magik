import cv2, numpy as np, json
img=cv2.imread('wand.png'); h,w=img.shape[:2]; fg=cv2.imread('fg2.png',0); fg[912:]=0
# boundaries between neighbours (top -> bottom), full-res coords
B=[
 [(300,380),(300,535),(268,560),(270,700),(292,780),(288,815),(303,830),(303,960)],
 [(505,380),(512,540),(492,600),(488,700),(525,760),(532,795),(548,815),(548,960)],
 [(750,380),(748,560),(740,605),(752,615),(752,672),(782,690),(785,760),(758,795),(785,830),(785,960)],
 [(990,380),(993,560),(995,592),(998,655),(1022,662),(1022,720),(1003,760),(998,790),(1015,815),(1015,960)],
 [(1225,380),(1222,520),(1215,600),(1222,612),(1222,665),(1242,690),(1242,770),(1228,795),(1252,815),(1252,960)],
 [(1445,380),(1442,510),(1448,560),(1462,600),(1458,615),(1455,700),(1448,770),(1462,795),(1482,815),(1482,960)],
 [(1700,380),(1700,505),(1690,522),(1670,560),(1675,640),(1668,700),(1675,760),(1682,792),(1697,815),(1697,960)],
]
L=np.zeros((h,w),np.uint8)
regions=[]
left=[(0,380),(0,960)]
for i in range(8):
    rb=B[i] if i<7 else [(1920,380),(1920,960)]
    lb=B[i-1] if i>0 else [(0,380),(0,960)]
    poly=np.array(lb+rb[::-1],np.int32)
    m=np.zeros((h,w),np.uint8); cv2.fillPoly(m,[poly],1)
    L[(m>0)&(fg>0)]=i+1
hsv=cv2.cvtColor(img,cv2.COLOR_BGR2HSV).astype(int); H_,S_,V_=hsv[...,0],hsv[...,1],hsv[...,2]
def strip(x0,x1,y0,y1,li,ri,is_left):
    sl=(slice(y0,y1),slice(x0,x1)); m=(fg[sl]>0)
    left=is_left(H_[sl],S_[sl],V_[sl])
    sub=L[sl]; sub[m&left]=li; sub[m&~left]=ri
# sniper (4) | bomber (5): silver/white hair is the sniper's, orange hair and red gem the bomber's
strip(985,1030,470,780,4,5,lambda h,s,v:(s<60)&(v>120))
# stealth (6) | dodger (7): dark grey hood is the stealth's, blue hat/hair the dodger's
strip(1435,1475,480,700,6,7,lambda h,s,v:(s<70)&(v<120))
# dodger (7) | rapid (8): purple is the rapid's
strip(1655,1715,480,790,7,8,lambda h,s,v:~(((h>=122)&(h<=165)&(s>40))|((v<70)&(s<90))))
np.save('L.npy',L)
vis=img.copy()
for b in B: cv2.polylines(vis,[np.array(b,np.int32)],False,(0,0,255),2)
cv2.imwrite('polyvis.jpg',vis[380:960])
