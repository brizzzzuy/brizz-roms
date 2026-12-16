// One sightline. In the header's 36 × 34 viewBox the two outside vanes
// are a half-turn apart. Cut across the occupied width, from x=1 to x=35.
BrizZ.scene = data => {
  'use strict';
  const {members}=data, {clamp,mix,ramp,shots,profile,now}=BrizZ;
  const {PI,min,max,sin,cos,exp,abs}=Math;
  const vane=[[7,3],[35,3],[11,14],[16,9],[1,9]];
  const diagonal=[[1,21],[35,6],[31,13],[1,28]];
  const eye=9, unit=4/34, ink='#131316', paper='#E7E7EA';
  const slices=[];
  let stock, floor, base, position, orbit=0, start=-10, from=0, swing=false;
  let selected=-1, selectedAt=-10;

  function clip(shape,x,sign) {
    const path=[];
    let a=shape.at(-1);
    for(const b of shape) {
      if((a[0]-x)*(b[0]-x)<0)
        path.push([x,mix(a[1],b[1],(x-a[0])/(b[0]-a[0]))]);
      if(sign*(b[0]-x)>=0) path.push(b);
      a=b;
    }
    return path;
  }
  const band=(shape,l,r)=>clip(clip(shape,l,1),r,-1);
  function outside(l,r) {
    // A cut ending before the notch can leave two separate islands.
    if(r>16) return [band(vane,l,r)];
    return [
      band([[7,3],[16,3],[16,9],[1,9]],l,r),
      band([[11,14],[16,9],[16,14-55/24]],l,r)
    ];
  }
  function prepare() {
    slices.length=0;
    const n=members.length;
    for(let i=0;i<n;i++) {
      const left=1+34*i/n,right=1+34*(i+1)/n;
      const lower=outside(36-right,36-left).map(loop=>loop.map(([x,y])=>[36-x,34-y]));
      const shapes=[...outside(left,right),band(diagonal,left,right),...lower];
      slices.push({left,right,z:n===1?0:3.12*(i/(n-1)-.5),
        shapes:shapes.filter(loop=>loop.length>=3)});
    }
  }

  // Receive the shared key's actual depth pass. Fade out both the floor
  // and its shadows before the edge of the pool of light.
  const receiver=`
    void main() {
      float shade=visibility(key.y);
      float pool=exp(-.058*world.x*world.x-.088*world.z*world.z);
      float alpha=pool*.86;
      vec3 color=(vec3(19.,19.,22.)+vec3(shade*22.))/255.;
      gl_FragColor=vec4(color*alpha,alpha);
    }
  `;
  function build(gl) {
    const {T,mobile}=gl, blank=profile.mill(T);
    const count=slices.length;
    for(const slice of slices) {
      const {left,right,z}=slice;
      const depth=min(.31,3.8/count);
      const bevel=count>(mobile?38:90)?0:min(.023,depth*.14);
      slice.begin=blank.count;
      for(const loop of slice.shapes) {
        const face=loop.map(([x,y])=>[(x-18)*unit,(17-y)*unit]);
        blank.add(face,z-depth,depth,bevel);
      }
      slice.end=blank.count;
      slice.lo=(left-18)*unit;
      slice.hi=(right-18)*unit;
    }
    const g=blank.result();
    position=g.attributes.position.setUsage(T.DynamicDrawUsage);
    // Projection from the eye multiplies lengths by eye / (eye - z).
    // Apply the reciprocal to every plane, including the back of each cut,
    // so even the side walls disappear when the camera seats.
    for(const {begin,end,lo,hi} of slices) for(let j=begin;j<end;j++) {
      const z=position.getZ(j), k=(eye-z)/eye;
      position.setXYZ(j,clamp(position.getX(j),lo,hi)*k,position.getY(j)*k,z);
    }
    g.computeVertexNormals();
    base=position.array.slice();
    stock=gl.batch(g,1);
    floor=gl.batch(new T.PlaneGeometry(22,22),1,null,receiver);
    floor.place(0,0,-2.19,0,-PI/2,0,0,0,0);
  }

  function attend(i,t) { selected=i; selectedAt=t; }
  function select(i,previous,t,dir,source) {
    if(source!=='history') attend(i,t);
  }
  function press(g) {
    g.angle=orbit;
    start=selectedAt=-10;
  }
  function drag(g) { orbit=clamp(g.angle+2.92*g.dx/g.width,-1.56,1.56); }
  function settle(replay) {
    start=now();
    from=orbit;
    swing=replay;
  }
  function tap() { settle(true); }
  function release(g) { settle(g.tap); }
  function cancel() { settle(false); }

  function frame({view,time,elapsed,p,mx,my,heat,grip,drift}) {
    const {aw,ah,cx,cy,w,h}=view;
    const t=time-start, age=time-selectedAt;
    const open=BrizZ.opening(elapsed);
    if(!grip) {
      if(t<1.15) {
        const side=swing?mix(from,1.39,ramp(0,.29,t)):from;
        orbit=side*(1-ramp(swing?.29:0,swing?.92:.65,t));
      } else orbit=1.45*open;
    }
    const timeLeft=swing?.92:.65;
    const snap=max(sin(PI*ramp(.575,.855,elapsed)),sin(PI*ramp(timeLeft-.1,timeLeft+.19,t)));
    const pull=ramp(0,.27,age)*(1-ramp(.64,1.28,age));
    const travel=ramp(.012,.19,p), idle=1-travel;
    const pulse=max(snap*.64,pull*.73,sin(PI*ramp(.35,.53,p)));
    const side=abs(orbit)/1.56;
    const lag=max(open,1-ramp(timeLeft-.08,timeLeft+.12,t))*(grip?0:1);
    for(let i=0;i<slices.length;i++) {
      const {begin,end,lo,hi,z}=slices[i];
      const near=heat*exp(-(((lo+hi)/8-mx)**2)*18);
      const lift=idle*((i===selected?.82*pull:0)+.17*near);
      const sliver=i===slices.length-1?.16*lag*idle:0;
      for(let j=begin;j<end;j++) {
        const k=3*j;
        position.setXYZ(j,base[k]+sliver,base[k+1]+lift*.18,base[k+2]+lift);
      }
    }
    position.needsUpdate=true;
    stock.place(0,0,0,0,0,0,0,.095*pulse,.31+.26*side);

    const [x,y,k,pitch,yaw,roll,ax,ay,az]=shots([
      [0,cx,cy,1,0,0,0,0,0,0],
      [.165,w*.61,h*.38,1.75,.47,.92,-.28,.55,.27,.7],
      [.26,w*.49,h*.31,2.1,.69,.58,-.39,1.1,.77,1.14],
      [.43,w*.5,h*.26,1.03,0,0,0,0,0,0],
      [.64,w*.5,h*.19,3.48,0,0,0,0,0,0]
    ],p);
    const coast=idle*(1-side)*(1-snap);
    const scale=min(aw/5,ah/4.82);
    const sweep=t<1.12?mix(-2.6,3.1,ramp(0,1.12,t)):drift;
    const lit=slices[selected];
    return {
      orbit:true,x:x+mx*aw*.04*coast,y:y+my*ah*.04*coast,
      scale:scale*k*(1-.13*side*idle+.048*snap*idle),
      pitch:pitch+side*idle*.34+coast*my*.23,
      yaw:yaw+idle*orbit+coast*mx*.24,
      roll:roll-.15*side*idle+coast*(.032*sin(time*.64)+mx*.06),
      aimX:ax,aimY:ay,aimZ:az,distance:eye,
      sweep:lit?mix(sweep,(lit.lo+lit.hi)/2,pull):sweep,
      floor:cy+scale*1.83,pulse,cue:(1-side*.7)
    };
  }
  const cut='sightline';
  function draw(ctx,index,print=false) {
    profile.setup(ctx,print?44:41,print?39:35,print?-.13:0);
    const satin=profile.satin(ctx,-15,-14,17,13,['#393A41','#A4A5AB','#4B4C52','#26262C','#6A6B70',paper]);
    slices.forEach(({shapes},i)=>{
      ctx.save();
      if(print) ctx.translate(0,i===index?-1.75:1.75);
      for(const loop of shapes) {
        const shape=loop.map(([x,y])=>[x-18,y-17]);
        if(!print) {
          profile.polygon(ctx,shape.map(([x,y])=>[x+.55,y+.62]),'#393A41','#6A6B70',.08);
          profile.polygon(ctx,shape,satin,paper,.115);
        } else profile.polygon(ctx,shape,ink,paper,.17);
      }
      ctx.restore();
    });
    ctx.restore();
  }
  return {records:members,sweepFrom:-1.88,prepare,build,frame,attend,select,press,drag,tap,release,cancel,cut,
    label:i=>[members[i].name,[members[i].role,members[i].codename&&'for '+members[i].codename].filter(Boolean).join(' ')].filter(Boolean).join(', '),
    still:draw,print:(ctx,i)=>draw(ctx,i,true)};
};
