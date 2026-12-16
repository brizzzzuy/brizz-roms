// A type basket. Each arm carries actual relief type cut from the headline
// font. Its mirror image on paper is keyed by post, never by character.
BrizZ.scene = data => {
  'use strict';
  const {posts}=data;
  const {clamp,mix,now,shots,ramp,profile}=BrizZ;
  const {cos,sin,exp,min,max,abs,PI}=Math;
  const paper='#E7E7EA', ink='#131316';
  const proof=document.querySelector('.proof');
  const previews=new Map(), headlines=new Map();
  let controls, studio, arms, rail, letters, count, spacing, radius, length, origin;
  let held=false, cocked=-10, fired=-10, printed='', squeezed=null;
  const first=i=>clamp(i-Math.floor(count/2),0,posts.length-count);
  const angle=j=>((count-1)/2-j)*spacing;

  function connect(api) {
    controls=api;
    for(const row of api.rows) headlines.set(row.id,row.querySelector('h2 span'));
    for(const post of posts) {
      const row=headlines.get(post.slug)?.closest('.record');
      if(!row) continue;
      if(post.date) row.querySelector('.notes').append(' on '+post.date);
      if(!post.featured_image) continue;
      const thumb=new Image();
      thumb.alt='';
      thumb.loading='lazy';
      thumb.onerror=()=>thumb.remove();
      thumb.src=post.featured_image;
      row.prepend(thumb);
    }
  }

  // Keep two square crops at most, even if a sweep passes many slugs before
  // the photos arrive. A failed or missing photograph leaves solid type.
  function previewsFor(i) {
    const pair=posts.slice(i,i+2);
    for(const [slug,item] of previews){
      if(pair.some(post=>post.slug===slug)) continue;
      if(item.loading) {
        item.loading.onload=item.loading.onerror=null;
        item.loading.removeAttribute('src');
      }
      previews.delete(slug);
    }
    for(const {slug,featured_image} of pair) {
      if(!featured_image || previews.has(slug)) continue;
      const image=new Image(), item={loading:image};
      previews.set(slug,item);
      image.onload=()=>{
        if(previews.get(slug)!==item) return;
        const crop=document.createElement('canvas');
        crop.width=crop.height=768;
        const ctx=crop.getContext('2d'), side=min(image.width,image.height);
        ctx.filter='grayscale(1)';
        ctx.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,768,768);
        item.loading=null;
        item.crop=crop;
        if(posts[controls.active]?.slug===slug) {
          printed='';
          controls.redraw();
        }
      };
      image.onerror=()=>{item.loading=null;};
      image.src=featured_image;
    }
  }
  function impression(ctx,i,sheet=false) {
    previewsFor(i);
    const {width:w,height:h}=ctx.canvas;
    const size=sheet?min(w,h)*.88:min(w,h);
    ctx.clearRect(0,0,w,h);
    ctx.save();
    ctx.translate(w/2,h/2);
    if(sheet) ctx.rotate(-.092);
    ctx.translate(-size/2,-size/2);
    const post=posts[i], crop=previews.get(post.slug)?.crop;
    if(!sheet && ctx.canvas!==proof) ctx.canvas.dataset.slug=post.slug;
    profile.glyph(ctx,post,size);
    if(crop) {
      ctx.globalCompositeOperation='source-atop';
      ctx.drawImage(crop,0,0,size,size);
    }
    if(sheet || ctx.canvas===proof) {
      ctx.globalCompositeOperation='destination-over';
      ctx.fillStyle=paper;
      ctx.fillRect(0,0,size,size);
    }
    ctx.restore();
  }

  function prepare(mobile) {
    count=min(posts.length,mobile?3:7);
    spacing=min(.685,2.17/max(1,count-1));
    radius=.96;
    length=1.76+max(0,count-4)*.29;
    origin=-(length+.25)*.5-radius;
    printed='';
  }
  function cutType(begin) {
    letters?.batch.dispose();
    const {T}=studio, stock=profile.mill(T), parts=[];
    for(let j=0;j<count;j++){
      const at=stock.count;
      let focus=[0,0], long=0;
      for(const {path,holes} of profile.contours(posts[begin+j])) {
        stock.add(path.map(([x,y])=>[x,y+length]),.171,.103,.012,
          holes.map(loop=>loop.map(([x,y])=>[x,y+length])));
        path.forEach(([x,y],k)=>{
          const [a,b]=path[(k+1)%path.length], d=(x-a)**2+(y-b)**2;
          if(d>long) {long=d;focus=[(x+a)/2,(y+b)/2];}
        });
      }
      parts.push({at,end:stock.count,focus});
    }
    const g=stock.result(), {position,normal}=g.attributes;
    position.setUsage(T.DynamicDrawUsage);
    normal.setUsage(T.DynamicDrawUsage);
    letters={begin,parts,batch:studio.batch(g,1),position,normal,
      xyz:position.array.slice(),directions:normal.array.slice()};
  }

  function build(gl,i) {
    const {T,mobile}=gl;
    studio=gl;
    const bar=profile.mill(T), cradle=profile.mill(T);
    const h=length;
    bar.add([[-.124,0],[-.085,h-.62],[-.19,h-.46],[.19,h-.46],[.085,h-.62],[.124,0]],
      -.08,.16,.023);
    bar.add([[-.45,h-.48],[-.485,h-.445],[-.485,h+.445],[-.45,h+.48],
      [.45,h+.48],[.485,h+.445],[.485,h-.445],[.45,h-.48]],-.155,.31,.028);
    bar.add(profile.circle(.147,mobile?14:22),-.15,.28,.022);
    bar.add(profile.circle(.074,mobile?10:16),.136,.044,.012);
    const limit=abs(angle(0))+.32;
    function arc(r) {
      const steps=mobile?20:36;
      return Array.from({length:steps+1},(_,k)=>{
        const a=limit*(k/steps*2-1);
        return [sin(a)*r,origin+cos(a)*r];
      });
    }
    cradle.add([...arc(radius+.21),...arc(radius-.21).reverse()],-.51,.31,.035);
    cradle.add([...arc(radius+.132),...arc(radius+.181).reverse()],-.209,.043,.009);
    arms=gl.batch(bar.result(),count);
    rail=gl.batch(cradle.result(),1);
    letters=null;
    cutType(first(i));
    previewsFor(i);
  }

  // Transform all reliefs into one buffer. Use the same hinge rotation as
  // the instanced bars so the type and its shadow stay attached at impact.
  function poseType(j,x,y,z,turn,fan) {
    const {at,end}=letters.parts[j];
    const s=sin(turn),c=cos(turn),u=sin(fan),v=cos(fan);
    function transform(target,src,dx,dy,dz) {
      for(let k=at;k<end;k++){
        const a=src[3*k], b=src[3*k+1], d=src[3*k+2], h=b*c-d*s;
        target.setXYZ(k,dx+a*v-h*u,dy+a*u+h*v,dz+b*s+d*c);
      }
    }
    transform(letters.position,letters.xyz,x,y,z);
    transform(letters.normal,letters.directions,0,0,0);
  }

  function choose(g,api) {
    const u=g.u+g.dx/g.width;
    const arc=sin(angle(0));
    const rad=Math.asin(clamp((.5-u)*(2*arc+.51),-arc,arc));
    const slot=clamp(Math.round((count-1)/2-rad/spacing),0,count-1);
    api.select(g.begin+slot,'art');
  }
  function select(i,prior,t,dir,source) {
    squeezed?.cancel();
    proof.hidden=true;
    fired=-10;
    cocked=source==='history'?-10:t;
    previewsFor(i);
  }
  function press(g,api) {
    g.begin=first(api.active);
    held=true;
    choose(g,api);
    cocked=now();
    fired=-10;
  }
  function release() {
    held=false;
    fired=max(now(),cocked+.12);
  }
  function tap() {
    cocked=now();
    release();
  }
  function cancel() {
    held=false;
    cocked=fired=-10;
    proof.hidden=true;
    squeezed?.cancel();
  }

  function printAt(index,x,y,side,contact) {
    const post=posts[index];
    // Finish the impulse even if a fast scroll takes the stage offscreen.
    // Only the type compresses, never the anchor's hit area.
    if(contact>0 && proof.hidden) {
      squeezed?.cancel();
      squeezed=headlines.get(post.slug)?.animate?.(
        [{scale:'1 1'},{scale:'.948 1',offset:.24},{scale:'1 1'}],
        {duration:365,easing:BrizZ.ease});
    }
    proof.hidden=contact<=0;
    if(contact>0) {
      if(printed!==post.slug) {
        impression(proof.getContext('2d'),index);
        printed=post.slug;
      }
      proof.style.transform='translate('+(x-side/2)+'px,'+(y-side/2)+'px) scale('+side/proof.width+')';
      proof.style.clipPath='inset('+(50-contact*50)+'% 0)';
    }
  }

  function frame({time,elapsed,p,view,mx,my,heat,index}) {
    const {cx,cy,aw,ah,w,h,mobile}=view;
    const begin=first(index), selected=index-begin;
    if(letters.begin!==begin) cutType(begin);
    const intro=BrizZ.opening(elapsed);
    const travel=ramp(.025,.36,p);
    const age=time-fired;
    const cock=held? ramp(0,.12,time-cocked) : fired===-10?
      sin(PI*ramp(0,.49,time-cocked)):ramp(0,.12,time-cocked)*(1-ramp(0,.177,age));
    const strike=max(ramp(0,.177,age)*(1-ramp(.47,.83,age)),ramp(.348,.544,p));
    const contact=max(ramp(.177,.21,age)*(1-ramp(.425,.47,age)),ramp(.544,.57,p));
    const pulse=max(sin(PI*ramp(.115,.34,age)),sin(PI*ramp(.48,.61,p)));
    const recoil=max(sin(PI*ramp(.09,.48,age)),sin(PI*ramp(.405,.645,p)));
    const span=2*sin(angle(0))*(radius+length)+(mobile?1.03:1.62);
    const base=min(aw/span,ah/(length+(mobile?2.13:1.98)));
    let head, macro;
    for(let j=0;j<count;j++){
      const a=angle(j), chosen=j===selected;
      const near=heat*exp(-(((mx*span+sin(a)*(radius+length))/.93)**2))*(1-travel);
      const pop=ramp(.125+.032*j,.5+.024*j,elapsed);
      const pull=chosen?max(cock,travel):0;
      const hanging=chosen?0:1-pop;
      const fan=chosen?a*(1-strike):a*(1+.068*recoil+.06*hanging);
      const tilt=.045*sin(time*.72+j*1.75)+.19*near-.55*hanging;
      const turn=chosen?mix(.135+tilt-.61*pull,1.02,strike):tilt-.43*recoil;
      const x=-sin(a)*radius, y=origin+cos(a)*radius, z=.06;
      const hot=.31*near+(chosen ? .087+.48*pulse:0);
      arms.place(j,x,y,z,turn,0,fan,hot,.065+.045*cos(j*1.77),0,1,'ZXY');
      poseType(j,x,y,z,turn,fan);
      if(chosen) {
        function point(dx,dy) {
          const b=(length+dy)*cos(turn)-.286*sin(turn);
          return [x+dx*cos(fan)-b*sin(fan),y+dx*sin(fan)+b*cos(fan),
            z+(length+dy)*sin(turn)+.286*cos(turn)];
        }
        head=point(0,0);
        macro=point(...letters.parts[j].focus);
      }
    }
    letters.position.needsUpdate=letters.normal.needsUpdate=true;
    letters.batch.place(0,0,0,0,0,0,0,.09+.35*pulse,.69);
    rail.place(0,0,0,0,0,0,0,.065*recoil,.24);
    const [x,y,k,pitch,yaw,roll,d,ax,ay]=shots([
      [0,cx,cy,1,.235,-.32,.095,9,0,0],
      [.17,w*.61,h*.385,1.3,.58,-.79,-.21,7,-.7,-.36],
      [.31,w*.52,h*.34,1.88,.94,.42,.26,6,.35,-.78],
      [.43,w*.5,h*.275,2.48,.34,.62,.095,5.3,head[0]*.66,-.12],
      [.56,w*.5,h*.22,3.2,0,0,0,5,0,.05]
    ],p);
    const idle=(1-intro)*(1-travel)*(1-strike);
    const sx=x+idle*mx*aw*.046, sy=y+idle*my*ah*.047;
    const scale=mix(mix(base*k,min(aw*.56,ah*.67)+travel*h*.32,strike),base*7.35,intro);
    const sweep=age<.96?mix(-2.4,3.2,ramp(-.13,.49,age)):null;
    printAt(index,sx-view.left,sy-view.top,scale*1.02,contact);
    return {
      x:sx,y:sy,scale,distance:mix(d,4.6,intro),
      pitch:mix(mix(pitch,-1.02,strike),.48,intro)+idle*(my*.37+.055*sin(time*.76)),
      yaw:mix(yaw*(1-strike),-.8,intro)+idle*(mx*.56+.074*cos(time*.56)),
      roll:mix(roll*(1-strike),-angle(selected)-.23,intro)+idle*(mx*.086+.034*sin(time*.53)),
      aimX:mix(mix(ax,head[0],strike),macro[0],intro),
      aimY:mix(mix(ay,head[1],strike),macro[1],intro),
      aimZ:mix(head[2]*strike,macro[2],intro),
      floor:cy+base*(length*.5+.54),sweep,pulse,cue:(1-strike)
    };
  }
  const cut='strike';
  return {
    records:posts,sweepFrom:-.49,connect,prepare,build,select,frame,press,drag:choose,release,tap,cancel,cut,
    label:i=>posts[i].title,still:(ctx,i)=>impression(ctx,i,true),print:impression
  };
};
