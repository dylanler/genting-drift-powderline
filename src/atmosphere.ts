import * as T from 'three'
import { climate, lamps, textureLoader } from './highway'
import { mesh, vec } from './mesh'

// Capture the mountain panorama and HDR roadside lighting once, in route
// space. Local lamps supply the moving specular highlights between bends.
function reflectionProbe(renderer: T.WebGLRenderer, pano: T.Texture) {
  const probe = new T.Scene()
  const dome = mesh(probe, new T.BoxGeometry(2, 2, 2), new T.ShaderMaterial({
    side: T.BackSide,
    uniforms: { pano: { value: pano } },
    vertexShader: `
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform sampler2D pano;
      void main(){
        vec3 d=normalize(ray);
        vec2 uv=vec2(.5+atan(d.x,-d.z)*.159155,.5+(asin(d.y)-.056)*.767);
        vec3 sky=pow(texture2D(pano,uv).rgb,vec3(2.2));
        vec3 c=mix(vec3(.009,.018,.034),sky*1.85,smoothstep(-.08,.08,d.y));
        c+=vec3(.074,.18,.32)*smoothstep(.24,.8,d.y);
        float side=abs(d.x);
        vec3 neon=mix(vec3(.95,.018,.16),vec3(.008,.78,1.),smoothstep(-.75,.2,d.x));
        c+=neon*side*3.7*exp(-abs(d.y+.1)*47.);
        c+=vec3(.56,1.38,2.35)*side*exp(-abs(d.y-.28)*15.);
        c+=vec3(2.6,1.24,.42)*exp(-abs(d.y-.47)*38.)*pow(abs(d.z),9.);
        gl_FragColor=vec4(c,1.);
      }`,
  }))
  const generator = new T.PMREMGenerator(renderer)
  const env = generator.fromScene(probe, 0, .1, 5, { size: 128 })
  generator.dispose()
  dome.geometry.dispose()
  dome.material.dispose()
  return env.texture
}

