// Shared tooling for the metal scenes. The engraved device face, the cutting
// path and the contact heights all come from the same typeset mask.
BrizZ.profile = (() => {
  'use strict';
  const W=4.2, bottom=-.96, top=.78;
  const ink='#131316', paper='#E7E7EA';
  function sample(name,mobile) {
    const count=mobile?48:96;
    const mask=document.createElement('canvas');
    const w=mask.width=1152, h=mask.height=480;
    const pen=mask.getContext('2d',{willReadFrequently:true});
    pen.font='650 380px "Stack Sans Headline","Segoe UI",sans-serif';
    const m=pen.measureText(name);
    const ascent=m.actualBoundingBoxAscent||290, descent=m.actualBoundingBoxDescent||40;
    pen.save();
    pen.fillStyle=paper;
    pen.translate(w*.05,h*.083);
    pen.scale(.9*w/Math.max(1,m.width),.81*h/(ascent+descent));
    pen.fillText(name,0,ascent);
    pen.restore();
    const rgba=pen.getImageData(0,0,w,h).data;
    const pitch=W/count, tops=[];
    for(let i=0;i<count;i++) {
      let edge=-.12;
      scan: for(let y=0;y<h;y++) {
        for(let x=i*w/count;x<(i+1)*w/count;x++) {
          if(rgba[(y*w+x)*4+3]>96) {
            edge=Math.max(edge,top-(top-bottom)*y/h+.062);
            break scan;
          }
        }
      }
      tops.push(edge);
    }
    const crown=tops.flatMap((y,i)=>[
      [-W/2+pitch*(i+(i===0?0:.08)),y],
      [-W/2+pitch*(i+(i===count-1?1:.92)),y]
    ]);
    return {name,count,mask,pitch,tops,crown};
  }

  // Mill front and back from strips along X. Three rings around the rim give
  // two narrow chamfers and a deep sidewall, with separate normals per facet.
  function extrusion(T,points,base,depth,bevel) {
    const pos=[],uv=[],finish=[],index=[];
    const width=points.at(-1)[0]-points[0][0];
    const inset=1-2*bevel/width;
    const ring=(x,y,upper)=>[
      [x*inset,y+(upper?-bevel:bevel),depth/2],
      [x,y,depth/2-bevel],
      [x,y,-depth/2+bevel],
      [x*inset,y+(upper?-bevel:bevel),-depth/2]
    ];
    function quad(a,b,c,d,material) {
      const offset=pos.length/3;
      for(const p of [a,b,c,d]) {
        pos.push(...p);
        uv.push(p[0]/W+.5,(p[1]-bottom)/(top-bottom));
        finish.push(material);
      }
      index.push(offset,offset+1,offset+2,offset,offset+2,offset+3);
    }
    function join(a,b) {
      for(let i=0;i<3;i++) quad(a[i],b[i],b[i+1],a[i+1],i===1?1:2);
    }
    let lastTop,lastFoot;
    for(const [x,y] of points) {
      const roof=ring(x,y,true), foot=ring(x,base,false);
      if(!lastTop) join(foot,roof);
      else {
        quad(lastFoot[0],foot[0],roof[0],lastTop[0],0);
        quad(lastTop[3],roof[3],foot[3],lastFoot[3],0);
        join(lastTop,roof);
        join(foot,lastFoot);
      }
      lastTop=roof;
      lastFoot=foot;
    }
    join(lastTop,lastFoot);
    const shape=new T.BufferGeometry();
    shape.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    shape.setAttribute('finish',new T.Float32BufferAttribute(finish,1));
    shape.setIndex(index);
    shape.computeVertexNormals();
    return shape;
  }
  function die(T,profile,depth) {
    return extrusion(T,profile.crown,bottom,depth,.022);
  }
  function blade(T,pitch) {
    const w=pitch*.448;
    return extrusion(T,[[-w,1],[w,1]],0,.58,.0065);
  }

  // Combine bevelled blanks, including counters in the type, into one
  // piece of stock. Each contour describes the flat land inside its bevel.
  function mill(T) {
    const position=[],normal=[],uv=[],finish=[];
    const vectors=points=>points.map(([x,y])=>new T.Vector2(x,y));
    function add(points,z,depth,bevel,holes=[]) {
      const shape=new T.Shape(vectors(points));
      shape.holes=holes.map(hole=>new T.Path(vectors(hole)));
      const blank=new T.ExtrudeGeometry(shape,{depth,steps:1,bevelSegments:1,
        bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel});
      const {position:p,normal:n}=blank.attributes;
      for(let j=0;j<p.count;j++){
        const x=p.getX(j),y=p.getY(j),nz=n.getZ(j);
        position.push(x,y,z+p.getZ(j));
        normal.push(n.getX(j),n.getY(j),nz);
        uv.push(x+.5,y+.5);
        finish.push(nz>.999?0:Math.abs(nz)<.01 || nz<-.999?1:2);
      }
      blank.dispose();
    }
    function result() {
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(position,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.setAttribute('finish',new T.Float32BufferAttribute(finish,1));
      return g;
    }
    return {add,result,get count(){return finish.length;}};
  }
  const initial=post=>Array.from(post.title.trim())[0]||'—';
  function glyph(ctx,post,side,fill=ink) {
    ctx.save();
    ctx.font='650 '+side+'px "Stack Sans Headline","Segoe UI",sans-serif';
    const letter=initial(post), m=ctx.measureText(letter);
    const left=m.actualBoundingBoxLeft, right=m.actualBoundingBoxRight;
    const up=m.actualBoundingBoxAscent, down=m.actualBoundingBoxDescent;
    const s=.76*side/Math.max(left+right,up+down,1);
    ctx.translate(side/2,side/2);
    ctx.scale(s,s);
    ctx.fillStyle=fill;
    ctx.fillText(letter,(left-right)/2,(up-down)/2);
    ctx.restore();
  }

  // Follow the exposed edges of the typeset mask, keeping the inner loops
  // of letters such as B and R. Simplify straight runs before bevelling.
  function contours(post,limit=100) {
    const {max,abs}=Math;
    const n=160, stride=n+1, canvas=document.createElement('canvas');
    canvas.width=canvas.height=n;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    glyph(ctx,post,n);
    const rgba=ctx.getImageData(0,0,n,n).data;
    const filled=(x,y)=>rgba[(y*n+x)*4+3]>122;
    const edges=new Map();
    function edge(a,b) {
      if(!edges.has(a)) edges.set(a,[]);
      edges.get(a).push(b);
    }
    for(let y=1;y<n-1;y++) for(let x=1;x<n-1;x++) {
      if(!filled(x,y)) continue;
      const k=y*stride+x;
      if(!filled(x,y-1)) edge(k,k+1);
      if(!filled(x+1,y)) edge(k+1,k+1+stride);
      if(!filled(x,y+1)) edge(k+1+stride,k+stride);
      if(!filled(x-1,y)) edge(k+stride,k);
    }
    function simplify(path,a,b,error,out) {
      const [x,y]=path[a], dx=path[b][0]-x, dy=path[b][1]-y;
      let distance=error*max(1,Math.hypot(dx,dy)), k=-1;
      for(let j=a+1;j<b;j++){
        const d=abs((path[j][0]-x)*dy-(path[j][1]-y)*dx);
        if(d>distance) { distance=d; k=j; }
      }
      if(k<0) out.push(path[a]);
      else {simplify(path,a,k,error,out); simplify(path,k,b,error,out);}
    }
    const loops=[];
    while(edges.size){
      const start=edges.keys().next().value, path=[];
      let v=start;
      do {
        path.push([v%stride,Math.floor(v/stride)]);
        const next=edges.get(v);
        if(!next) break;
        if(next.length===1) edges.delete(v);
        v=next.pop();
      } while(v!==start);
      if(path.length>8) loops.push([...path,path[0]]);
    }
    let outlines, error=1.16;
    do {
      outlines=loops.map(path=>{
        const mid=Math.floor(path.length/2), out=[];
        simplify(path,0,mid,error,out);
        simplify(path,mid,path.length-1,error,out);
        // Canvas Y points down. Flip X as well to reverse the metal type.
        return out.map(([x,y])=>[.5-x/n,.5-y/n]);
      }).filter(points=>points.length>2);
      error*=1.45;
    } while(outlines.reduce((sum,loop)=>sum+loop.length,0)>limit);
    const area=loop=>loop.reduce((sum,[x,y],j)=>{
      const [a,b]=loop[(j+1)%loop.length];
      return sum+x*b-y*a;
    },0);
    const shells=outlines.filter(path=>area(path)>0).map(path=>({path,holes:[]}));
    for(const hole of outlines.filter(path=>area(path)<0)){
      const [x,y]=hole[0];
      const parent=shells.find(({path})=>{
        let inside=false;
        path.forEach(([a,b],j)=>{
          const [c,d]=path[(j+1)%path.length];
          if((b>y)!==(d>y) && x<a+(y-b)*(c-a)/(d-b)) inside=!inside;
        });
        return inside;
      });
      parent?.holes.push(hole);
    }
    return shells;
  }

  function circle(r,n) {
    return Array.from({length:n},(_,i)=>{
      const a=i*Math.PI*2/n;
      return [r*Math.cos(a),r*Math.sin(a)];
    });
  }

  // Orthographic artwork for the stills, margin prints and tiny profile
  // thumbnails. No GPU or frame loop is needed to read the page.
  function setup(ctx,width,height,tilt) {
    const {width:w,height:h}=ctx.canvas;
    ctx.clearRect(0,0,w,h);
    ctx.save();
    const k=Math.min(w/width,h/height);
    ctx.translate(w*.5,h*.5);
    ctx.scale(k,k);
    ctx.rotate(tilt);
    ctx.lineJoin='round';
  }
  function satin(ctx,x0,y0,x1,y1,colors) {
    const gradient=ctx.createLinearGradient(x0,y0,x1,y1);
    colors.forEach((c,i)=>gradient.addColorStop(i/(colors.length-1),c));
    return gradient;
  }
  function polygon(ctx,points,fill,stroke,weight=.012) {
    ctx.beginPath();
    for(const point of points) ctx.lineTo(...point);
    ctx.closePath();
    ctx.fillStyle=fill;
    ctx.fill();
    if(stroke) {
      ctx.strokeStyle=stroke;
      ctx.lineWidth=weight;
      ctx.stroke();
    }
  }
  function plate(ctx,shape,x,y,thickness,print=false,showName=true) {
    const dx=thickness*.8, dy=-thickness*.48;
    ctx.save();
    ctx.translate(x,y);
    const front=shape.crown.map(([a,b])=>[a,-b]);
    front.push([W/2,-bottom],[-W/2,-bottom]);
    const back=front.map(([a,b])=>[a+dx,b+dy]);
    const wall=print?ink:satin(ctx,-1.8,0,2,0,['#5B5C62',paper,'#4B4C52','#A4A5AB',paper,'#6A6B70']);
    polygon(ctx,back,print?ink:'#393A41',print?paper:'#A4A5AB',.018);
    for(let j=1;j<front.length-1;j++) {
      const upright=front[j][1]-front[j-1][1];
      if(upright<-.025) continue;
      polygon(ctx,[front[j-1],back[j-1],back[j],front[j]],!print&&upright>.025?'#4B4C52':wall);
    }
    const finish=print?ink:satin(ctx,-2,-.9,1.85,.4,['#2F3037','#6A6B70','#393A41','#1C1C21','#4B4C52','#26262C']);
    polygon(ctx,front,finish,print?paper:'#A4A5AB',print ? .021:.013);
    if(showName) {
      ctx.clip();
      ctx.globalAlpha=print?1:.81;
      ctx.drawImage(shape.mask,-W/2,-top,W,top-bottom);
    }
    ctx.restore();
  }
  function thumbnail(ctx,shape) {
    setup(ctx,5.05,3,-.105);
    plate(ctx,shape,-.22,.01,.53);
    ctx.restore();
  }
  function gauge(ctx,shape,print=false) {
    setup(ctx,5.25,4.05,print?-.24:-.125);
    const {pitch,tops}=shape;
    plate(ctx,shape,-.19,.61,.5,print);
    for(let i=0;i<tops.length;i++) {
      const x=-W/2+i*pitch-.19, y=.29-tops[i], tip=-1.1-.15*tops[i];
      const w=pitch*.87;
      const face=print?ink:satin(ctx,x,tip,x+.18,y,
        ['#A4A5AB','#393A41','#6A6B70',paper,'#4B4C52','#26262C','#A4A5AB']);
      polygon(ctx,[[x,tip],[x+.36,tip-.21],[x+w+.36,tip-.21],[x+w,tip]],print?ink:paper,print?paper:'#393A41',.006);
      polygon(ctx,[[x+w,tip],[x+w+.36,tip-.21],[x+w+.36,y-.21],[x+w,y]],print?ink:'#393A41');
      polygon(ctx,[[x,tip],[x+w,tip],[x+w,y],[x,y]],face,print?paper:'#A4A5AB',.004);
    }
    ctx.restore();
  }
  function stack(ctx,shape,offsets,selected,print=false) {
    const single=offsets.length===1;
    setup(ctx,single?5.35:6.4,single?3.05:4.6,print?-.27:-.17);
    if(!single) {
      for(let j=offsets.length-1;j>=0;j--) {
        if(j===selected) continue;
        const k=offsets[j]-offsets[selected];
        plate(ctx,shape,.62+.91*k,-.38-.63*k,.14,print,false);
      }
    }
    plate(ctx,shape,single?-.16:-.83,single?-.05:.6,single ? .36:.19,print);
    ctx.restore();
  }
  return {W,sample,die,blade,thumbnail,gauge,stack,mill,glyph,contours,circle,setup,satin,polygon};
})();
