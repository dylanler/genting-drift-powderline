"""Offline texture paintings. Run from the project root to regenerate."""
import numpy as np, random as rnd, cv2
from PIL import Image,ImageDraw
from math import sin,cos,pi,exp
rnd.seed(26)
rng=np.random.default_rng(55)
W,H=8192,2048
unit=W/360.
def X(x):return round(W*.5+x*unit)
def Y(y):return round(H*.5-y*unit)
def noise(w,h,x,y):
 n=rng.standard_normal((y,x),dtype='f')
 n=np.tile(n,(1,2))
 return cv2.resize(n,(2*w,h),interpolation=cv2.INTER_CUBIC)[:,w//2:w//2+w]
def fractal(w,h,x,y,fall=.57,n=9):
 f=np.zeros((h,w),'f')
 for i in range(n):
  f+=noise(w,h,min(w,x*2**i),min(h,y*2**i))*fall**i
 return f
def clamp(x):return np.clip(x,0,1)
def mix(p,c,t):
 t=clamp(t)[:,:,None]
 return p*(1-t)+np.float32(c)*t
def blurred(img,s):
 if s>8:
  f=int(s/4)
  return cv2.resize(cv2.GaussianBlur(cv2.resize(img,None,fx=1/f,fy=1/f),(0,0),s/f),img.shape[:2][::-1])
 return cv2.GaussianBlur(img,(0,0),s)
def export(img,path='public/highlands.webp',quality=94):
 img=Image.fromarray(np.uint8(np.clip(img,0,255)))
 img.save(path,quality=quality)
def sky():
 x=(np.arange(W,dtype='f')[None,:]-W/2)/unit
 y=(H/2-np.arange(H,dtype='f')[:,None])/unit
 d=np.hypot((x+9)*.95,y-22.7)
 radiance=np.exp(-d*.065)+.6*np.exp(-d*.28)
 sky=mix(np.zeros((H,W,3),"f")+np.float32([11,9,37]),(19,92,142),np.exp(-np.abs(y-4)*.095))
 sky+=np.float32([23,76,86])*radiance[:,:,None]
 sky+=np.float32([6,12,16])*np.sin(x*.2)[:,:,None]
 for i in range(12000):
  a=rnd.randrange(W); b=rnd.randrange(975)
  r=rnd.random()**4*125+20
  sky[b,a]+=r
  if r>117 and a>0 and b>0:sky[b-1:b+2,a-1:a+2]+=r*.18
 # Lunar maria
 moontex=fractal(160,160,5,5,.78,6)
 a,b=X(-9),Y(22.7)
 moon=sky[b-80:b+80,a-80:a+80]
 k=d[b-80:b+80,a-80:a+80]
 moon[:]=mix(moon,np.float32([215,247,257])+np.clip(moontex*15-3,-60,20)[:,:,None],(1.98-k)*19)
 sky+=np.float32([50,80,83])*np.exp(-np.maximum(0,d-2)*1.32)[:,:,None]
 # cloud banks passing the moon
 for i in range(2):
  f=fractal(W,H,18+i*6,10+i,.58,9)
  cloud=f*.83+(16-y)*.071-.19-i*.35-.9*np.exp(-d*.37)
  cloud+=.35*np.cos(.37*x)
  edge=np.roll(cloud,5,0)-cloud
  color=np.float32([10,24,52])+np.float32([13,48,63])*(np.exp(-np.abs(y-4)*.095)+radiance*.56)[:,:,None]
  color+=(np.float32([12,34,38])*(.54-cloud*.51-edge*.82)[:,:,None])*clamp(radiance+.32)[:,:,None]
  sky=mix(sky,color,cloud*1.21)
 fine=fractal(W,H,16,48,.62)
 sky=mix(sky,[100,187,208],clamp(fine*.17-.06)*np.exp(-abs(y-9)*.085))
 sky+=np.float32([13,32,44])*np.exp(-abs(y-6)*.16)[:,:,None]
 # Jungle ridgelines
 def ridge(high,base,shade,freq,amp,seed):
  nonlocal sky
  h=base+fractal(W,1,freq,1,.56,10)*amp
  h+=.16*noise(W,1,2900,1)
  above=h-y
  texture=fractal(W,H,128,78,.72,6)
  hillside=np.float32(shade)+np.float32([4,10,10])*(texture*.52+above*.12)[:,:,None]
  hillside+=np.float32([16,46,63])*(clamp(above*.17)**1.8)[:,:,None]
  sky=mix(sky,hillside,above*6)
  return h
 gap=np.exp(-((x+23)*.071)**2)
 h=ridge(y,10-gap*5,[16,65,96],29,1.9,2)
 h=ridge(y,8-gap*6,[9,45,67],24,1.62,2)
 # clouds rolling into the valley
 def fog(cen,w,c,op):
  nonlocal sky
  f=fractal(W,H,27,49,.55,6)
  sky=mix(sky,c,op*clamp(f*.35+.68)*np.exp(-abs((y-cen)-f*1.41)/w))
 fog(4,4,[70,161,194],.67)
 h=ridge(y,6.1-gap*6.2,[8,35,59],13,1.5,1)
 sky=sky.astype('f')
 def paint(width,height):
  canvas=Image.new('RGB',(width,height))
  return canvas,ImageDraw.Draw(canvas)
 def stamp(canvas,x0,y0,glow):
  a=np.float32(canvas)
  v=sky[y0:y0+a.shape[0],x0:x0+a.shape[1]]
  v[:]=mix(v,a,a.max(2))
  c=a*clamp((a.max(2)-115)/90)[:,:,None]
  for s,r in glow:v+=blurred(c,s)*r
 # Kuala Lumpur
 city,brush=paint(1700,780)
 rect=brush.rectangle
 line=brush.line
 light=[(255,195,118),(198,230,255),(65,209,247),(250,148,76),(124,194,233)]
 def lights(cx,cy,count,w,h):
  for _ in range(count):
   a=round(rnd.gauss(cx,w))%1680; b=round(rnd.gauss(cy,h))
   c=rnd.choice(light)
   line((a,b,a+rnd.choice([0,1,2,3]),b),c,1)
 for k in range(100):
  lights(rnd.randrange(1700),rnd.randint(350,470),95,45,10)
 def block(a,b,w,h,c=(29,66,93),tone=None):
  rect((a,b,a+w,b+h),c)
  tone=tone or rnd.choice(light)
  for j in range(b+3,b+h,4):
   for i in range(a+1,a+w-1,3):
    if rnd.random()>.54:continue
    t=rnd.uniform(.35,1)
    line((i,j,i+rnd.randint(0,1),j),tuple(int(v*t) for v in tone))
  if rnd.random()<.48:line((a,b,a+w,b),tone,1)
  brush.point((a+2,b-1),'red')
 for k in range(350):
  a=rnd.randrange(100,1670)
  b=int(386-80*exp(-((a-850)*.0026)**2)*rnd.random())
  block(a,b,rnd.randrange(5,19),rnd.randrange(30,110))
 def twins(a,b):
  for i in [-1,1]:
   u=a+i*22
   line((u,b+42,u,b),(222,254,255),2)
   line((u,b,u,b+2),(255,70,55),3)
   for j in range(9):
    y=b+25+int(j**1.43*7.5)
    w=int(3.5+j*1.52)
    for iy in range(y,y+int(7.5*((j+1)**1.43-j**1.43)),4):
     line((u-w,iy,u+w,iy),(81,166,198),4)
     line((u-w-1,iy,u+w+1,iy),(209,247,255),2)
     line((u-w,iy,u-w+3,iy),(146,212,228),2)
    line((u-w,y,u+w,y),(255,255,245),2)
  line((a-12,b+108,a+12,b+108),'#cdfbff',4)
  line((a-9,b+121,a+2,b+108,a+10,b+121),'#81b6cd',2)
 def menara(a,b):
  line((a,b,a,b+164),'#ff83a6',2)
  line((a,b+52,a,b+160),'#dbc7ee',6)
  brush.polygon([(a-13,b+42),(a+13,b+42),(a+5,b+64),(a-5,b+64)],'#ff6873')
  for j in range(5):line((a-13+j,b+42+j*3,a+13-j,b+42+j*3),'#ffd2af',1)
 twins(810,116)
 menara(1000,152)
 brush.polygon([(613,283),(613,193),(636,157),(642,271)],'#3a719e')
 line((613,283,613,193,636,157,636,93),'#71eaff',2)
 line((614,193,640,263,636,157),'#79d5ea',2)
 for _ in range(180):
  a=rnd.randrange(0,1700); b=int(414-rnd.uniform(47,137)*exp(-((a-850)*.0023)**2))
  block(a,b,rnd.randrange(9,30),130,(16,46,65))
 for k in range(60):
  lights(rnd.randrange(1700),rnd.randint(427,468),65,69,6)
 stamp(city,X(-20)-810,Y(1)-370,[(2,.25),(6,.27),(22,.51)])
 fog(1.3,2.6,[43,124,162],.55)
 h=ridge(y,1.5-gap*8+9*np.exp(-((x-24)/12)**2),[4,24,38],24,1.85,1)
 fog(3.4,2.65,[54,155,180],.5)
 # Chin Swee. Tiled roofs with swept finials, galleries, a string of lanterns on each eave
 temple,p=paint(960,760)
 def stroke(points,c,w=1):p.line([(int(a),int(b)) for a,b in points],c,w)
 def roof(a,b,w,n):
  pts=[(-1,-.21),(-.86,-.076),(-.54,-.14),(0,-.4),(.54,-.14),(.86,-.076),(1,-.21),(.94,-.08),(.74,.014),(0,.11),(-.74,.014),(-.94,-.08)]
  pts=[(a+i*w,b+j*w) for i,j in pts]
  p.polygon(pts,'#312539')
  for j in range(22):
   u=(j/21-.5)*1.62
   stroke([(a+w*u*.54,b-w*.27),(a+w*u,b+w*(.074-abs(u)*.12))],'#964337')
  stroke(pts[:7],'#ffb735',2)
  stroke(pts[6:]+[pts[0]],'#ff7522',3)
  stroke([(a-w*.86,b),(a,b+w*.14),(a+w*.86,b)],'#ffdd72',2)
  for side in [-1,1]:
   for f in [.72,1]:
    u=a+w*side*f;v=b+w*(-.22 if f==1 else -.071)
    stroke([(u-8*side,v+6),(u,v),(u+side*2,v-9)],'#ffce5b',2)
   for f in [.35,.64,.89]:
    u=a+w*side*f;v=b+w*(.14-f*.16)
    stroke([(u,v),(u,v+15)],'#ff5813')
    p.ellipse((u-3,v+3,u+3,v+10),'#ff4514')
    p.ellipse((u-1,v+4,u+1,v+8),'#ffb12c')
 def story(a,b,w,h,n):
  u=w*.59
  p.rectangle((a-u,b-1,a+u,b+h),'#9f3021')
  p.polygon([(a,b),(a+u,b),(a+u,b+h-6),(a,b+h)],'#e55916')
  for s in [-1,1]:
   for i in range(4):
    v=a+u*s*i/3; j=b+h-abs(v-a)*.128
    stroke([(v,b),(v,j)],'#f47921',3)
    if i==3:continue
    q=abs(u/3)
    p.rectangle((min(v,v+s*q)+3,b+6,max(v,v+s*q)-3,j-7),'#692327')
    stroke([(v+q*.5*s,b+5),(v+q*.5*s,j-9)],'#ffb231',4)
   for j in [1,9]:
    stroke([(a-u*s,b+h-7-j),(a,b+h-j)],'#ffd148',2)
  roof(a,b,w,n)
 a=449;b=186
 stroke([(a,103),(a,b)],'#ffc535',3)
 for i in range(7):
  r=2+i*1.45; yy=117+i*6
  p.ellipse((a-r,yy-2,a+r,yy+2),'#ffb122')
 for i in range(8,-1,-1):
  w=47+i*3.1
  story(a,b+i*36,w,40,i)
 for i in range(12):
  A=rnd.choice([279,574])+rnd.randrange(-70,105)
  story(A,rnd.randrange(501,547),rnd.randrange(38,86),51,1)
 # forested foundations step down from the sanctuary
 floor=6.67-np.maximum(0.,np.abs(x-20.2)-10.)*.66-np.abs(x-20.)*.035+.42*fractal(W,1,360,1,.54,5)
 sky=mix(sky, np.float32([7,26,39])+np.float32([2,6,5])*fine[:,:,None],(floor-y)*5)
 stamp(temple,X(21)-449,Y(7)-500,[(2,.13),(6,.19),(17,.25),(47,.58)])
 # Uneven ridge of foliage across the lower galleries.
 near=6.12-.024*(x-21)**2+.47*fractal(W,1,312,1,.61,5)
 sky=mix(sky,np.float32([5,24,34])+np.float32([2,6,5])*fine[:,:,None],(near-y)*5)
 lanterns,brush=paint(960,760)
 for k in range(54):
  a=129+k*12
  b=580+14*sin(k*.214)+9*cos(k*.092)
  brush.ellipse((a-2,b-3,a+2,b+4),'#fe5018')
  brush.line((a,b-1,a,b+3),'#ffdd5f',2)
 for i in range(6):
  lights(rnd.randrange(175,652),rnd.randint(599,669),22,33,5)
 stamp(lanterns,X(21)-449,Y(7)-500,[(3,.68),(7,.41)])
 fog(6.31,2.37,[44,124,155],.69)
 sky=mix(sky,[34,94,128],.44*np.exp(-np.abs(y-5.8-fine*.65)*.57))
 ridge(y,-4+9.5*np.exp(-((x-31)/19)**2),[3,18,31],24,1.7,3)
 fog(-3,4.2,[24,94,125],.6)
 sky+=rng.normal(0,1.5,size=(H,W,1)).astype('f')
 sides=(sky[:,:198]+sky[:,-198:][:,::-1])*.5
 w=np.linspace(1,0,198,dtype='f')[None,:]
 sky[:,:198]=mix(sky[:,:198],sides,w)
 sky[:,-198:]=mix(sky[:,-198:],sides[:,::-1],w[:,::-1])
 export(sky)

sky()