export function mountains(scene: T.Scene, cam: T.PerspectiveCamera, renderer: T.WebGLRenderer) {
  const pano = textureLoader.load('/highlands.webp')
  // Render-target contents, unlike image textures, cannot be re-uploaded.
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    scene.environment?.dispose()
    scene.environment = null
  })
  pano.wrapS = T.RepeatWrapping
  const rot = { value: 0 },
    aspect = { value: 1 },
    verticalScale = { value: 1 }
  const sky = mesh(
    scene,
    new T.SphereGeometry(490, 36, 24),
    new T.ShaderMaterial({
      uniforms: { ...climate, rot, aspect, verticalScale, sky: { value: pano } },
      depthWrite: false,
      side: T.BackSide,
      vertexShader: `
      varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
      fragmentShader: `
      varying vec3 ray;
      uniform float sun,rain,dusk,time,rot,aspect,verticalScale;
      uniform sampler2D sky,noiseTex;
      void main(){
        vec3 dir=normalize(ray);
        vec2 forward=vec2(sin(rot),-cos(rot));
        float phi=atan(dot(dir.xz,vec2(-forward.y,forward.x)),dot(dir.xz,forward));
        float elev=.056+(asin(dir.y)-.056)*verticalScale;
        phi+=sin(phi)*max(0.,1.-aspect)*1.17;
        vec2 uv=vec2(.5+phi*.159155,.5+(elev-.056)*.767);
        // Preserve a round moon when compressing the panorama on portrait screens.
        vec2 lunar=fract(uv+vec2(.025,0.))-vec2(.5,.7522);
        float edge=1.-smoothstep(.034,.093,length(lunar*vec2(4.,1.)));
        uv.y+=lunar.y*edge*((1.+max(0.,1.-aspect)*.92)/verticalScale-1.);
        vec3 rgb=texture2D(sky,uv).rgb;
        float f=texture2D(noiseTex,uv*vec2(6.,3.)+time*vec2(.0015,0.)).g;
        vec3 cloud=vec3(.16,.5,.63)*f*smoothstep(.75,.88,f);
        rgb+=cloud*exp(-abs(elev-.115)*9.)*.35;
        float r=distance(fract(uv+vec2(.025,0.)),vec2(.5,.7522));
        vec3 morning=mix(vec3(.95,.36,.16),vec3(.12,.24,.54),smoothstep(.5,1.,uv.y));
        morning+=vec3(.25,.11,.013)*f;
        rgb=mix(rgb,rgb*vec3(.96,.63,.63)+morning*clamp((rgb.b-.085)*1.5+.11,0.,1.),sun);
        vec3 crimson=mix(vec3(.88,.24,.34),vec3(.16,.07,.28),smoothstep(.35,.95,uv.y));
        rgb=mix(rgb,rgb*vec3(.92,.62,.76)+crimson*(.22+f*.18)*(1.-smoothstep(.35,.85,uv.y)),dusk);
        rgb=mix(rgb,rgb*vec3(.69,.72,.88)+f*.035,rain);
        gl_FragColor=vec4(pow(max(rgb,vec3(0.)),vec3(2.26))*.75+vec3(.06,.17,.28)*exp(-r*105.),1.);
      }
    `,
    }),
  )
  sky.renderOrder = -100
  return (heading: number, scale: number) => {
    if (!scene.environment && pano.image && renderer.extensions.has('EXT_color_buffer_float')) {
      scene.environment = reflectionProbe(renderer, pano)
    }
    verticalScale.value = scale
    scene.environmentRotation.y = -heading
    scene.environmentIntensity = .89 + climate.sun.value * .16
    sky.position.copy(cam.position)
    rot.value = heading
    aspect.value = cam.aspect
  }
}
const flat = `
varying vec2 vUv;
void main(){
 vUv=uv;gl_Position=vec4(position.xy,0.,1.);
}`
export function film(renderer: T.WebGLRenderer, cam: T.PerspectiveCamera, scene: T.Scene) {
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.03
  const hdr = renderer.extensions.has('EXT_color_buffer_float')
  const type = hdr ? T.HalfFloatType : T.UnsignedByteType
  const target = new T.WebGLRenderTarget(1, 1, { type, samples: 4, depthTexture: new T.DepthTexture(1, 1) })
  const blur = new T.WebGLRenderTarget(1, 1, {
    type,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const bright = new T.ShaderMaterial({
    uniforms: { sceneMap: { value: target.texture } },
    vertexShader: flat,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D sceneMap;
      void main(){
        vec2 px=.64/vec2(textureSize(sceneMap,0));
        vec3 a=texture2D(sceneMap,vUv+px).rgb+texture2D(sceneMap,vUv-px).rgb;
        px.y=-px.y;
        a+=texture2D(sceneMap,vUv+px).rgb+texture2D(sceneMap,vUv-px).rgb;
        gl_FragColor=vec4(clamp(max(a*.25-.42,vec3(0.)),vec3(0.),vec3(8.)),1.);
      }
    `,
  })
  const mistScale = { value: 1 }
  const bloomBoost = { value: 1.05 }
  const final = new T.ShaderMaterial({
    uniforms: {
      ...climate,
      depthMap: { value: target.depthTexture },
      sceneMap: { value: target.texture },
      bloom: { value: blur.texture },
      cameraMatrix: { value: cam.matrixWorld },
      inverseProjection: { value: cam.projectionMatrixInverse },
      heading: { value: 0 },
      shake: { value: 0 },
      rush: { value: 0 },
      mistScale,
      bloomBoost,
      eye: { value: vec() },
      lamp: { value: lamps },
    },
    vertexShader: flat,
    fragmentShader: `
      uniform sampler2D depthMap,sceneMap,bloom,noiseTex;
      uniform float sun,rain,dusk,time,heading,shake,rush,mistScale,bloomBoost;
      uniform mat4 inverseProjection,cameraMatrix;
      uniform vec3 eye,lamp[9];
      varying vec2 vUv;
      float hash(vec2 n){return fract(sin(dot(n,vec2(113.411,54.672)))*43758.5453);}
      vec2 drops(vec2 p,float t){
        vec2 cell=floor(p);
        float n=hash(cell);
        vec2 f=fract(p)-.5+(vec2(n,fract(n*113.58))-.5)*.53;
        f.y+=.095*sin(t+n*6.283);
        float l=length(f);
        return f*(1.-smoothstep(.05,.129,l))*smoothstep(.47,.85,sin(t*.54+n*143.84));
      }
      // Integrate inverse-square irradiance along the visible part of the
      // ray inside each lamp's fog volume. A finite emitter bounds the core.
      vec3 scatter(vec3 ray,float depth){
        float energy=0.;
        for(int i=0;i<9;i++){
          vec3 L=lamp[i]-eye;
          float along=dot(ray,L);
          vec3 offset=along*ray-L;
          float d2=dot(offset,offset);
          if(d2>60. || along<0. || along>depth+7.8) continue;
          float extent=sqrt(60.-d2);
          float exitT=min(extent,depth-along);
          if(exitT<=-extent) continue;
          float radius=sqrt(.095+d2);
          float integral=(atan(exitT/radius)+atan(extent/radius))/radius;
          float beam=1.-smoothstep(-.3,.9,offset.y/radius);
          float taper=(1.-d2/60.);
          energy+=integral*taper*taper*(.09+.91*beam)*exp(-.012*along);
        }
        return vec3(1.,.31,.071)*energy*(.086+.078*rain+.045*dusk)*bloomBoost;
      }
      void main(){
        vec2 uv=vUv;
        vec2 wh=max(vec2(1.),vec2(textureSize(sceneMap,0)));
        vec2 p=uv*vec2(wh.x/wh.y,1.);
        vec2 ripple=vec2(0.);
        float streaks=0.;
        if(rain>.001){
          ripple=drops(p*14.,time)+drops(p*35.+vec2(0.,time*.39),time*.9);
          uv+=rain*ripple*.081;
          vec2 s=vec2(p.x+p.y*.215+time*.27,p.y+time*2.);
          streaks=max(0.,texture2D(noiseTex,s*vec2(1.62,.045)).r-.57)*.42;
        }
        float depth=texture2D(depthMap,uv).x;
        vec4 v=inverseProjection*vec4(uv*2.-1.,depth*2.-1.,1.);
        vec3 worldRay=mat3(cameraMatrix)*(v.xyz/max(.0001,abs(v.w)));
        float dist=max(.0001,length(worldRay));
        vec3 ray=worldRay/dist;
        float range=min(125.,dist);
        float mist=0.;
        vec3 light=vec3(sin(heading-.16),.43,-cos(heading-.16));
        // Low-lying volume, sampled along the view ray. The noise field moves
        // in world space to keep the mist coherent through camera changes.
        for(int i=0;i<5;i++){
          float t=(float(i)+.51)*.2*range;
          vec3 q=eye+t*ray;
          float n=texture2D(noiseTex,q.xz*.0031+vec2(time*.002,q.y*.008)).g;
          float h=abs(ray.y-.05)*t;
          mist+=smoothstep(.18,.92,n)*exp(-.084*h);
        }
        mist*=range*.0023*(.54+rain*1.4+dusk*.42)*mistScale;
        vec2 delta=ray.xy-light.xy;
        float bank=texture2D(noiseTex,normalize(delta+vec2(.0001))*.061+time*.001).g;
        float shafts=pow(max(0.,dot(ray,normalize(light))),15.)*mist*(.44+1.35*bank);
        float aerial=1.-exp(-max(0.,dist-8.)*(.005+rain*.007+dusk*.003)*mistScale-mist*.6);
        float sky=step(.99998,depth);
        float bankHeight=exp(-abs(ray.y-.076)*8.);
        aerial*=mix(.23+.42*bankHeight,.18,sky);
        vec3 fog=mix(mix(vec3(.023,.106,.162),vec3(.58,.256,.11),sun),vec3(.34,.095,.21),dusk);
        fog*=.73+.56*bank;
        vec3 c=texture2D(sceneMap,uv).rgb;
        c=mix(c,fog,aerial*.99);
        c+=fog*shafts*1.9+scatter(ray,dist);
        vec3 glow=(textureLod(bloom,uv,.35).rgb*.12+textureLod(bloom,uv,1.7).rgb*.17
          +textureLod(bloom,uv,3.1).rgb*.16+textureLod(bloom,uv,4.6).rgb*.12)*bloomBoost;
        c+=glow*(1.-aerial*.66);
        c+=rain*vec3(.58,.77,1.)*(streaks+length(ripple)*1.15);
        float vignette=smoothstep(.28,.72,length(vUv-.5));
        c*=1.-.55*vignette;
        c+=shake*vec3(.58,.012,.003)*vignette;
        if(abs(rush)>.001){
          // Short shutter streaks confined to the frame edges on a clean exit.
          vec2 radial=vUv-vec2(.5,.53);
          float angle=atan(radial.y,radial.x+.00001);
          float grain=texture2D(noiseTex,vec2(angle*2.3,length(radial)*.18-time*.31)).b;
          vec3 ink=rush>0.?vec3(.01,.84,1.):vec3(1.,.38,.03);
          c+=ink*abs(rush)*vignette*(.15+smoothstep(.60,.82,grain)*.9);
        }
        gl_FragColor=vec4(max(c,vec3(0.)),1.);
        #include <tonemapping_fragment>
        gl_FragColor.rgb=mix(vec3(dot(gl_FragColor.rgb,vec3(.23,.58,.19))),gl_FragColor.rgb,1.094);
        #include <colorspace_fragment>
        gl_FragColor.rgb+=(hash(gl_FragCoord.xy)-.5)*.013;
      }`,
  })
  const quadGeo = new T.PlaneGeometry(2, 2)
  const quad = new T.Mesh(quadGeo, bright)
  quad.frustumCulled = false
  const screen = new T.Scene()
  screen.add(quad)
  let sceneCalls = 0, sceneTriangles = 0
  // Single-draw highland mist & glowing firefly motes drifting past the mountain pines.
  const moteCount = 360
  const moteGeo = new T.BufferGeometry()
  const motePos = new Float32Array(moteCount * 3)
  const moteSeed = new Float32Array(moteCount)
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - .5) * 44
    motePos[i * 3 + 1] = Math.random() * 14
    motePos[i * 3 + 2] = (Math.random() - .5) * 44
    moteSeed[i] = Math.random()
  }
  moteGeo.setAttribute('position', new T.BufferAttribute(motePos, 3))
  moteGeo.setAttribute('aSeed', new T.BufferAttribute(moteSeed, 1))
  const moteMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { ...climate },
    vertexShader: `
      attribute float aSeed;
      uniform float time,sun,dusk;
      varying float vAlpha;
      varying float vWarm;
      void main(){
        vec3 p=position;
        p.x+=sin(time*.7+aSeed*19.)*1.2;
        p.y+=cos(time*.9+aSeed*31.)*.65;
        p.xz=mod(p.xz-cameraPosition.xz+22.,44.)-22.+cameraPosition.xz;
        p.y=mod(p.y-cameraPosition.y+7.,14.)-7.+cameraPosition.y;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        float distFade=smoothstep(-3.,-8.,mv.z)*smoothstep(-36.,-12.,mv.z);
        vAlpha=distFade*(.28+.45*sin(time*2.6+aSeed*40.))*(1.-sun*.45);
        vWarm=clamp(dusk*.85+step(.68,aSeed)*.7,0.,1.);
        gl_PointSize=clamp(34./max(1.,-mv.z),1.5,5.2);
      }`,
    fragmentShader: `
      varying float vAlpha,vWarm;
      void main(){
        float d=length(gl_PointCoord-.5);
        float glow=smoothstep(.5,.05,d);
        vec3 col=mix(vec3(.28,.96,.9),vec3(1.,.64,.24),vWarm);
        gl_FragColor=vec4(col,glow*glow*vAlpha*.55);
      }`,
  })
  const motes = new T.Points(moteGeo, moteMat)
  motes.frustumCulled = false
  motes.renderOrder = 4
  scene.add(motes)

  return {
    mistScale,
    bloomBoost,
    getStats: () => ({ calls: sceneCalls, triangles: sceneTriangles }),
    size(w: number, h: number, dpr: number) {
      const rw = Math.max(1, w), rh = Math.max(1, h)
      renderer.setPixelRatio(dpr)
      renderer.setSize(rw, rh, false)
      target.setSize(Math.max(1, Math.round(rw * dpr)), Math.max(1, Math.round(rh * dpr)))
      blur.setSize(Math.max(1, Math.ceil((rw * dpr) / 3)), Math.max(1, Math.ceil((rh * dpr) / 3)))
    },
    draw(heading: number, shake: number, rush: number) {
      renderer.setRenderTarget(target)
      renderer.render(scene, cam)
      sceneCalls = renderer.info.render.calls
      sceneTriangles = renderer.info.render.triangles
      final.uniforms.eye.value.copy(cam.position)
      final.uniforms.heading.value = heading
      final.uniforms.shake.value = shake
      final.uniforms.rush.value = rush
      quad.material = bright
      renderer.setRenderTarget(blur)
      renderer.render(screen, cam)
      renderer.setRenderTarget(null)
      quad.material = final
      renderer.render(screen, cam)
    },
    dispose() {
      target.dispose(); blur.dispose(); bright.dispose(); final.dispose()
      quadGeo.dispose(); moteGeo.dispose(); moteMat.dispose()
    },
  }
}
