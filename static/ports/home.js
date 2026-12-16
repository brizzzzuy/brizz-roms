// Free spin · the original 72 vanes, flick and flight through the bore.
BrizZ.scene = data => {
  'use strict';
  const {devices}=data;
  const {clamp,mix,ramp,reveal,now}=BrizZ;
  const $ = s => document.querySelector(s);
  const all = s => [...document.querySelectorAll(s)];
  const { abs, sin, cos, PI, pow, sqrt, min, max, exp, hypot, round } = Math;
  const tau = 2 * PI;
  const easeOut=t=>1-pow(1-clamp(t),4);
  const paper = $('.paper'), lede = $('.lede'), gesture = $('.gesture');
  const ink = $('.rotor-print canvas'), inkPen = ink.getContext('2d');
  const paragraphs = all('.passage p'), reasons = all('.reason'), models = all('.model');
  const deviceHead=$('.devices h2'), guideHead=$('.guide h2'), steps=all('.guide li');
  let twist=0,open=false,life=0,update,layoutView;
  let act={time:-10,from:0,turn:0,dir:1,kick:0};
  const count=72;

  // A single two-sided lamina. The final few samples at each lip turn into the bevel.
  const vertex = `
    attribute float blade;
    uniform float angle, aperture, unseated, aim, reach, clockTime, winding;
    uniform mat4 sunMatrix;
    varying vec3 world, norm;
    varying vec4 fromSun, surface;

    vec3 profile(float u, float v, float a, float p, float lift, float flight) {
      float fan = sin(3.14159265*p);
      float lip = pow(abs(v), 12.0);
      float r = .596 + .96*u + (.32-.26*u)*p + .30*fan + flight + lift*(.05+.12*u);
      float arc = (1.02-.59*p)*u - .19*sin(3.*u) + .07*sin(a);
      float t = a + arc + (.083-.16*p+.063*fan)*v + winding*(u-.5) + flight*.67;
      float z = (.27+.12*p)*sin(3.14159265*u) - .08*u
        + (.144-.22*p-.13*fan)*v + .16*sin(2.*a+3.*u)*(1.-p)
        + .045*fan*sin(a*5.) + .015*sin(3.*a+clockTime+u)
        + lift*.16 + flight*.35 - .009*lip*(1.-2.*p);
      return vec3(r*cos(t),r*sin(t),z);
    }
    void main(){
      float u=position.x, v=position.y, a=blade+angle;
      float delay=.17*(1.+sin(blade-1.3));
      float p=smoothstep(0.,1.,aperture*1.34-delay);
      float lift=reach*pow(max(0.,cos(a+.56-aim)),16.);
      float flight=unseated*(.32+.68*pow(.5+.5*sin(2.*blade+.8),2.));
      vec3 point=profile(u,v,a,p,lift,flight);
      vec3 du=profile(u+.001,v,a,p,lift,flight)-point;
      vec3 dv=profile(u,v+.001,a,p,lift,flight)-point;
      vec4 wp=modelMatrix*vec4(point,1.);
      world=wp.xyz;
      norm=mat3(modelMatrix)*normalize(cross(du*1000.,dv*1000.));
      fromSun=sunMatrix*wp;
      surface=vec4(u,v,p,lift);
      gl_Position=projectionMatrix*viewMatrix*wp;
    }
  `;
  const silver = `
    varying vec4 surface;
    void main() {
      float u=surface.x, v=surface.y, p=surface.z;
      vec3 eye=normalize(cameraPosition-world);
      vec3 n=normalize(norm);
      if(dot(n,eye)<0.) n=-n;
      float incidence=dot(n,key), front=max(0.,incidence);
      float lit=visibility(incidence);
      float edge=mix(v,-v,p);
      float occlusion=(.12+.88*pow(max(.0,edge*.5+.5),1.22))*(.65+.35*sin(2.15*u+.12));
      vec3 r=reflect(-eye,n);
      float fresnel=pow(1.-clamp(dot(n,eye),0.,1.),4.);
      float boxes=softboxes(r);
      float rake=rakeLight();
      float spec=boxes*(.80+.20*lit)+rake*1.12+surface.w*.67;
      float milling=.5+.5*sin(u*880.+sin(v*7.)*.6);
      float satin=(milling-.5)*.068*(1.-smoothstep(.001,.012,fwidth(u)));
      float chamfer=max(smoothstep(.964,.996,abs(v)),smoothstep(.984,.999,abs(u*2.-1.)));
      float l=occlusion*(.027+front*(.09+.18*lit)+spec*(.82+satin)+.42*fresnel+.39*p)
        +chamfer*(.058+.27*spec+.11*lit)+impact*(.16+.31*spec)+rake*.13;
      gl_FragColor=finishTone(l);
    }
  `;
  function build(gl) {
    const {T,mobile:portrait}=gl;
    const shape=new T.InstancedBufferGeometry();
    const coords=[], indices=[];
    const edge=[-1,-.986,-.955,-.9,-.7,-.35,0,.35,.7,.9,.955,.986,1];
    const segments=portrait?40:64;
    for(let i=0;i<=segments;i++) {
      const u=.5-.5*cos(PI*i/segments);
      for(let j=0;j<edge.length;j++) {
        const k=coords.length/3;
        coords.push(u,edge[j],0);
        if(i && j) indices.push(k-edge.length-1,k,k-edge.length,k-edge.length-1,k-1,k);
      }
    }
    shape.setAttribute('position',new T.Float32BufferAttribute(coords,3));
    shape.setAttribute('blade',new T.InstancedBufferAttribute(Float32Array.from({length:count},(_,i)=>i*tau/count),1));
    shape.instanceCount=count;
    shape.setIndex(indices);
    update=gl.surface(shape,vertex,silver,
      {angle:0,aperture:0,unseated:0,aim:0,reach:0,clockTime:0,winding:0});
  }

  // Rasterize the same curved surface once for the static composition.
  function still(ctx) {
    const {canvas:fallback}=ctx, {mobile:portrait,caption:titleTop,artY,artSize}=layoutView;
    const s={tilt:-1.045,roll:.348,d:6.85,x:portrait ? .5 : .485,y:artY,scale:artSize,
      angle:.31,aperture:0,reach:0,aim:0,unseated:0,winding:0,clockTime:0,
      sweep:1.05,floor:artY+artSize*1.38};
    const w=fallback.width,h=fallback.height;
    const pixels=ctx.createImageData(w,h), zBuffer=new Float32Array(w*h);
    const color=pixels.data;
    new Uint32Array(color.buffer).fill(0xff161313);
    zBuffer.fill(-100);
    function triangle(a,b,c) {
      const x0=a[0],y0=a[1],x1=b[0],y1=b[1],x2=c[0],y2=c[1];
      const area=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2);
      if(abs(area)<1e-6) return;
      const l=max(0,Math.ceil(min(x0,x1,x2))),r=min(w-1,max(x0,x1,x2));
      const t=max(0,Math.ceil(min(y0,y1,y2))),bottom=min(h-1,max(y0,y1,y2));
      const dx=(y1-y2)/area,dy=(y2-y0)/area;
      for(let y=t;y<=bottom;y++){
        let u=(l-x2)*dx+(x2-x1)*(y-y2)/area, v=(l-x2)*dy+(x0-x2)*(y-y2)/area;
        for(let x=l;x<=r;x++,u+=dx,v+=dy){
          const m=1-u-v;
          if(u<0 || v<0 || m<0) continue;
          const i=y*w+x,d=u*a[2]+v*b[2]+m*c[2];
          if(d<zBuffer[i])continue;
          zBuffer[i]=d;
          const value=u*a[3]+v*b[3]+m*c[3];
          color[4*i]=color[4*i+1]=value;
          color[4*i+2]=value+(255-value)*.012;
        }
      }
    }
    const ca=cos(s.tilt),sa=sin(s.tilt),cr=cos(s.roll),sr=sin(s.roll);
    const band=(x,b)=>exp(-x*x/(b*b));
    const cols=8,steps=32,strip=Array.from({length:(cols+1)*2},()=>new Float32Array(4));
    for(let i=0;i<count;i++){
      const base=i*tau/count, a=base+s.angle;
      const p=ramp(0,1,s.aperture*1.34-.17*(1+sin(base-1.3))), fan=sin(PI*p);
      const lift=s.reach*pow(max(0,cos(a+.56-s.aim)),16);
      const flight=s.unseated*(.32+.68*pow(.5+.5*sin(2*base+.8),2));
      const tv=.083-.16*p+.063*fan,zv=.144-.22*p-.13*fan;
      for(let j=0;j<=steps;j++){
        const u=j/steps, du=.96-.26*p+.12*lift;
        const r=.596+.32*p+.30*fan+flight+lift*.05+du*u;
        const angle=a+(1.02-.59*p)*u-.19*sin(3*u)+.07*sin(a)+s.winding*(u-.5)+flight*.67;
        const tu=1.02-.59*p-.57*cos(3*u)+s.winding;
        const z0=(.27+.12*p)*sin(PI*u)-.08*u+.16*sin(2*a+3*u)*(1-p)+.045*fan*sin(5*a)
          +.015*sin(3*a+s.clockTime+u)+lift*.16+flight*.35;
        const zu=PI*(.27+.12*p)*cos(PI*u)-.08+.48*cos(2*a+3*u)*(1-p);
        const row=(j%2)*(cols+1), prev=cols+1-row;
        for(let k=0;k<=cols;k++){
          const v=k*2/cols-1,ct=cos(angle+tv*v),st=sin(angle+tv*v);
          const z=z0+zv*v,dy=r*st*ca-z*sa;
          const X=r*ct*cr-dy*sr,Y=r*ct*sr+dy*cr,Z=r*st*sa+z*ca;
          const radial=r*(tu*zv-tv*zu),tangent=-du*zv,axial=du*r*tv;
          const aX=ct*radial-st*tangent, aY=st*radial+ct*tangent,tilted=ca*aY-sa*axial;
          let nx=aX*cr-tilted*sr,ny=aX*sr+tilted*cr,nz=sa*aY+ca*axial;
          const inv=1/sqrt(nx*nx+ny*ny+nz*nz+.00000001);
          const ev=1/sqrt(X*X+Y*Y+(s.d-Z)*(s.d-Z));
          const eye=(-nx*X-ny*Y+nz*(s.d-Z))*inv*ev;
          const rx=nx*2*eye*inv+X*ev,ry=ny*2*eye*inv+Y*ev,rz=nz*2*eye*inv-(s.d-Z)*ev;
          const key=max(0,(-nx*.457+ny*.762+nz*.457)*inv*Math.sign(eye));
          const lamps=band(ry+.3*rx-.4,.21)+.84*band(rx-.75,.12)+.83*band(rz+.5,.07)
            +.36*band(ry+.79,.17)+.52*band(rx+.58,.10)+band(X+Y*.6-s.sweep,.16)+lift*.67;
          const ao=(.12+.88*pow(.5+.5*v*(1-2*p),1.22))*(.65+.35*sin(2.15*u+.12));
          const pt=strip[row+k],scale=s.scale*h*s.d/(s.d-Z);
          pt[0]=s.x*w+scale*X; pt[1]=s.y*h-scale*Y; pt[2]=Z;
          pt[3]=min(231,19+ao*(6+key*61+lamps*200+107*pow(1-abs(eye),4)+96*p)
            +(k===0 || k===cols?13+30*lamps:0));
          if(j && k) {
            triangle(strip[prev+k-1],pt,strip[prev+k]);
            triangle(strip[prev+k-1],strip[row+k-1],pt);
          }
        }
      }
    }
    for(let y=0;y<h;y++) {
      const a=y/h, title=ramp(titleTop-.12,titleTop+.105,a)*.87;
      const top=(1-ramp(.054,.153,a))*.82;
      const mirror=round((2*s.floor-a)*h);
      for(let x=0;x<w;x++) {
        const i=(y*w+x)*4;
        const navArea=max(1-ramp(.14,.27,x/w),ramp(.52,.73,x/w));
        const shade=1-max(title,top*(portrait?1:navArea));
        let value=color[i];
        if(a>s.floor && mirror>0 && mirror<h && x>=2 && x<w-2 && value===19) {
          const ref=(mirror*w+x)*4;
          value+=((color[ref]+color[ref+8]+color[ref-8])/3-19)*.083;
        }
        color[i]=color[i+1]=19+(value-19)*shade;
        color[i+2]=22+(value-19)*.987*shade;
      }
    }
    ctx.putImageData(pixels,0,0);
  }

  // Motion is sampled, never stepped through a fixed number of frames.
  function pose(now) {
    const t=max(0,now-act.time);
    const value=mix(act.from,+open,ramp(0,.93,t));
    const turn=act.turn+act.dir*act.kick*easeOut(t/1.62);
    const energy=act.kick ? sin(PI*ramp(0,1.06,t)) : 0;
    return {value,turn,energy};
  }
  function release({swipe,tap,dx}) {
    const time=now(), current=pose(time);
    const commit=swipe||tap;
    if(commit) open=!open;
    act={time,from:current.value,turn:current.turn,dir:dx<0?-1:1,kick:commit?tau*.69:0};
    const label=open?'Flick to close':'Flick to open';
    gesture.setAttribute('aria-label',label+' rotor');
    $('.cue span').textContent=label;
  }
  function layout(view) {
    layoutView=view;
    const {w,h,ah,mobile}=view;
    const title=$('h1').getBoundingClientRect();
    const front=$('.headline').getBoundingClientRect();
    const top=title.top-front.top;
    const room=max(100,top-$('header').offsetHeight-52);
    view.artY=mobile?($('header').offsetHeight+room*.48)/ah:.385;
    view.artSize=mobile?min(w*.282,room*.357)/ah:min(.28,.182*w/ah);
    view.caption=(top+title.height*.06)/ah;
    view.cy=view.artY*h;
    gesture.style.setProperty('--reach',top+'px');
    const size=round(min(1500,ink.clientWidth*min(2,devicePixelRatio||1)));
    if(size>0 && size!==ink.width) ink.width=ink.height=size;
  }
  function frame({time,dt,p,elapsed,view,grip,mx,my,heat}) {
    const {mobile:portrait,w:width,h:height,artY,artSize}=view;
    life+=dt;
    const load=grip?clamp(grip.dx/min(width*.22,213),-1,1):0;
    twist=mix(twist,load,1-exp(-dt*(grip?15:6.8)));
    const current=pose(time);
    const chase=ramp(.31,.84,p);
    const opened=mix(current.value,1,chase);
    const energy=current.energy;
    const orbit=life*.67;
    const restRoll=.348-.51*opened+.048*sin(.73*orbit);
    const restTilt=-1.045+.4*opened+.042*sin(orbit);
    const restSize=artSize*(1-opened*.175);
    const baseX=portrait ? .5 : .485;
    // Each stop is [scroll fraction, centre x, centre y, projected scale, tilt, roll, lens distance].
    const shots=[
      [0,baseX,artY,restSize,restTilt,restRoll,6.85],
      [.235,portrait ? .56 : .59,portrait ? .37 : .51,portrait ? .31 : .49,-1.42,.56,4.7],
      [.44,portrait ? .61 : 1.128,portrait ? .04 : .5,portrait ? .372 : .648,-.72,-.58,4.15],
      [.665,portrait ? .62 : 1.33,portrait ? -.147 : .49,portrait ? .311 : .61,-.58,-.94,3.55],
      [.855,.5,.5,portrait ? .241 : .362,-.065,-1.68,4.6],
      [1,.5,.5,.928,0,-2.36,2.55]
    ];
    const [x,y,scale,tilt,roll,d]=BrizZ.shots(shots,p);
    const intro=BrizZ.opening(elapsed), seating=1-ramp(.115,.64,elapsed);
    const touch=1-ramp(.7,.91,p);
    const lens=touch*(1-intro);
    const contactX=(.5+mx-x)*width/height, contactY=y-artY-my;
    const s={};
    s.d=mix(d,3.74,intro);
    s.scale=mix(scale,portrait ? .76 : 1.12,intro**1.65)*(1+energy*.38-abs(twist)*.085);
    s.tilt=mix(tilt,-.61,intro)+lens*(my*.223+energy*.245);
    s.roll=mix(roll,-.44,intro)+lens*(mx*.152+twist*.23);
    s.x=mix(x,portrait ? .94 : 1.02,intro**1.45)+lens*(mx*.044+.007*sin(orbit*.43));
    s.y=mix(y,.245,intro)+lens*(my*.037+.008*sin(orbit*.91));
    s.aperture=opened;
    s.angle=life*.069+current.turn+twist*.94-1.9*intro+3.46*p;
    s.aim=Math.atan2(contactY,contactX)-s.roll;
    s.reach=heat*touch*(.2+.8*(1-ramp(.9,2.4,hypot(contactX,contactY)/s.scale)));
    s.clockTime=orbit;
    s.winding=twist*.64;
    s.unseated=seating*.42+energy*.19;
    update(s);
    return {
      x:s.x*width,y:s.y*height,scale:s.scale*height,distance:s.d,pitch:s.tilt,yaw:0,roll:s.roll,
      pulse:energy,caption:view.caption,cue:1-.62*energy,
      story:ramp(.222,.365,p)*(1-ramp(.698,.816,p)),
      floor:(artY+artSize*1.38)*height,floorPower:(1-ramp(.02,.22,p))*(1-intro),
      bend:(i,k)=>energy*sin(.54*k-5*opened)*13+twist*(k-6)*1.45
    };
  }
  function compose(t,p,motion) {
    const a=ramp(.4,.97,t);
    lede.style.opacity=(1-ramp(.015,.15,p))*a;
    lede.style.clipPath=a===1?'none':'inset(-10% '+((1-a)*109-6)+'% -10% -10%)';
    if(!motion) {
      paragraphs.forEach(el=>el.removeAttribute('style'));
      return;
    }
    paragraphs.forEach((el,i)=>{
      const enter=ramp(.245+.095*i,.406+.078*i,p), exit=ramp(.68+.036*i,.777+.022*i,p);
      el.style.clipPath='inset('+(exit*111-5)+'% -4% '+((1-enter)*111-5)+'% -4%)';
      el.style.opacity=clamp(enter*3)*(1-exit);
      el.style.transform='translateX('+((1-enter)*-4+exit*8)+'%)';
    });
  }
  // On paper each blade is a brush stroke. Interpolate the endpoints and control points
  // so the same physical order survives the change from rotor to speed, lens and knot.
  function printRotor(step,turn) {
    const size=ink.width;
    inkPen.setTransform(size/1000,0,0,size/1000,size*.5,size*.5);
    inkPen.clearRect(-500,-500,1000,1000);
    inkPen.fillStyle='#131316';
    const n=52;
    const polar=(r,a)=>[r*cos(a),r*sin(a)];
    const knot=(a,r=1)=>[368*r*cos(a),264*r*sin(2*a)];
    const brushSizes=[17,8.2,17,12];
    const i=min(2,Math.floor(step)),g=ramp(i+.17,i+.83,step);
    for(let j=0;j<n;j++){
      const q=j/n, a=q*tau, b=a+turn*.45;
      const wave=-366+732*q, bend=sin(q*tau-1.1);
      const radius=409+36*sin(2*b);
      const poses=[
        [...polar(158,b-.48),...polar(335,b-.43),...polar(radius,b+.14),...polar(165,b-.356)],
        [wave-54,-135+bend*115,wave+4,139*bend,wave+32,194+bend*139,wave-63,-135+bend*115],
        [...polar(97,a+turn*.65),...polar(226,a+turn*.65+.97),
         ...polar(442,a+turn*.65+1.115),...polar(121,a+turn*.65+.304)],
        [...knot(b),...knot(b+.12,.88),...knot(b+.86,.59),...knot(b+.069)]
      ];
      const [x,y,cx,cy,tx,ty,dx,dy]=poses[i].map((v,k)=>mix(v,poses[i+1][k],g));
      const len=max(hypot(tx-x,ty-y),1);
      const nx=-(ty-y)/len,ny=(tx-x)/len;
      const brush=mix(brushSizes[i],brushSizes[i+1],g)*(1+.27*sin(q*tau*2+turn));
      inkPen.beginPath();
      inkPen.moveTo(x,y);
      inkPen.quadraticCurveTo(cx,cy,tx,ty);
      inkPen.lineTo(tx+nx*brush,ty+ny*brush);
      inkPen.quadraticCurveTo(cx+nx*brush,cy+ny*brush,dx,dy);
      inkPen.closePath();
      inkPen.fill();
    }
  }
  function lower(view,p,motion) {
    const {w,h,travel,mobile}=view;
    const center=innerHeight*(mobile ? .69 : .49);
    if(motion && p<1) {
      const radius=hypot(w,h)*.51*ramp(.843,.999,p);
      paper.style.clipPath='circle('+radius+'px at 50% '+(.5*h-travel*(1-p))+'px)';
    } else paper.style.clipPath='none';
    const rects=reasons.map(el=>el.getBoundingClientRect());
    const show=(el,a=1.035,b=.79)=>motion?ramp(a,b,el.getBoundingClientRect().top/innerHeight):1;
    if(!motion || (rects[0].top<innerHeight && rects.at(-1).bottom>0)) {
      const centers=rects.map(r=>r.top+r.height*.5);
      let step=0;
      reasons.forEach((reason,i)=>{
        if(i) step+=clamp((center-centers[i-1])/(centers[i]-centers[i-1]));
        const el=reason.firstElementChild, v=show(el);
        el.style.transform='translateX('+(-6*(1-v))+'%)';
        reveal(el,v);
      });
      const rect=ink.getBoundingClientRect();
      if(!motion || (rect.top<innerHeight && rect.bottom>0))
        printRotor(motion?step:0,motion?(center-centers[0])/innerHeight:0);
    }
    const drift=show(deviceHead);
    deviceHead.style.transform='translateX('+(10*(1-drift))+'%)';
    reveal(deviceHead,drift);
    for(const model of models){
      const name=model.firstElementChild, n=show(model);
      name.style.scale=(.81+.19*n)+' 1';
      reveal(name,n);
    }
    reveal(guideHead,show(guideHead));
    steps.forEach(el=>reveal(el,show(el)));
  }
  function connect(api) {
    const observer=new ResizeObserver(api.refresh);
    for(const device of devices) {
      const panel=document.getElementById(device.codename);
      const button=panel?.previousElementSibling.querySelector('.model');
      if(!button) continue;
      observer.observe(panel);
      button.disabled=false;
      button.addEventListener('click',()=>{
        const showing=button.getAttribute('aria-expanded')==='true';
        button.setAttribute('aria-expanded',String(!showing));
        panel.setAttribute('aria-hidden',String(showing));
        api.refresh();
      });
    }
  }
  return {records:devices,sweepFrom:-2.9,build,connect,layout,still,frame,compose,lower,release,pullLimit:126,
    tap:()=>release({tap:true,dx:0}),cancel:()=>{twist=0;}};
};
