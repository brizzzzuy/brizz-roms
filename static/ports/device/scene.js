// A build in section. Keep the server's release order, including across
// Android generations. There is no sorting by missing dates or guessed sizes.
BrizZ.scene = data => {
  'use strict';
  const {device,builds}=data;
  const {profile,clamp,mix,ramp,shots,now}=BrizZ;
  const {min,max,abs,sin,cos,PI,exp}=Math;
  const count=builds.length, single=count===1;
  const windowSize=min(9,count);
  let shape,plates,separated=-10,held=false,focusTime=-10,center=0;
  const offsets=[];
  builds.forEach((build,i)=>{
    const before=builds[i-1]?.android_version;
    const changed=before!=null && build.android_version!=null && before!==build.android_version;
    offsets.push(i===0?0:offsets[i-1]+(changed ? .335:.187));
  });
  function section(index) {
    const first=clamp(index-Math.floor(windowSize/2),0,count-windowSize);
    const start=offsets[first];
    return {first,spacing:offsets.slice(first,first+windowSize).map(d=>d-start)};
  }
  function connect({rows}) {
    // The prototype has no supplied URLs. The title permalink remains a
    // focusable target in that case. Only a real file link can be a download.
    const actions=[['download_link','Download'],['changelog_link','Changelog'],['install_guide_link','Install guide']];
    builds.forEach((build,i)=>{
      const group=rows[i]?.querySelector('.actions');
      if(!group || group.children.length) return; // server already rendered the links
      for(const [field,label] of actions) {
        const href=build[field];
        if(!href || href==='—' || href==='#') continue;
        const link=document.createElement('a'), text=document.createElement('span');
        link.href=href;
        link.className=field==='download_link'?'solid':'link';
        link.setAttribute('aria-label',label+' for '+(build.build_version||device.name));
        text.textContent=label;
        link.append(text);
        group.append(link);
      }
    });
  }
  function prepare(mobile) {
    if(count) shape=profile.sample(device.codename,mobile);
  }
  function build(gl,i) {
    plates=gl.batch(profile.die(gl.T,shape,single ? .34:.154),windowSize,shape.mask);
    center=i;
    separated=focusTime=-10;
    held=false;
  }
  function select(index,prior,time,dir,source) {
    focusTime=time;
    if(!held && source!=='history') separated=time;
    if(source==='history') center=index;
  }
  function press() { separated=now(); held=true; }
  function tap() { held=false; separated=now(); }
  function drag(g,api) {
    if(single || abs(g.dx)<4) return;
    const stride=clamp(g.width/(windowSize+1),32,88);
    const next=clamp(g.initial+Math.round(g.dx/stride),0,count-1);
    api.select(next,'art');
  }
  function release(g,api) {
    held=false;
    if(g.swipe && api.active===g.initial && !single) api.step(g.dx>0?1:-1);
    if(!g.tap || now()-separated>.46) separated=now()-.5;
  }
  function frame({time,elapsed,dt,p,view,mx,my,heat,grip,index}) {
    const {cx,cy,aw,ah,w,h,mobile}=view;
    const {first,spacing}=section(index);
    const timeSince=time-separated;
    const t=timeSince<1.25||held?timeSince:elapsed;
    const intro=BrizZ.opening(elapsed);
    const fly=ramp(.075,.48,p);
    const split=single?0:max(ramp(.235,.58,t)*(held?1:1-ramp(.67,1.04,t)),ramp(.015,.21,p));
    const pull=single?0:ramp(.25,.67,elapsed);
    const pulse=max(sin(PI*ramp(.18,.55,t)),sin(PI*ramp(.015,.28,p)),sin(PI*ramp(0,.42,time-focusTime)));
    const stroke=clamp((grip?.dx||0)/aw,-.5,.5);
    const turn=single?sin(PI*ramp(.03,.99,t)):0;
    const bank=abs(center-index)>1.25?index:mix(center,index,1-exp(-dt*15));
    center=bank;
    const edgeLight=heat*(1-ramp(.4,.62,abs(mx)))*(1-fly);
    const mid=spacing.at(-1)*.5;
    const pushed=ramp(.54,.76,p);
    for(let j=0;j<windowSize;j++) {
      const k=j+first;
      const near=exp(-(((j+.5)/windowSize-.5-mx*1.2)**2)*24)*edgeLight;
      const selected=single?1:exp(-((k-center)**2)*4);
      const pick=pull*selected;
      const rest=pull*(1-selected);
      const side=clamp((k-center)*2,-1,1);
      const gap=side*split*(.87+.76*fly);
      // Between the packs the chosen release stands clear. As they rejoin
      // behind it, their original narrow and wide seams become visible again.
      const z=(mid-spacing[j])*(1+.22*pull)-gap+.93*pick*(1-split)-.6*rest*(1-split)+near*.09;
      const y=pick*(.62+.38*split)-rest*(.37+.19*split)+near*.11+.16*turn;
      const dx=.4*gap+pick*(1-split)*.27;
      const rake=ramp(.12,.27,t)*(1-ramp(.32,.52,t))*(k===index?1:0);
      const hot=near*.32+1.14*rake+.27*pulse*selected+selected*pushed;
      const metal=mix(.12,.42,selected)+.13*sin(j*1.29+time*.42);
      plates.place(j,dx,y,z,-.13*pick+.09*turn,
        pick*(.4+.24*split)*(1-fly)+turn*.43+near*.055,
        -.044*pick+.062*turn,hot,metal,.91-.72*rest);
    }
    const base=min(aw/(single?4.94:mobile?5.94:5.6),ah/(single?3.15:4.12));
    const [x,y,scale,pitch,yaw,roll,d,aimY,aimZ]=shots([
      [0,cx,cy,1,.31,single?-.45:-.87,.18,9,.02,0],
      [.18,w*.6,h*.39,1.08,.4,-1.09,.33,7,.11,0],
      [.36,w*.5,h*.33,1.64,.055,-1.46,.09,6,.52,.02],
      [.52,w*.5,h*.26,2.24,.07,-.88,-.35,5,.8,mid-spacing[index-first]],
      [.76,w*.5,h*.16,5.55,.018,-.08,-.39,3.9,single?0:.76,mid-spacing[index-first]]
    ],p);
    const coast=1-fly;
    return {
      x:x+mx*aw*.045*coast,y:y+(my*.046-.037*split)*ah*coast,
      scale:base*mix(scale,1.09,intro)*(1-.17*split+.06*pulse),
      pitch:mix(pitch,.16,intro)+coast*(my*.31+.047*sin(time*.67)+turn*.29),
      yaw:mix(yaw,-.27,intro)+coast*(mx*.35+.064*cos(time*.51)+stroke*.91-.19*split-.94*turn),
      roll:mix(roll,.105,intro)+coast*(mx*.07+.028*sin(time*.73)-turn*.17),
      distance:d,aimY,aimZ,floor:cy+base*(single?1.35:1.53),pulse,
      cue:1-.94*split-.76*turn,
      sweep:timeSince<1.03?mix(-2.36,3.55,ramp(0,1.03,timeSince)):null
    };
  }
  const cut='seam';
  function draw(ctx,i,print=false) {
    const {first,spacing}=section(i);
    profile.stack(ctx,shape,spacing,i-first,print);
  }
  return {
    records:builds,sweepFrom:-2.36,initial:count>2?1:0,connect,prepare,build,frame,press,drag,release,tap,select,cut,
    label:i=>builds[i].build_version||device.name,
    cancel(){held=false;},
    still:draw,print:(ctx,i)=>draw(ctx,i,true)
  };
};
