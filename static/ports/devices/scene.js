// The profile gauge. One batch of teeth, one working die, one outgoing die.
BrizZ.scene = data => {
  'use strict';
  const {devices}=data;
  const {mix,clamp,ramp,now,shots,profile}=BrizZ;
  const {W}=profile;
  const {sin,cos,exp,abs,min,max,PI}=Math;
  let api,studio,blades,current,previous,oldShape;
  let shapes=[], direction=1, exchanged=-10, struck=-10, holding=false;
  function connect(controls) {
    api=controls;
    devices.forEach((d,i)=>{
      const box=api.rows[i]?.querySelector('.thumbnail');
      if(!box || !d.image) return;
      const img=new Image();
      img.alt='';
      img.onload=()=>box.replaceChildren(img);
      img.src=d.image;
    });
  }
  function prepare(mobile) {
    shapes=devices.map((d,i)=>{
      const shape=profile.sample(d.codename,mobile);
      const thumb=api.rows[i]?.querySelector('.thumbnail canvas');
      if(thumb) profile.thumbnail(thumb.getContext('2d'),shape);
      return shape;
    });
  }
  function makeDie(i) {
    const shape=shapes[i];
    return studio.batch(profile.die(studio.T,shape,.68),1,shape.mask);
  }
  function build(gl,i) {
    studio=gl;
    current=makeDie(i);
    previous=null;
    oldShape=null;
    struck=exchanged=-10;
    blades=gl.batch(profile.blade(gl.T,shapes[i].pitch),shapes[i].count);
  }
  function select(index,prior,time,dir) {
    previous?.dispose();
    previous=current;
    oldShape=shapes[prior];
    current=makeDie(index);
    exchanged=time;
    direction=dir||1;
    struck=-10;
    holding=false;
  }
  function press() {
    struck=now();
    holding=true;
  }
  function tap() {
    holding=false;
    if(api.mobile) api.step(1);
    else struck=now();
  }
  function release(g) {
    holding=false;
    if(g.swipe) api.step(g.dx<0?1:-1);
    else if(g.tap && api.mobile) api.step(1);
    else if(now()-struck>.55) struck=now()-.42;
  }

  function frame({time,elapsed,p,view,mx,my,heat,grip,index}) {
    const {cx,cy,aw,ah,w,h,mobile}=view;
    const shape=shapes[index];
    const swap=time-exchanged;
    const exchange=swap<.92;
    const pressing=time-struck<.92 || holding;
    const intro=BrizZ.opening(elapsed);
    const travel=ramp(.04,.4,p);
    const gesture=clamp((grip?.dx||0)/aw,-.5,.5);
    // A press, an exchange and the first scroll all drive the same piston.
    const t=pressing?time-struck:exchange?swap-.24:elapsed-.22;
    const rise=ramp(.055,.41,t);
    const returnTrip=holding?0:ramp(.47,.76,t);
    const full=max(rise*(1-returnTrip),ramp(.015,.12,p)*(1-ramp(.13,.29,p)));
    const pulse=max(sin(PI*ramp(.31,.62,t)),sin(PI*ramp(.04,.25,p)));
    const releaseGap=.46+1.4*ramp(.48,.76,p);
    const swapOut=ramp(0,.33,swap), swapIn=ramp(.15,.48,swap);
    const retract=pressing?ramp(0,.105,t):1;
    const clearing=exchange?1-swapIn:1-ramp(.31,.59,elapsed);
    const dieY=-releaseGap*(1-full)-.5*clearing-.06*abs(gesture)
      -(pressing ? .43*retract*(1-rise):0);
    const move=exchange?direction*(1-swapIn)*5.7:gesture*1.65;
    current.place(0,move,dieY,.025+.04*pulse,0,-.28*gesture,.035*gesture,pulse*.24,.055,1);
    if(previous) {
      previous.place(0,-direction*swapOut*5.55,-.46-.87*swapOut,-swapOut*.81,0,
        direction*swapOut*.45,direction*.1*swapOut,0,.035,1);
      if(swapOut===1){previous.dispose();previous=null;}
    }
    const closeness=heat*(1-ramp(.42,.69,abs(mx)))*(1-travel);
    for(let i=0;i<shape.count;i++) {
      const u=(i+.5)/shape.count, x=(u-.5)*W;
      const q=direction>0?u:1-u;
      const edge=shape.tops[i];
      const reset=ramp(q*.18,q*.18+.21,swap);
      const old=oldShape?.tops[i]??edge;
      const level=-.121;
      const fresh=mix(old,level,reset);
      const pressReset=ramp(.02+u*.14,.15+u*.14,t);
      const start=exchange?fresh:pressing?mix(edge,level,pressReset):level;
      // Lift each tooth only at contact. On the return stroke its ratchet
      // keeps the deepest impression, even after the die clears the comb.
      const impressed=max(start,edge+min(0,(rise-1)*.92));
      const near=closeness*exp(-(((u-.5)-mx*1.16)**2)*105);
      const ripple=sin(PI*reset)*.115+sin(PI*pressReset)*.055;
      const tip=mix(impressed,edge,travel)+ripple+near*.078*(1-full)
        +1.92*(1-ramp(.18,.55,elapsed))+.91*ramp(.54,.77,p);
      const length=1.32-.77*impressed+.024*cos(i*.31+time*.68);
      const silver=.58+.26*(.5+.5*cos(10*u+time*.48))+.08*sin(i*5.2);
      blades.place(i,x,tip,.018*near,.065*near,.062*sin(u*5+time*.6)+near*.16,0,
        .38*near+pulse*.25,silver,0,length);
    }
    const base=min(aw/4.82,ah/(mobile?4.25:4.02));
    // Follow the tips, turn normal to the die, then fly into its negative.
    const [x,y,k,pitch,yaw,roll,d,ax,ay]=shots([
      [0,cx,cy,1,.24,-.48,.145,9,0,.08],
      [.18,w*.58,h*.4,1.36,.38,-.73,.26,7,.35,.26],
      [.36,w*.51,h*.34,2.24,.075,-1.22,-.09,5,-.55,.14],
      [.54,w*.5,h*.255,2.05,.02,-.045,0,6,0,.03],
      [.77,w*.5,h*.205,3.8,0,0,0,4,0,-.05]
    ],p);
    const idle=1-travel;
    const sweep=pressing||exchange?mix(-3.75,3.75,ramp(-.05,.68,t)):null;
    return {
      x:x+idle*mx*aw*.038,y:y+idle*my*ah*.052,
      scale:base*mix(k,mobile?1.58:2.37,intro)*(1+.065*pulse),
      pitch:mix(pitch,.09,intro)+idle*(my*.27+.04*sin(time*.73)),
      yaw:mix(yaw,-.17,intro)+idle*(mx*.32+.06*cos(time*.5)+gesture*.52),
      roll:mix(roll,-.038,intro)+idle*(mx*.046+.024*sin(time*.46)-gesture*.12),
      distance:mix(d,6.95,intro),aimX:mix(ax,.51,intro),aimY:mix(ay,-.27,intro),
      floor:cy+base*1.52,pulse,sweep
    };
  }
  const cut='gauge';
  return {
    records:devices,sweepFrom:-1.36,connect,prepare,build,frame,select,tap,press,release,cut,
    cancel(){holding=false;},
    matches:(i,brand)=>!brand||devices[i].brand===brand,
    label:i=>devices[i].name+', '+devices[i].codename,
    still:(ctx,i)=>profile.gauge(ctx,shapes[i]),
    print:(ctx,i)=>profile.gauge(ctx,shapes[i],true)
  };
};
