// Shared by all pages, including prototypes opened from disk.
const BrizZ = (() => {
  'use strict';
  const clamp = (v, lo=0, hi=1) => Math.min(hi, Math.max(lo,v));
  const mix = (a,b,t) => a+(b-a)*t;
  const now = () => performance.now()/1000;
  const ramp = (a,b,x) => {
    const t=clamp((x-a)/(b-a));
    return t*t*(3-2*t);
  };
  const ease='cubic-bezier(.2,.78,.13,1)';
  const ratioFor=(w,h,mobile)=>Math.min(2,devicePixelRatio||1,
    Math.sqrt((mobile?800000:2600000)/Math.max(1,w*h)));
  const opening=t=>1-ramp(.04,.65,t);
  function shots(keys,p) {
    for(let i=1;i<keys.length;i++){
      const a=keys[i-1], b=keys[i];
      if(p<=b[0]) return a.slice(1).map((v,k)=>mix(v,b[k+1],ramp(a[0],b[0],p)));
    }
    return keys.at(-1).slice(1);
  }

  // Shade in studio space. Instance channels carry edge lift, silver content
  // and engraving strength. A bevel is geometry, never a painted outline.
  const vertex = `
    uniform mat4 sunMatrix;
    attribute float finish;
    #ifdef STAMP_ATLAS
      attribute vec4 stampRect;
    #endif
    varying vec3 world, norm, treatment;
    varying vec4 fromSun;
    varying vec2 faceUV;
    varying float stock;
    void main() {
      mat4 part=modelMatrix*instanceMatrix;
      vec4 p=part*vec4(position,1.);
      mat3 axes=mat3(part);
      vec3 s=vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2]));
      norm=normalize(axes*(normal/s));
      world=p.xyz;
      faceUV=uv;
      #ifdef STAMP_ATLAS
        if(finish<.5) faceUV=stampRect.xy+uv*stampRect.zw;
      #endif
      stock=finish;
      treatment=instanceColor;
      fromSun=sunMatrix*p;
      gl_Position=projectionMatrix*viewMatrix*p;
    }
  `;
  const lighting = `
    uniform sampler2D shadowTex, engraving;
    uniform float texel, sweep, impact;
    uniform vec3 key;
    varying vec3 world, norm, treatment;
    varying vec4 fromSun;
    varying vec2 faceUV;
    varying float stock;
    float band(float x,float w) {return exp(-x*x/(w*w));}
    float softboxes(vec3 r) {
      return band(r.y+.3*r.x-.4,.21)+.84*band(r.x-.75,.12)
        +.83*band(r.z+.5,.07)+.36*band(r.y+.79,.17)+.52*band(r.x+.58,.1);
    }
    float rakeLight() {return band(world.x+world.y*.6-sweep,.16);}
    vec4 finishTone(float l) {
      return vec4(mix(vec3(19.,19.,22.),vec3(231.,231.,234.),clamp(l,0.,1.))/255.,1.);
    }
    float compareAt(vec2 xy,float z) {
      return smoothstep(z-.0013,z+.0013,texture2D(shadowTex,xy).r);
    }
    float visibility(float incidence) {
      vec3 q=fromSun.xyz/fromSun.w*.5+.5;
      if(min(q.x,q.y)<0. || max(q.x,q.y)>1.) return 1.;
      float z=q.z-.00065-.0019*(1.-abs(incidence));
      vec2 e=vec2(texel*.72,0.);
      return .25*(compareAt(q.xy-e,z)+compareAt(q.xy+e,z)+
                  compareAt(q.xy-e.yx,z)+compareAt(q.xy+e.yx,z));
    }
  `;
  const metal = `
    void main() {
      vec3 viewDir=normalize(cameraPosition-world);
      vec3 n=normalize(norm);
      if(dot(viewDir,n)<0.) n=-n;
      float incidence=dot(n,key), lit=visibility(incidence);
      vec3 r=reflect(-viewDir,n);
      float rim=pow(1.-clamp(dot(n,viewDir),0.,1.),3.);
      float silver=treatment.y;
      float bevel=step(1.5,stock);
      float wall=step(.5,stock)-bevel;
      float soft=softboxes(r);
      float strip=rakeLight();
      float low=band(world.x-world.y*.43+.42,.93);
      float hair=faceUV.y*1080.+sin(faceUV.x*12.)*.36;
      float mill=.033*sin(hair)*(1.-smoothstep(.9,3.,fwidth(hair)));
      float core=.025+.14*silver+.025*wall+low*(.034+.11*silver);
      float light=core+max(incidence,0.)*(.13+.22*silver)+(.14+.62*silver)*soft*(1.-.34*wall)
                 +rim*.27+bevel*(.26+.38*soft)+mill*(.42+silver);
      float l=light*(.36+.64*lit)+strip*(.55+.24*bevel)+impact*.095+treatment.x*(.36+soft*.22);
      if(treatment.z>.0 && stock<.5) {
        float coat=texture2D(engraving,faceUV).a;
        float lip=texture2D(engraving,faceUV+vec2(.001,.005)).a;
        float bright=.19+.22*low+.25*soft+.36*strip+.12*max(incidence,0.);
        l=mix(l,bright,treatment.z*coat)+.77*(lip-coat)*treatment.z;
      }
      gl_FragColor=finishTone(l);
    }
  `;
  const composite = `
    varying vec2 st;
    uniform sampler2D imageMap;
    uniform vec2 origin;
    uniform float caption, story;
    uniform float aspect, floorLine, reflection, flash, travel, narrow, cover;
    void main() {
      vec3 ink=vec3(19.,19.,22.)/255.;
      float y=1.-st.y;
      float dx=(st.x-origin.x)*aspect;
      float depth=y-floorLine;
      float pool=exp(-dx*dx*5.-abs(depth)*11.)*(1.-smoothstep(.04,.42,travel));
      vec3 room=ink+vec3(.043*pool);
      if(reflection>0. && depth>0. && depth<.31) {
        float lod=3.1+depth*16.;
        vec2 uv=vec2(st.x,1.-floorLine+depth*.94);
        vec2 d=vec2(.007+.04*depth,0.);
        vec3 ref=(textureLod(imageMap,uv,lod).rgb*2.+textureLod(imageMap,uv-d,lod).rgb
                       +textureLod(imageMap,uv+d,lod).rgb)*.25;
        room+=ref*exp(-depth*10.)*smoothstep(0.,.064,depth)*reflection*.29;
      }
      vec4 item=texture2D(imageMap,st);
      vec3 glow=textureLod(imageMap,st,4.).rgb;
      vec3 color=room*(1.-item.a)+item.rgb+glow*(.078+.15*flash);
      color+=max(glow-.42,vec3(0.))*.14;
      float top=1.-smoothstep(.068,.19,y);
      float clearSide=narrow>.5?smoothstep(origin.y+.115,origin.y+.245,y):1.-smoothstep(.385,.56,st.x);
      float safe=max(top*.91,clearSide*.96)*(1.-smoothstep(.055,.29,travel));
      if(caption>0.) {
        float nav=narrow>.5?1.:max(1.-smoothstep(.14,.27,st.x),smoothstep(.52,.73,st.x));
        float copy=smoothstep(caption-.128,caption+.057,y);
        float passage=narrow>.5?smoothstep(.24,.50,y):1.-smoothstep(.45,.66,st.x);
        safe=max(.92*max(copy,nav*top)*(1.-smoothstep(.045,.24,travel)),.9*passage*story);
      }
      gl_FragColor=vec4(min(vec3(231.,231.,234.)/255.,mix(color,ink,safe*(1.-cover))),1.);
    }
  `;

  function studio(T,canvas,mobile,context) {
    const renderer=new T.WebGLRenderer({canvas,context});
    renderer.setClearColor(0,0);
    let broken=false;
    renderer.debug.onShaderError=()=>{ broken=true; };
    const stage=new T.Scene(), pivot=new T.Group(), parts=new T.Group();
    stage.add(pivot);
    pivot.add(parts);
    const camera=new T.PerspectiveCamera(35,1,.04,40);
    const sun=new T.OrthographicCamera(-3.85,3.85,3.85,-3.85,.08,16);
    sun.position.set(-3,5,3);
    sun.lookAt(0,0,0);
    sun.updateMatrixWorld();
    const dim=mobile?768:1024;
    const depth=new T.WebGLRenderTarget(dim,dim,{
      depthTexture:new T.DepthTexture(dim,dim),minFilter:T.NearestFilter,magFilter:T.NearestFilter
    });
    const shadow=new T.MeshDepthMaterial({side:T.DoubleSide,colorWrite:false});
    const picture=new T.WebGLRenderTarget(1,1,{
      generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter
    });
    const uniforms=values=>Object.fromEntries(Object.entries(values).map(([name,value])=>[name,{value}]));
    const light=uniforms({sunMatrix:new T.Matrix4().multiplyMatrices(sun.projectionMatrix,sun.matrixWorldInverse),
      shadowTex:depth.depthTexture,key:sun.position.clone().normalize(),texel:1/dim,sweep:0,impact:0});
    const screen=new T.Scene(), ortho=new T.OrthographicCamera(-1,1,1,-1,0,2);
    const settings=uniforms({imageMap:picture.texture,origin:new T.Vector2(),aspect:1,
      floorLine:.8,reflection:1,flash:0,travel:0,narrow:+mobile,cover:0,caption:0,story:0});
    const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      uniforms:settings,depthTest:false,depthWrite:false,
      vertexShader:'varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:composite
    }));
    quad.frustumCulled=false;
    screen.add(quad);

    // One submission per batch in each pass, independent of instance count.
    function batch(geometry,count,stamp=null,fragment=metal) {
      const map=stamp && new T.CanvasTexture(stamp);
      const material=new T.ShaderMaterial({
        defines:geometry.hasAttribute('stampRect')?{STAMP_ATLAS:1}:{},
        uniforms:{...light,engraving:{value:map}},side:T.DoubleSide,vertexShader:vertex,fragmentShader:lighting+fragment
      });
      const mesh=new T.InstancedMesh(geometry,material,count);
      const transform=new T.Object3D(), color=new T.Color();
      mesh.frustumCulled=false;
      parts.add(mesh);
      function place(i,x,y,z,rx,ry,rz,hot,silver,ink=0,sy=1,order='YXZ') {
        transform.position.set(x,y,z);
        transform.rotation.set(rx,ry,rz,order);
        transform.scale.set(1,sy,1);
        transform.updateMatrix();
        mesh.setMatrixAt(i,transform.matrix);
        mesh.setColorAt(i,color.setRGB(hot,silver,ink));
        if(i===0) mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
      }
      function dispose() {
        parts.remove(mesh);
        mesh.dispose();
        geometry.dispose();
        material.dispose();
        map?.dispose();
      }
      mesh.userData.release=dispose;
      return {mesh,place,dispose,map};
    }
    // A procedural surface must deform in precisely the same way during the
    // key's depth pass as it does through the camera. Both use one uniform set.
    let customDepth=null;
    function surface(geometry,vertexShader,fragment,values) {
      const params=uniforms(values);
      const shared={uniforms:{...light,...params},side:T.DoubleSide,vertexShader};
      const material=new T.ShaderMaterial({...shared,fragmentShader:lighting+fragment});
      customDepth=new T.ShaderMaterial({...shared,colorWrite:false,
        fragmentShader:'void main(){gl_FragColor=vec4(1.);} '});
      const mesh=new T.Mesh(geometry,material);
      mesh.frustumCulled=false;
      parts.add(mesh);
      mesh.userData.release=()=>{
        parts.remove(mesh);
        geometry.dispose();
        material.dispose();
        customDepth.dispose();
        customDepth=null;
      };
      const keys=Object.keys(params);
      return state=>{for(const name of keys) params[name].value=state[name];};
    }
    function size({w,h},quality) {
      const ratio=ratioFor(w,h,mobile)*(quality ? .68 : 1);
      if(renderer.getPixelRatio()!==ratio) renderer.setPixelRatio(ratio);
      if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio)) renderer.setSize(w,h,false);
      picture.samples=quality||mobile||ratio>=1.45?0:Math.min(4,renderer.capabilities.maxSamples);
      picture.setSize(canvas.width,canvas.height);
      settings.aspect.value=w/h;
    }
    function render(s,view,p,quality) {
      const {w,h}=view;
      const {x,y,scale,pitch,yaw,roll,distance,sweep,pulse,floor,aimX=0,aimY=0,aimZ=0}=s;
      pivot.rotation.set(pitch,yaw,roll,'ZXY');
      parts.position.set(-aimX,-aimY,-aimZ);
      // An orbit leaves the fragments and their cast shadows fixed in the room.
      if(s.orbit) {
        camera.quaternion.copy(pivot.quaternion).invert();
        camera.position.set(0,0,distance).applyQuaternion(camera.quaternion);
        pivot.rotation.set(0,0,0);
      } else camera.position.z=distance;
      camera.fov=360/Math.PI*Math.atan(.5*h/(scale*distance));
      camera.setViewOffset(w,h,.5*w-x,.5*h-y,w,h);
      light.sweep.value=sweep;
      light.impact.value=settings.flash.value=pulse;
      settings.origin.value.set(x/w,y/h);
      settings.floorLine.value=floor/h;
      settings.reflection.value=quality<2?(s.floorPower??(1-ramp(.01,.27,p))):0;
      settings.caption.value=s.caption||0;
      settings.story.value=s.story||0;
      settings.travel.value=p;
      settings.cover.value=+!!s.cover;
      stage.overrideMaterial=customDepth||shadow;
      renderer.setRenderTarget(depth);
      renderer.render(stage,sun);
      stage.overrideMaterial=null;
      renderer.setRenderTarget(picture);
      renderer.render(stage,camera);
      renderer.setRenderTarget(null);
      renderer.render(screen,ortho);
      if(broken || renderer.getContext().isContextLost()) throw Error('Studio unavailable');
    }
    function clear() {
      for(const mesh of [...parts.children]) mesh.userData.release();
    }
    function dispose() {
      clear();
      for(const item of [shadow,depth,picture,quad.geometry,quad.material,renderer]) item.dispose();
    }
    return {T,batch,surface,size,render,clear,dispose,mobile};
  }

  const $ = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const root=document.documentElement;
  const quiet=matchMedia('(prefers-reduced-motion:reduce)');
  const compact=matchMedia('(max-width:800px), (max-aspect-ratio:4/5)');

  const libraryURL=new URL('assets/three-170.min.js',document.currentScript.src);
  let loading;
  function loadThree() {
    return loading??=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=libraryURL;
      script.onload=()=>resolve(THREE);
      script.onerror=reject;
      document.head.append(script);
    });
  }

  // Change only the shared item for this pair of URLs. A mobile initial and
  // its desktop print must never occupy the same named snapshot together.
  function transitions() {
    let cleanup;
    function capture(event) {
      cleanup?.();
      const transition=event.viewTransition;
      if(!transition) return;
      const incoming=event.type==='pagereveal';
      const other=incoming?window.navigation?.activation?.from:event.activation?.entry;
      const slug=url=>url ? new URL(url).pathname.replace(/\/(?:index\.html)?$/,'').split('/').pop() : '';
      const here=slug(location.href), there=slug(other?.url);
      const detail=['devices','blog'].includes(here)?there:here;
      const list=here===detail?there:here;
      const key=list==='devices'?'profile-'+detail:list==='blog'?'proof-'+detail:'';
      const source=all('[data-transfer]').find(el=>el.dataset.transfer===key);
      const print=$('.impression canvas');
      const item=source?.classList.contains('initial') && !compact.matches && print?.dataset.slug===detail && scrollY>0
        ? print : source;
      const box=item?.getBoundingClientRect();
      const visible=box && box.width && box.top<innerHeight && box.bottom>0;
      if(visible) {
        item.style.viewTransitionName='carried-piece';
        item.classList.add('carrying');
      }
      const reset=()=>{
        if(cleanup!==reset) return;
        if(visible) {
          item.style.removeProperty('view-transition-name');
          item.classList.remove('carrying');
        }
        cleanup=null;
      };
      cleanup=reset;
      // A superseding navigation, viewport change or background tab can
      // cancel a capture. Release only the styles this navigation owns.
      transition.ready.catch(reset);
      transition.finished.then(reset,reset);
      if(quiet.matches || document.hidden || root.classList.contains('still')) transition.skipTransition();
    }
    window.addEventListener('pageswap',capture);
    window.addEventListener('pagereveal',capture);
  }
  transitions();

  function lettering(element) {
    const letters=[...element.textContent].map(value=>{
      const span=document.createElement('span');
      span.setAttribute('aria-hidden','true');
      span.textContent=value;
      return span;
    });
    element.replaceChildren(...letters);
    return letters;
  }

  function mount(page) {
    const hero=$('.hero'), art=$('.art'), film=$('.film'), drawing=$('.drawing');
    const button=$('.gesture'), cue=$('.cue'), circle=$('.cue circle'), status=$('.art [role=status]');
    const rows=all('.record'), print=$('.impression canvas'), paper=$('.paper');
    const sequence=$('.sequence'), list=!!$('.records');
    const cover=page.cover, deep=cover && location.hash && location.hash!=='#top';
    const lines=all('.line'), glyphs=lines.map(lettering), heading=$('h1');
    const signature=$('.signature'), signing=lettering(signature), footer=$('footer');
    const saved=history.state?.brizz;
    const introStart=now();
    const goingBack=performance.getEntriesByType('navigation')[0]?.type==='back_forward';
    const pointer={x:0,y:0,tx:0,ty:0,heat:0,over:0};
    const linked=rows.findIndex(row=>'#'+row.id===location.hash);
    let active=saved?.index??(linked>=0?linked:page.initial??0);
    let matches=[], over=-1, focused=-1, filter=saved?.filter??'';
    let context, gl=null, library=null, unavailable=false, motion=false, grip=null;
    let dirty=true, resize=true, retool=true, seen=true, visible=true, request=0;
    let seek=false, distance=0;
    let skip=!!saved||goingBack||!!location.hash||scrollY>1;
    let last=0, quality=0, slow=0, sampled=0, span=0;
    let view, buffer, scaleX=1, footerHeat=0, footerX=.5, prevScroll=scrollY;
    const centers=[];
    const headings=rows.map(row=>row.querySelector('h2'));
    const byline=$('.byline'), headline=$('.headline');
    let progress=0, printTween, lastPrint=-1;
    const visibleGesture=()=>progress<(cover ? .99 : sequence ? .135 : .17);


    function wake() {
      if(!request && !document.hidden) request=requestAnimationFrame(tick);
    }
    function refresh() { dirty=true; wake(); }
    function measureSoon() { resize=true; refresh(); }
    function takeover() { skip=true; refresh(); }
    function select(i,source='row',dir=Math.sign(i-active)) {
      if(!matches.includes(i)) return;
      if(i===active) {
        if(motion && source==='row') page.attend?.(i,now());
        return;
      }
      const previous=active;
      active=i;
      if(motion) page.select?.(i,previous,now(),dir,source);
      if(source==='art') status.textContent=page.label(i);
      redrawPrint();
      if(!motion) redrawStill();
      refresh();
    }
    function step(dir) {
      if(!matches.length) return;
      const next=(matches.indexOf(active)+dir+matches.length)%matches.length;
      select(matches[next],'art',dir);
    }
    function filterBy(value) {
      if(!list) return;
      filter=value;
      const prior=active;
      matches=[];
      rows.forEach((row,i)=>{
        row.hidden=i>=page.records.length || page.matches?.(i,filter)===false;
        if(!row.hidden) matches.push(i);
      });
      for(const b of all('[data-filter]')) b.setAttribute('aria-pressed',String(b.dataset.filter===filter));
      const empty=matches.length===0;
      art.hidden=$('.impression').hidden=empty;
      hero.classList.toggle('empty',empty);
      $('.empty-copy').hidden=!empty;
      if(empty) {
        active=-1;
        if(gl) suspend();
      } else if(!matches.includes(prior)) {
        if(view && !retool && prior>=0) select(matches[0]);
        else active=matches[0];
      }
      if(prior<0 || empty) { retool=true; measureSoon(); }
      else refresh();
    }
    const api={rows,select,step,refresh,get active(){return active;},get mobile(){return compact.matches;},
      redraw(){ redrawPrint(); if(!motion) redrawStill(); }};
    page.connect?.(api);
    for(const b of all('[data-filter]')) b.addEventListener('click',()=>filterBy(b.dataset.filter));
    filterBy(filter);
    rows.forEach((row,i)=>{
      row.addEventListener('pointerenter',e=>{
        if(e.pointerType==='touch' || !matches.includes(i)) return;
        over=i;
        if(focused<0){ takeover(); select(i); }
      });
      row.addEventListener('pointerleave',()=>{
        if(over===i) { over=-1; seek=true; refresh(); }
      });
      row.addEventListener('focusin',()=>{ focused=i; takeover(); select(i); });
      row.addEventListener('focusout',e=>{
        if(row.contains(e.relatedTarget)) return;
        focused=-1;
        if(over>=0) select(over);
        else { seek=true; refresh(); }
      });
      row.addEventListener('click',e=>{
        if(e.target.closest('a')) { takeover(); select(i); }
      });
    });

    function save(target=document.activeElement) {
      const focus=all('a[href],button').indexOf(target);
      try {
        history.replaceState({...history.state,brizz:{filter,index:active,y:scrollY,focus}},'');
      } catch { /* Some file viewers disable history writes. */ }
    }
    function restore() {
      const memory=history.state?.brizz;
      if(!memory) return;
      skip=true;
      filterBy(memory.filter);
      select(memory.index,'history');
      const el=all('a[href],button')[memory.focus];
      if(el && !el.closest('[hidden]')) el.focus({preventScroll:true});
      if(Math.abs(scrollY-memory.y)>1) window.scrollTo(0,memory.y);
      prevScroll=scrollY;
      measureSoon();
    }
    // A touch click need not focus its anchor. Remember the actual link
    // before navigation, while this document still owns the history entry.
    document.addEventListener('click',e=>{
      const link=e.target.closest('a[href]');
      if(link && !link.getAttribute('href').startsWith('#') && !e.defaultPrevented &&
         !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) save(link);
    });
    window.addEventListener('pagehide',stop);
    window.addEventListener('pageswap',()=>{if(!history.state?.brizz) save();});
    window.addEventListener('pageshow',e=>{if(e.persisted) restore(); refresh();});
    window.addEventListener('popstate',()=>{ if(history.state?.brizz) restore(); });
    window.addEventListener('hashchange',()=>{
      const target=rows.findIndex(row=>'#'+row.id===location.hash);
      if(target>=0) { takeover(); select(target); }
    });

    // A single interaction surface. Native clicks from assistive technology,
    // Space and Enter use the same tap action as a short pointer press.
    function track(e) {
      if(!motion || !visible) return;
      const box=hero.getBoundingClientRect();
      pointer.tx=e.clientX-box.left;
      pointer.ty=e.clientY-box.top;
      pointer.over=1;
      if(!grip || e.pointerId!==grip.id) return;
      const t=now(), dx=e.clientX-grip.x;
      grip.speed=mix(grip.speed,(dx-grip.dx)/Math.max(.008,t-grip.last),.64);
      grip.last=t;
      grip.dx=dx;
      grip.dy=e.clientY-grip.y;
      page.drag?.(grip,api);
      wake();
    }
    function begin(e) {
      if(grip || !motion || !visibleGesture() || e.button!==0 || !e.isPrimary) return;
      takeover();
      track(e);
      grip={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0,start:now(),last:now(),
        speed:0,width:view.aw,initial:active,u:(pointer.tx-view.left)/view.aw};
      button.setPointerCapture(e.pointerId);
      page.press?.(grip,api);
    }
    function release(e) {
      if(!grip || grip.id!==e.pointerId) return;
      const g=grip;
      grip=null;
      if(e.pointerType!=='mouse') pointer.over=0;
      const flick=Math.abs(g.dx)>14 && Math.abs(g.speed)>355 && now()-g.last<.16;
      const swipe=Math.abs(g.dx)>Math.min(g.width*.14,page.pullLimit||86) || flick;
      const tap=Math.hypot(g.dx,g.dy)<9;
      page.release?.({...g,swipe,tap},api);
      refresh();
    }
    function cancel() {
      if(grip) { page.cancel?.(api); refresh(); }
      grip=null;
      pointer.over=0;
    }
    hero.addEventListener('pointermove',track,{passive:true});
    hero.addEventListener('pointerleave',()=>{ if(!grip) pointer.over=0; });
    button.addEventListener('pointerdown',begin);
    button.addEventListener('pointerup',release);
    button.addEventListener('pointercancel',cancel);
    button.addEventListener('lostpointercapture',()=>{ if(grip) cancel(); });
    button.addEventListener('click',e=>{
      if(e.detail===0 && motion) { takeover(); page.tap(api); }
    });
    button.addEventListener('keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey) return;
      const dir={ArrowLeft:-1,ArrowUp:-1,ArrowRight:1,ArrowDown:1}[e.key];
      if(dir && matches.length>1) { e.preventDefault(); takeover(); step(dir); }
    });
    window.addEventListener('blur',cancel);
    document.addEventListener('focusin',e=>{
      takeover();
      if(e.target===signature) lower(progress);
    });
    // Keyboard users can always retrace the hero actions once back at the top.
    signature.addEventListener('click',()=>{
      if(location.hash==='#top') window.scrollTo(0,0);
    });
    for(const el of all('.record,.device,.link,.title-link,a.solid')) {
      el.addEventListener('pointermove',e=>{
        if(!motion || e.pointerType!=='mouse') return;
        const b=el.getBoundingClientRect();
        el.style.setProperty('--spot',clamp((e.clientX-b.left)/b.width)*100+'%');
        if(el.classList.contains('solid')) {
          el.style.setProperty('--mx',clamp((e.clientX-b.left-b.width/2)*.12,-9,9)+'px');
          el.style.setProperty('--my',clamp((e.clientY-b.top-b.height/2)*.23,-5,5)+'px');
        }
      });
      el.addEventListener('pointerleave',()=>{
        el.style.removeProperty('--mx');
        el.style.removeProperty('--my');
      });
    }
    signature.addEventListener('pointermove',e=>{
      if(!motion) return;
      const box=signature.getBoundingClientRect();
      footerX=(e.clientX-box.left)/box.width; footerHeat=1; refresh();
    });
    signature.addEventListener('pointerleave',()=>{ footerHeat=0; refresh(); });

    function redrawPrint() {
      if(!print || !view || active<0 || view.mobile) return;
      const ctx=print.getContext('2d');
      ctx.clearRect(0,0,print.width,print.height);
      page.print(ctx,active);
      if(motion && lastPrint>=0 && lastPrint!==active && progress>.24) {
        printTween?.cancel();
        printTween=print.animate([
          {opacity:.36,translate:'0 2.5%',scale:'.955',rotate:'-3deg'},
          {opacity:1,translate:'0 0',scale:'1',rotate:'0deg'}
        ],{duration:380,easing:ease});
      }
      lastPrint=active;
    }
    function redrawStill() {
      if(!view || active<0) return;
      const ctx=drawing.getContext('2d');
      ctx.clearRect(0,0,drawing.width,drawing.height);
      // Several scenes reuse a drawing function whose third argument selects ink.
      page.still(ctx,active);
    }
    function measure() {
      const b=hero.getBoundingClientRect(), a=art.getBoundingClientRect();
      const w=hero.clientWidth, h=hero.clientHeight, mobile=compact.matches;
      const left=a.left-b.left, top=a.top-b.top, aw=a.width, ah=a.height;
      if(view && view.mobile!==mobile) retool=true;
      view={w,h,aw,ah,mobile,left,top,cx:left+aw*.5,cy:top+ah*.435};
      if(sequence) {
        const delay=Math.max(0,h-innerHeight);
        sequence.style.setProperty('--pin',-delay+'px');
        sequence.parentElement.style.setProperty('--frame',h+'px');
        view.delay=delay;
        view.travel=Math.max(1,sequence.offsetHeight-h);
        page.layout(view);
      }
      // The proof only needs the small strip beside or above the article.
      buffer=cover?{w:aw,h:ah}:view;
      film.style.setProperty('--dx',(cover?0:-left)+'px');
      film.style.setProperty('--dy',(cover?0:-top)+'px');
      film.style.setProperty('--width',buffer.w+'px');
      film.style.setProperty('--height',buffer.h+'px');
      const ratio=ratioFor(aw,ah,mobile);
      const dw=Math.max(1,Math.floor(aw*ratio)), dh=Math.max(1,Math.floor(ah*ratio));
      const redraw=retool || !motion || drawing.width!==dw || drawing.height!==dh;
      if(drawing.width!==dw) drawing.width=dw;
      if(drawing.height!==dh) drawing.height=dh;
      scaleX=Math.min(1.085,heading.clientWidth/Math.max(1,...lines.map(el=>el.offsetWidth)));
      lines.forEach((line,i)=>{
        line.style.transform='scaleX('+scaleX+')';
        const row=line.getBoundingClientRect();
        centers[i]=glyphs[i].map(span=>[row.left-b.left+scaleX*(span.offsetLeft+.5*span.offsetWidth),row.top-b.top+.5*row.height]);
      });
      const gutter=parseFloat(getComputedStyle(footer).paddingLeft);
      signature.style.transform='scaleX('+((w-2*gutter)/signature.offsetWidth)+')';
      if(retool) {
        if(gl && gl.mobile!==mobile) suspend();
        page.prepare?.(mobile);
        retool=false;
        if(gl) {
          gl.clear();
          page.build(gl,active);
        }
      }
      if(redraw) redrawStill();
      redrawPrint();
      gl?.size(buffer,quality);
      resize=false;
      if(!gl && library && !unavailable && !quiet.matches && active>=0) start();
    }
    function lower(p) {
      const screen=innerHeight, y=scrollY;
      const boxes=matches.map(i=>rows[i].getBoundingClientRect());
      if((seek || y!==prevScroll) && !grip && focused<0 && over<0 && matches.length && y>2) {
        let best=Infinity, index=-1;
        boxes.forEach((r,k)=>{
          if(r.bottom<=0 || r.top>=screen) return;
          const delta=Math.abs(r.top+r.height*.5-screen*.5);
          if(delta<best){best=delta; index=matches[k];}
        });
        if(index>=0) select(index,'scroll');
      }
      seek=false;
      prevScroll=y;
      button.inert=!visibleGesture();
      if(sequence) headline.inert=p>.135;
      if(button.inert && grip) cancel();
      matches.forEach(index=>{
        const h=headings[index];
        const t=motion && index!==focused ? ramp(1.025,.865,h.getBoundingClientRect().top/screen) : 1;
        reveal(h,t);
      });
      if(print) {
        const amount=motion?ramp(.015,.65,p):1;
        print.style.clipPath=amount===1?'none':'inset(0 '+(100-amount*100)+'% 0 0)';
        print.style.transform=motion?'rotate('+((1-amount)*-11)+'deg)':'none';
      }
      page.lower?.(view,p,motion);
      const y0=signature.getBoundingClientRect().top;
      const end=y+screen>=root.scrollHeight-2 || document.activeElement===signature;
      signing.forEach((el,i)=>{
        const t=end||!motion?1:ramp(1.09-.025*i,.84-.025*i,y0/screen);
        const pull=motion?footerHeat*Math.exp(-Math.pow((footerX-(i+.5)/signing.length)*5.5,2)):0;
        el.style.transform='perspective(900px) rotateX('+((-86)*(1-t)+pull*13)+'deg) translateY('+((1-t)*34-pull*4)+'%)';
      });
    }
    function title(t,p,{pulse=0,cue:hint=1,bend}={}) {
      const exit=cover?0:ramp(.018,sequence ? .225 : .28,p);
      if(cover) t=2;
      const {w}=view;
      lines.forEach((line,i)=>{
        const sign=i%2?1:-1;
        const delay=Math.min(.097*i,.16);
        const mask=1-ramp(.19+delay,.88+delay,t);
        line.style.transform='translateX('+(sign*exit*w*.195)+'px) scaleX('+scaleX+')';
        line.style.opacity=1-exit;
        line.style.clipPath=mask?'polygon(-8% -30%,110% -30%,110% '+(118-159*mask)+'%,-8% '+(118-131*mask)+'%)':'none';
        glyphs[i].forEach((letter,k)=>{
          const [x,y]=centers[i][k];
          const d=Math.hypot(pointer.x-x,pointer.y-y)/Math.max(w*.079,64);
          const near=pointer.heat*Math.exp(-d*d);
          const stagger=Math.min(.30,.104*i+k*.024);
          const entrance=1-ramp(.18+stagger,.79+stagger,t);
          const flex=bend?bend(i,k,glyphs[i].length):sign*pulse*Math.sin(k*.62)*7;
          const shift=entrance*105-near*10+flex+exit*(k-4)*2.6;
          letter.style.transform='translateY('+shift+'%) rotate('+(entrance*sign*14-near*3+sign*exit*5+flex*.27)+'deg)';
        });
      });
      const opacity=cover?1:1-ramp(.01,.18,p);
      if(byline) byline.style.opacity=opacity*ramp(.39,.91,t);
      cue.style.opacity=opacity*(1-.51*pulse)*hint*ramp(.48,.95,t);
      circle.setAttribute('cx',29+(grip?clamp(grip.dx/9,-10,10):0));
      if(sequence) {
        page.compose(t,p,motion);
      } else hero.style.setProperty('--cut',paperCut(p,view,page.cut));
    }
    function stop() {
      cancel();
      cancelAnimationFrame(request);
      request=last=0;
    }
    function suspend() {
      cancel();
      gl?.dispose();
      gl=null;
      motion=false;
      printTween?.cancel();
      button.hidden=film.hidden=true;
      drawing.hidden=false;
      root.classList.remove('motion');
      root.classList.add('still');
      if(view) {
        pointer.heat=0;
        title(2,0);
        resize=true;
      }
      refresh();
    }
    function fallback() {
      unavailable=true;
      suspend();
    }
    function start() {
      if(quiet.matches || unavailable || active<0 || gl || !library || deep) return;
      try {
        gl=studio(library,film,view.mobile,context);
        gl.size(buffer,quality);
        page.build(gl,active);
        sampled=slow=last=span=0;
        motion=true;
        root.classList.remove('still');
        root.classList.add('motion');
        measureSoon();
      } catch { fallback(); }
    }
    async function mode() {
      if(deep || quiet.matches || !page.records.length) { skip=true; suspend(); return; }
      try {
        // Probe first. Three would log a creation error on unsupported systems.
        context??=film.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
        if(!context || context.isContextLost()) { fallback(); return; }
        library=await loadThree();
        if(!resize) start();
        else refresh();
      } catch { fallback(); }
    }
    function monitor(dt) {
      if(!dt) return;
      sampled++;
      span+=dt;
      if(dt>(view.mobile ? .045 : .026)) slow++;
      if(span<1.8 || sampled<12) return;
      const lower=slow>sampled*.7;
      sampled=slow=span=0;
      if(!lower) return;
      if(++quality===3) fallback();
      else gl.size(buffer,quality);
    }
    function tick(stamp) {
      request=0;
      if(document.hidden) return;
      if(resize) measure();
      if(dirty) {
        distance=sequence?scrollY-view.delay:view.h-paper.getBoundingClientRect().top;
        progress=motion?clamp(distance/(sequence?view.travel:view.h)):0;
        if(motion && cover) {
          const remaining=cover.getBoundingClientRect().top-innerHeight;
          progress=remaining<=0?1:clamp(distance/Math.min(144,Math.max(1,distance+remaining)));
        }
        dirty=false;
        lower(progress);
      }
      const p=progress;
      if(p>.005) skip=true;
      if(cover && p===1) {
        if(!button.hidden) {
          cancel();
          pointer.heat=0;
          title(2,1);
        }
        button.hidden=film.hidden=true;
        drawing.hidden=false;
        last=0;
        return;
      }
      // A fast scroll may skip the last visible frame of a pinned stage.
      if(motion && list && p>=.75) hero.style.setProperty('--cut','inset(0)');
      visible=seen && p<(list ? .75 : 1) && distance>-innerHeight;
      if(!motion || !visible) { last=0; return; }
      const time=stamp/1000, dt=last?Math.max(0,time-last):0;
      last=time;
      const elapsed=skip?5:Math.max(0,time-introStart);
      const follow=1-Math.exp(-Math.min(dt,.12)*10);
      const catchUp=pointer.heat<.02?1:follow;
      pointer.x=mix(pointer.x,pointer.tx,catchUp);
      pointer.y=mix(pointer.y,pointer.ty,catchUp);
      pointer.heat=mix(pointer.heat,pointer.over,follow);
      const mx=clamp((pointer.x-view.cx)/view.aw,-.68,.68)*pointer.heat;
      const my=clamp((pointer.y-view.cy)/view.ah,-.65,.65)*pointer.heat;
      try {
        const drift=3.55*Math.cos((time-1.03)*.43);
        const s=page.frame({time,dt:Math.min(dt,.09),p,elapsed,view,mx,my,heat:pointer.heat,grip,index:active,drift});
        title(elapsed,p,s);
        if(s.flat) {
          film.hidden=true;
          button.hidden=drawing.hidden=false;
          last=0;
          return;
        }
        // Begin on the chosen bevel. Blend into the slower return of the
        // same strip light, without jumping to a new highlight on frame two.
        const sweep=mix(page.sweepFrom,3.55,ramp(0,1.03,elapsed));
        s.sweep=mix(sweep,s.sweep??drift,ramp(1.03,1.45,elapsed));
        gl.render(s,buffer,p,quality);
        film.hidden=button.hidden=false;
        drawing.hidden=true;
        if(time-introStart>1.1 && !grip) monitor(dt);
      } catch { fallback(); }
      if(motion) wake();
    }
    film.addEventListener('webglcontextlost',e=>{e.preventDefault(); fallback();});
    quiet.addEventListener('change',mode);
    document.addEventListener('visibilitychange',()=>{if(document.hidden) stop(); else refresh();});
    window.addEventListener('scroll',refresh,{passive:true});
    window.addEventListener('resize',measureSoon,{passive:true});
    new ResizeObserver(measureSoon).observe(hero);
    new IntersectionObserver(([entry])=>{seen=entry.isIntersecting; refresh();}).observe(cover?art:hero);
    measure();
    if(saved) restore();
    refresh();
    mode();
    if(!document.fonts.check('420 64px "Stack Sans Headline"')) {
      document.fonts.ready.then(()=>{retool=true; measureSoon();});
    }
  }

  function reveal(el,t) {
    el.style.clipPath=t>=1?'none':'inset('+(48-65*t)+'% -12% '+(52-69*t)+'% -12%)';
  }
  function paperCut(p,{w,h,mobile},kind) {
    if(kind==='corner') {
      const open=ramp(.52,1,p);
      return 'polygon(0 100%,100% '+(100-open*(mobile?5:17))+'%,100% 100%)';
    }
    const open=ramp(kind==='strike' ? .55 : .48,.735,p);
    if(!open) return 'inset(50%)';
    if(open===1) return 'inset(0)';
    if(kind==='spring') return 'polygon(0 0,100% 0,100% '+(open*100)+'%,0 '+(open*114)+'%)';
    const mid=kind==='strike'?22:kind==='gauge'?mix(29,20,open):25;
    const slant=kind==='sightline'?Math.min(55,22*w/h):kind==='gauge'?0:kind==='strike'?12:23;
    const gap=(85+slant)*open;
    return 'polygon(0 '+(mid+slant-gap)+'%,100% '+(mid-slant-gap)+'%,100% '+(mid-slant+gap)+'%,0 '+(mid+slant+gap)+'%)';
  }
  return {mount,clamp,mix,ramp,shots,now,opening,ease,reveal};
})();

