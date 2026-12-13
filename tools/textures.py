import numpy as np, cv2, math, random
from PIL import Image,ImageDraw
rnd=random.Random(424)
np.random.seed(224)
rand=rnd.uniform
def tree(idx):
 img=Image.new("RGBA",(1800,1480))
 p=ImageDraw.Draw(img)
 def branch(x,y,d,angle,w,n):
  tx,ty=x+d*math.sin(angle),y-d*math.cos(angle)
  c=15+rnd.randrange(8)
  p.line((x,y,tx,ty),(c,c+7,c+9),max(2,int(w)))
  if n<=2:
   shade=rand(.15,.46)+.64*(1-(ty-400)/1024)
   for _ in range(24):
    f=rand(.22,1.06)
    u,v=x+(tx-x)*f+rnd.gauss(0,17),y+(ty-y)*f+rnd.gauss(0,14)
    s=shade*rand(.58,1)
    if _<12:p.ellipse((u-20,v-12,u+20,v+14),(int(11*s),int(37*s),int(35*s)))
    for j in range(15):
     a=u+rand(-24,24);b=v+rand(-21,19)
     q=rand(.6,1.72)*s*(1.38 if b<v-10 else .7)
     c=(int(31*q),int(61*q),int(53*q))
     p.line((a,b,a+rand(-5,5),b+rand(3,11)),c,rnd.randint(2,5))
  if n==0:return
  branch(tx,ty,d*rand(.62,.86),angle*.94+rand(-.23,.23),w*.64,n-1)
  for i in [-1,1]:
   if rnd.random()<.2:continue
   a=angle+rand(.35,.96)*i
   t=rand(.36,1)
   branch(x+t*(tx-x),y+t*(ty-y),d*rand(.52,.87),a,w*.54,n-1)
 for j in range(2):
  branch(900,1440,rand(205,249),rand(-.16,.16),25,6)
 img=img.crop(img.getbbox())
 img=img.resize((512,640),Image.Resampling.LANCZOS)
 img.save(f'public/canopy{idx}.webp',quality=88)
for i in range(3):tree(i)
a=np.random.normal(128,45,(768,768))
def octave(n):
 f=np.random.normal(0,1,(n,n))
 f=np.tile(f,(2,2))
 return cv2.resize(f,(1536,1536),interpolation=cv2.INTER_CUBIC)[384:1152,384:1152]
b=sum(octave(4*2**i)*.62**i for i in range(8))
c=sum(octave(14*2**i)*.69**i for i in range(6))
tex=np.stack([a,128+b*46,128+c*40],axis=2).clip(0,255).astype('uint8')
Image.fromarray(tex).save('public/surface.png')
