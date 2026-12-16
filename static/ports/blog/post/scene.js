// Pulling a proof. The printed face and the reverse travel on the same sheet.
BrizZ.scene = data => {
  'use strict';
  const {post}=data;
  const {profile,clamp,mix,ramp,now}=BrizZ;
  const {min,max,abs,cos,sin,PI}=Math;
  const width=3.2, radius=.29, paper='#E7E7EA';
  const cover=document.querySelector('.prose p');
  const surface=document.querySelector('.surface'), button=document.querySelector('.gesture');
  const atlas=document.createElement('canvas'), back=document.createElement('canvas');
  let photo, plate, sheet, start=-10, origin=0, target=0, turn=0, dragging=false;
  const side=(w,h)=>min(w*.71,h*.61);

  function connect(api) {
    button.setAttribute('aria-pressed','false');
    if(!post.featured_image) return;
    photo=surface.querySelector('img') || new Image();
    photo.alt='';
    photo.hidden=true;
    photo.crossOrigin='anonymous';
    photo.onload=()=>{
      photo.hidden=false;
      paint();
      if(sheet) sheet.map.needsUpdate=true;
      api.redraw();
    };
    photo.onerror=()=>{photo.hidden=true;};
    if(!photo.parentNode) surface.append(photo);
    photo.src=post.featured_image;
  }

  function prepare(mobile) {
    atlas.width=atlas.height=back.width=back.height=mobile?768:1024;
    paint();
  }
  function paint() {
    const n=atlas.width, face=atlas.getContext('2d',{willReadFrequently:true}), reverse=back.getContext('2d',{willReadFrequently:true});
    const image=photo && !photo.hidden && photo.naturalWidth;
    face.clearRect(0,0,n,n);
    profile.glyph(face,post,n);
    reverse.fillStyle=paper;
    reverse.fillRect(0,0,n,n);
    if(image) {
      const w=photo.naturalWidth,h=photo.naturalHeight,k=n/max(w,h),crop=min(w,h);
      face.save();
      face.globalCompositeOperation='source-atop';
      face.filter='grayscale(1)';
      face.drawImage(photo,(w-crop)/2,(h-crop)/2,crop,crop,0,0,n,n);
      face.restore();
      reverse.save();
      reverse.filter='grayscale(1)';
      reverse.drawImage(photo,(n-w*k)/2,(n-h*k)/2,w*k,h*k);
      reverse.restore();
    } else {
      // A high left shoulder, a soft contact shadow and uninked paper on top.
      reverse.save();
      reverse.shadowColor='#6A6B70';
      reverse.shadowBlur=n*.021;
      reverse.shadowOffsetX=n*.009;
      reverse.shadowOffsetY=n*.013;
      profile.glyph(reverse,post,n,paper);
      reverse.shadowColor='transparent';
      reverse.translate(n*.005,n*.007);
      profile.glyph(reverse,post,n,'#A4A5AB');
      reverse.translate(-n*.005,-n*.007);
      profile.glyph(reverse,post,n,profile.satin(reverse,0,0,n,n,[paper,paper,'#A4A5AB']));
      reverse.restore();
    }
    // Store the monochrome faces in two channels of one texture.
    face.save();
    face.globalCompositeOperation='destination-over';
    face.fillStyle=paper;
    face.fillRect(0,0,n,n);
    face.restore();
    const pixels=face.getImageData(0,0,n,n), other=reverse.getImageData(0,0,n,n).data;
    for(let j=0;j<other.length;j+=4) pixels.data[j+1]=other[j];
    face.putImageData(pixels,0,0);
  }
  function still(ctx) {
    const {width:w,height:h}=ctx.canvas, size=side(w,h);
    ctx.drawImage(back,(w-size)/2,h*.43-size/2,size,size);
    if(photo) {
      photo.style.width=100*size/w+'%';
      photo.style.height=100*size/h+'%';
      photo.style.left=50-50*size/w+'%';
      photo.style.top=43-50*size/h+'%';
    }
  }

  const fibre=`
    void main() {
      vec3 n=normalize(norm)*(gl_FrontFacing?1.:-1.);
      float light=dot(n,key);
      float tone=gl_FrontFacing?texture2D(engraving,faceUV).r:
        texture2D(engraving,vec2(1.-faceUV.x,faceUV.y)).g;
      float crease=band(stock-.73,.2)*smoothstep(.0,.27,stock);
      float shade=(.74+.32*light)*(.9+.1*visibility(light));
      float gloss=band(dot(n,normalize(cameraPosition-world))-.46,.12);
      float y=tone*mix(shade,1.,treatment.x)+.16*crease+.08*gloss;
      gl_FragColor=vec4(vec3(clamp(y,19./255.,231./255.))+vec3(0.,0.,3./255.),1.);
    }
  `;
  function build(gl) {
    const {T,mobile}=gl, stock=profile.mill(T);
    const corners=[[-1.55,-1.58],[1.55,-1.58],[1.58,-1.55],[1.58,1.55],
      [1.55,1.58],[-1.55,1.58],[-1.58,1.55],[-1.58,-1.55]];
    stock.add(corners,-.54,.34,.032);
    const enlarge=loop=>loop.map(([x,y])=>[x*width,y*width]);
    for(const {path,holes} of profile.contours(post,mobile?54:100))
      stock.add(enlarge(path),-.18,.145,.024,holes.map(enlarge));
    plate=gl.batch(stock.result(),1);
    const grid=new T.PlaneGeometry(width,width,mobile?32:56,mobile?13:24);
    grid.setAttribute('finish',new T.Float32BufferAttribute(new Float32Array(grid.attributes.position.count),1));
    for(const attr of ['position','normal','finish']) grid.attributes[attr].setUsage(T.DynamicDrawUsage);
    sheet=gl.batch(grid,1,atlas,fibre);
  }

  // Resolve a point along and across an oblique cylinder. Past the half
  // circumference the free end is straight, travelling in reverse.
  function curl(q,angle) {
    const {position,normal,finish,uv}=sheet.mesh.geometry.attributes;
    const c=cos(angle),s=sin(angle),end=(c+s)*width/2;
    const fold=mix(end,-end-PI*radius,q);
    for(let j=0;j<position.count;j++) {
      const x=(uv.getX(j)-.5)*width,y=(uv.getY(j)-.5)*width;
      const length=max(0,x*c+y*s-fold), a=min(PI,length/radius);
      const u=sin(a),v=cos(a);
      const offset=radius*u-length-max(0,length-PI*radius);
      position.setXYZ(j,x+offset*c,y+offset*s,radius*(1-v));
      normal.setXYZ(j,u*c,u*s,v);
      finish.setX(j,u);
    }
    position.needsUpdate=normal.needsUpdate=finish.needsUpdate=true;
  }

  function settle(next) {
    dragging=false;
    origin=turn;
    target=next;
    start=now();
    button.setAttribute('aria-pressed',String(!!next));
  }
  function press(g) { dragging=true; g.from=turn; }
  function drag(g) {
    const pull=abs(g.dx)/max(1,g.width*.58);
    turn=clamp(g.from+(target?-pull:pull));
  }
  function tap() { settle(1-target); }
  function release(g) {
    if(g.tap || g.swipe || abs(turn-g.from)>.09) tap();
    else settle(target);
  }
  function cancel() { settle(target); }

  function frame({time,elapsed,p,view,mx,my,heat,drift}) {
    const {aw,ah}=view;
    if(!dragging) turn=mix(origin,target,ramp(0,.19+.59*abs(target-origin),time-start));
    const opening=1-BrizZ.opening(elapsed);
    const peel=max(turn,ramp(0,.94,p));
    const rest=(1-peel)*opening, lift=.274+.038*heat+.015*sin(.86*time);
    const q=peel+lift*rest, overhead=ramp(.54,1,q);
    const pulse=sin(PI*peel);
    const cue=(1-ramp(0,.35,p))*(1-pulse);
    if(peel===1 && !dragging) return {flat:true,pulse:0,cue};
    const angle=(.49+my*.13+mx*.06)*(1-ramp(.26,.86,q));
    curl(q,angle);
    const follow=ramp(.32,1,q);
    const scale=side(aw,ah)/width;
    // Track the crease until the reverse occupies exactly the still's box.
    sheet.place(0,0,0,0,0,0,0,overhead,0);
    plate.place(0,6*ramp(.67,.99,q),0,-.42*overhead,0,0,0,.15*heat,.29);
    return {
      cover:true,x:aw*(.5+.036*mx*rest),y:ah*(.43+.026*rest+.025*my*rest),
      scale:scale*(1+.48*(1-opening)-.31*pulse),
      pitch:rest*(.63+my*.31+.04*sin(time*.69))+.28*pulse,
      yaw:rest*(-.51+mx*.29+.046*cos(time*.53))-.29*pulse,
      roll:rest*(-.18+mx*.08)+.14*pulse,
      distance:8.8,aimX:-(width+PI*radius)*follow,aimZ:2*radius*overhead,
      floor:ah*.78,pulse,cue,
      sweep:mix(drift,1.72-4.4*peel,pulse)
    };
  }
  const cut='corner';
  return {records:[post],sweepFrom:-1.47,cover,connect,prepare,build,still,frame,press,drag,tap,release,cancel,cut};
};
