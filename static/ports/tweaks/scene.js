// The cam is a circular disc on an eccentric spindle. Its centre describes
// a circle about the pin. Its upper tangent sets the strip's contact height.
BrizZ.scene = data => {
  'use strict';
  const {tweaks}=data;
  const {clamp,mix,ramp,shots,now,profile}=BrizZ;
  const {sin,cos,exp,abs,min,max,PI}=Math;
  const count=min(5,tweaks.length), pitch=1.18, radius=.47, offset=.247;
  const axis=-.09, level=axis+radius-offset, half=(count-1)*pitch/2+.86;
  const slots=Array.from({length:count},(_,j)=>(j-(count-1)/2)*pitch);
  const first=i=>clamp(i-Math.floor(count/2),0,tweaks.length-count);
  const icons=new Map(), positions=new Map();
  let strip, wheels, pins, atlas, atlasStart=-1;
  let start=-10, releaseAt=-10, holding=false, from=new Map(), goal=1;

  function connect(api) {
    tweaks.forEach((t,i)=>{
      const row=api.rows[i];
      if(!row) return;
      if(t.download_link && !['#','—'].includes(t.download_link)) {
        const action=row.querySelector('.solid'), link=document.createElement('a');
        link.className='solid';
        link.href=t.download_link;
        link.setAttribute('aria-label','Download '+t.name);
        link.append(...action.childNodes);
        action.replaceWith(link);
      }
      if(!t.icon) return;
      const icon=new Image();
      icon.alt='';
      icon.crossOrigin='anonymous';
      icon.onload=()=>{
        icons.set(i,icon);
        row.querySelector('.tweak-copy').prepend(icon);
        atlasStart=-1;
        api.redraw();
      };
      icon.src=t.icon;
    });
  }

  // Eight hard edges run the entire length. Neighbouring stations share
  // normals along each face, so the studio strip light follows the bend.
  function ribbon(T,n) {
    const g=new T.BufferGeometry(), indices=[],uv=[],finish=[],vertices=[];
    const section=[[0,.49],[.023,.513],[.106,.513],[.129,.49],
      [.129,-.49],[.106,-.513],[.023,-.513],[0,-.49]];
    const stride=section.length*2;
    for(let j=0;j<=n;j++){
      const u=j/n;
      for(let side=0;side<8;side++){
        const at=vertices.length/3;
        for(let k=0;k<2;k++) {
          const [y,z]=section[(side+k)%8];
          vertices.push((2*u-1)*half,y,z);
          uv.push(u,side===3||side===7?z:y);
          finish.push(side%2===0 || side===7 ? 2:side===3?0:1);
        }
        if(j) indices.push(at-stride,at,at+1,at-stride,at+1,at-stride+1);
      }
    }
    for(const end of [0,n]){
      const at=vertices.length/3;
      section.forEach(([y,z])=>{
        vertices.push(end?half:-half,y,z);
        uv.push(z,y);
        finish.push(1);
      });
      for(let k=1;k<7;k++) indices.push(at,at+k,at+k+1);
    }
    const pos=new T.Float32BufferAttribute(vertices,3).setUsage(T.DynamicDrawUsage);
    g.setAttribute('position',pos);
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setAttribute('finish',new T.Float32BufferAttribute(finish,1));
    g.setIndex(indices);
    function bend(height) {
      for(let j=0;j<=n+2;j++) {
        const base=j<=n?j*stride:(n+1)*stride+(j-n-1)*8;
        const h=height(pos.getX(base));
        for(let k=base;k<base+(j<=n?stride:8);k++) pos.setY(k,vertices[k*3+1]+h);
      }
      pos.needsUpdate=true;
      g.computeVertexNormals();
    }
    return {g,bend};
  }

  function build(gl) {
    const {T,mobile}=gl;
    const leaf=ribbon(T,mobile?78:152);
    strip={...gl.batch(leaf.g,1),bend:leaf.bend};
    const disc=profile.mill(T), pin=profile.mill(T);
    disc.add(profile.circle(radius-.034,mobile?42:88),-.345,.69,.034);
    pin.add(profile.circle(.119,mobile?16:30),-.48,.89,.014);
    const stock=disc.result();
    atlas=null;
    if(tweaks.some(t=>t.icon)) {
      atlas=document.createElement('canvas');
      atlas.width=atlas.height=512;
      const cells=new T.InstancedBufferAttribute(new Float32Array(4*count),4);
      slots.forEach((_,j)=>cells.setXYZW(j,(j%3)*.332,Math.floor(j/3)*.332,.332,.332));
      stock.setAttribute('stampRect',cells);
    }
    atlasStart=-1;
    wheels=gl.batch(stock,count,atlas);
    pins=gl.batch(pin.result(),count);
  }

  function engrave(begin) {
    if(!atlas || atlasStart===begin) return;
    const ctx=atlas.getContext('2d');
    ctx.clearRect(0,0,512,512);
    slots.forEach((_,j)=>{
      const icon=icons.get(j+begin);
      if(!icon) return;
      const k=65/max(icon.width,icon.height);
      const x=(j%3+.5)*.332*512, y=512-(Math.floor(j/3)+.62)*.332*512;
      ctx.drawImage(icon,x-icon.width*k/2,y-icon.height*k/2,icon.width*k,icon.height*k);
    });
    wheels.map.needsUpdate=true;
    atlasStart=begin;
  }

  function wind(i,t,held) {
    holding=held;
    start=t;
    from=new Map(positions);
    // When already at the crest, take another revolution on the next press.
    goal=(from.get(i)||0)>.74?3:1;
    releaseAt=held?Infinity:t+.31;
  }
  function select(i,prior,t,dir,source) {
    wind(i,source==='history'?t-2:t,holding && source==='art');
  }
  function press(g,api) {
    holding=true;
    const j=clamp(Math.round((g.u-.5)*(2*half+.38)/pitch+(count-1)/2),0,count-1);
    g.slot=first(api.active)+j;
    api.select(g.slot,'art');
    wind(api.active,now(),true);
  }
  function drag(g,api) {
    const dx=Math.round(g.dx*(2*half+.38)/(g.width*pitch));
    api.select(clamp(g.slot+dx,0,tweaks.length-1),'art');
  }
  function release() {
    holding=false;
    releaseAt=max(now(),start+.255);
  }
  function lobe(x,turn) {
    const angle=PI*(1-turn);
    return {x:x-offset*sin(angle),y:axis+offset*cos(angle),angle};
  }
  function crest(x,cam) {
    const d=(x-cam.x)/.81;
    return (cam.y+radius-level)*exp(-d*d);
  }

  function frame({time,elapsed,p,view,mx,my,heat,index}) {
    const {cx,cy,w,h,aw,ah,mobile}=view;
    const begin=first(index), age=time-start, opening=start===-10;
    const intro=BrizZ.opening(elapsed), travel=ramp(.045,.43,p);
    const auto=ramp(.012,.185,p);
    const wave=opening?p<.15?-1:(p-.15)*3.2:time-releaseAt;
    const pulse=wave<0?0:sin(PI*ramp(0,.52,wave));
    const load=ramp(0,.34,age), lock=ramp(0,.19,wave);
    const cams=[];
    positions.clear();
    engrave(begin);
    for(let j=0;j<count;j++){
      const i=begin+j, chosen=i===index, x=slots[j];
      const near=heat*exp(-(((x-mx*half*2.17)/.79)**2))*(1-travel);
      const before=from.get(i)||0;
      let turn=chosen?mix(before,goal-.21,load):mix(before,0,ramp(0,.36,age));
      if(chosen) {
        turn=mix(turn,goal,lock);
        if(opening) turn=mix(.43*ramp(.39,.7,elapsed),1,auto);
        if(turn>=2) turn-=2;
      }
      positions.set(i,turn);
      const cam=lobe(x,turn);
      cams.push(cam);
      const hot=near*.31+(chosen ? .11+.33*pulse:0);
      const drop=intro*(2.45+j*.09)+ramp(.215,.41,p)*.82;
      wheels.place(j,cam.x,cam.y-drop,near*.05,0,0,cam.angle,hot,.09+.052*cos(j*2),+icons.has(i));
      pins.place(j,x,axis-drop,near*.05,0,0,cam.angle,hot*.48,.52);
    }
    const picked=cams[index-begin];
    strip.bend(x=>{
      let lift=0;
      for(const cam of cams) lift=max(lift,crest(x,cam));
      const distance=abs(x-picked.x);
      const front=distance-wave*6.7;
      const ripple=wave<0?0:.225*ramp(0,.43,distance)*exp(-front*front*2.7)*cos(front*4);
      const hover=.055*heat*exp(-((x-mx*2*half)**2)*3)*(1-travel);
      // The pulse can lift away from a bearing, never pass through it.
      let y=level+lift+ripple+hover;
      for(const cam of cams){
        const gap=radius*radius-(x-cam.x)**2;
        if(gap>0) y=max(y,cam.y+Math.sqrt(gap));
      }
      return y;
    });
    strip.place(0,0,0,0,0,0,0,.17*intro+pulse*.22+travel*.32,.52+.35*travel);
    const base=min(aw/(half*2+.46),ah/(mobile?3.3:3.17));
    const [x,y,k,pitchAngle,yaw,roll,d,ax,ay,az]=shots([
      [0,cx,cy,1,.36,-.39,.18,9,0,.04,0],
      [.18,w*.6,h*.4,1.28,-.05,-.67,.27,7,picked.x*.48,.23,0],
      [.32,w*.51,h*.33,2.12,-.44,-1.13,.33,5,picked.x,.37,.23],
      [.49,w*.5,h*.24,3.45,-.61,-.35,.04,4,picked.x,.59,.16],
      [.7,w*.5,h*.21,6.8,-1.43,0,0,3.8,picked.x,.62,0]
    ],p);
    const rest=(1-travel)*(1-intro);
    const sweep=age<1.35?mix(-3.2,3.4,ramp(0,.94,age)):null;
    return {
      x:x+rest*mx*aw*.044,y:y+rest*my*ah*.048,
      scale:base*mix(k,3.12,intro)*(1+.04*pulse),
      pitch:mix(pitchAngle,.022,intro)-.39*sin(PI*intro)+rest*(my*.39+.04*sin(time*.84)),
      yaw:mix(yaw,-.16,intro)+rest*(mx*.46+.073*cos(time*.51)),
      roll:mix(roll,.038,intro)+rest*(mx*.084+.029*sin(time*.64)),
      distance:d,aimX:mix(ax,0,intro),aimY:mix(ay,level+.063,intro),aimZ:az,
      floor:cy+base*1.19,sweep,pulse,
      bend(line,k,n) {
        if(line===1 || wave<0) return 0;
        const delay=(line===0?1-k/(n-1):k/(n-1))*.21+(line===0?0:.19);
        const t=(wave-delay)/.105;
        return (line===0?-1:1)*12*exp(-t*t);
      }
    };
  }
  const cut='spring';

  function draw(ctx,i,print=false) {
    const {setup,satin,polygon}=profile;
    const ink='#131316', paper='#E7E7EA', silver='#A4A5AB';
    const selected=i-first(i), cams=slots.map((x,j)=>lobe(x,+(j===selected)));
    const wall=[silver,'#393A41',paper,'#6A6B70','#26262C'];
    setup(ctx,2*half+.54,print?4.1:3.02,print?-.34:-.17);
    ctx.translate(-.15,.1);
    function disc(x,y,r,dx,dy,face) {
      const ring=(cx,cy,fill,stroke)=>{
        ctx.beginPath();
        ctx.arc(cx,cy,r,0,PI*2);
        ctx.fillStyle=fill;
        ctx.fill();
        ctx.strokeStyle=stroke;
        ctx.lineWidth=.019;
        ctx.stroke();
      };
      ring(x+dx,y+dy,ink,print?paper:silver);
      const side=print?ink:satin(ctx,x,y-r,x+.29,y+r,wall);
      const a=Math.atan2(dy,dx);
      ctx.beginPath();
      ctx.arc(x+dx,y+dy,r,a-PI/2,a+PI/2);
      ctx.arc(x,y,r,a+PI/2,a+PI*1.5);
      ctx.closePath();
      ctx.fillStyle=side;
      ctx.fill();
      ring(x,y,r,print?ink:face,paper);
    }
    for(let j=count-1;j>=0;j--){
      const {x,y}=cams[j];
      const face=satin(ctx,x-radius,-y-radius,x+radius,-y+.29,
        ['#6A6B70','#2F3037','#393A41','#1C1C21','#4B4C52']);
      disc(x,-y,radius,.27,-.18,face);
      disc(slots[j],-axis,.123,.03,-.02,satin(ctx,x-.11,0,x+.1,.11,wall));
      const icon=icons.get(first(i)+j);
      if(icon) {
        ctx.save();
        ctx.translate(x,-y);
        ctx.rotate(cams[j].angle);
        ctx.filter='grayscale(1)';
        ctx.drawImage(icon,-.18,-.3,.36,.36);
        ctx.restore();
      }
    }
    const edge=Array.from({length:121},(_,k)=>{
      const x=(k/60-1)*half;
      return [x-.05,-level-crest(x,cams[selected])];
    });
    const front=edge.map(([x,y])=>[x,y-.14]);
    const back=front.map(([x,y])=>[x+.37,y-.25]);
    polygon(ctx,[...front,...back.reverse()],print?ink:satin(ctx,-half,.3,half,-.14,wall),paper,.016);
    polygon(ctx,[...edge,...front.reverse()],print?ink:satin(ctx,-half,0,half,0,
      [paper,'#6A6B70','#26262C',silver,paper,'#4B4C52',silver]),paper,.018);
    ctx.restore();
  }
  return {
    records:tweaks,sweepFrom:-1.12,connect,build,select,press,drag,release,frame,cut,
    tap:api=>wind(api.active,now(),false),
    cancel(){ holding=false; releaseAt=-10; },
    label:i=>tweaks[i].name,still:draw,print:(ctx,i)=>draw(ctx,i,true)
  };
};
