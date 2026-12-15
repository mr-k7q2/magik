import cv2, numpy as np, json
img=cv2.imread('wand.png'); L=np.load('L.npy')
names=['hero','apprentice','mushroom','sniper','bomber','stealth','dodger','rapid']
boxes={}
for i,n in enumerate(names):
    m=np.where(L==i+1,255,0).astype(np.uint8)
    m[912:]=0  # below the boots: floor shadow only
    k,cc,st,_=cv2.connectedComponentsWithStats(m,8); big=1+np.argmax(st[1:,4]); keep=np.zeros_like(m)
    for j in range(1,k):
        if j==big or st[j,4]>st[big,4]*0.08:
            # drop leftover floor-shadow blobs (low and flat)
            x,y,ww,hh,a=st[j]
            if j!=big and y>860: continue
            keep[cc==j]=255
    # fill interior holes
    inv=cv2.bitwise_not(keep); k2,cc2,st2,_=cv2.connectedComponentsWithStats(inv,4)
    for j in range(1,k2):
        x,y,ww,hh,a=st2[j]
        if x>0 and y>0 and x+ww<keep.shape[1] and y+hh<keep.shape[0] and a<5000: keep[cc2==j]=255
    # clean edge: shave 1px of halo, then soft alpha
    keep=cv2.erode(keep,np.ones((3,3),np.uint8),iterations=1)
    a=cv2.GaussianBlur(keep,(0,0),0.9)
    # final pass: drop specks that survive as separate islands in the soft alpha
    mm=(a>40).astype(np.uint8); k3,cc3,st3,_=cv2.connectedComponentsWithStats(mm,8)
    if k3>2:
        bg3=1+np.argmax(st3[1:,4]); kill=np.zeros_like(mm)
        for j in range(1,k3):
            if j!=bg3 and st3[j,4]<st3[bg3,4]*0.02: kill[cc3==j]=1
        a[cv2.dilate(kill,np.ones((5,5),np.uint8))>0]=0
    ys,xs=np.nonzero(a>10); y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
    rgba=np.dstack([img,a])[y0:y1,x0:x1].copy()
    al=rgba[...,3].astype(np.float32)/255; edge=(al>0.02)&(al<0.97)
    blur=cv2.GaussianBlur(rgba[...,:3].astype(np.float32)*al[...,None],(0,0),2.5); ws=cv2.GaussianBlur(al,(0,0),2.5)[...,None]+1e-4
    rgb=rgba[...,:3].astype(np.float32); rgb[edge]=(blur/ws)[edge]; rgba[...,:3]=np.clip(rgb,0,255).astype(np.uint8)
    cv2.imwrite(f'raw_{n}.png',rgba); boxes[n]=[int(x0),int(y0),int(x1),int(y1)]
json.dump(boxes,open('boxes.json','w')); print(boxes)
rows=[]
for bgc in [(60,160,60),(30,20,40)]:
    row=[]
    for n in names:
        im=cv2.imread(f'raw_{n}.png',-1); H=280; s=H/im.shape[0]; im=cv2.resize(im,(int(im.shape[1]*s),H),interpolation=cv2.INTER_AREA)
        bg=np.full((H,im.shape[1],3),bgc,np.uint8); a=im[...,3:]/255; row+=[(im[...,:3]*a+bg*(1-a)).astype(np.uint8),np.full((H,4,3),255,np.uint8)]
    rows.append(np.hstack(row))
W=max(r.shape[1] for r in rows); cv2.imwrite('chk.jpg',np.vstack([np.pad(r,((0,4),(0,W-r.shape[1]),(0,0)),constant_values=255) for r in rows]))
