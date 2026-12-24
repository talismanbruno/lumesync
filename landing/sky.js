// One fixed canvas behind the whole page: sky, clouds, night meadow and the
// Lume wordmark in glass. The wordmark turns with the scroll until it becomes
// the logo in the menu, and comes back over the meadow at the end. At night
// the page opens in the meadow too, and the grass sinks as the view climbs.
(() => {
  const base = document.currentScript.src;
  const root = document.documentElement;
  const canvas = document.querySelector('#sky');
  const finale = document.querySelector('.finale');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const paused = () => reduced.matches || root.dataset.paused === 'true';
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = v => { v = clamp(v); return v * v * (3 - 2 * v); };
  const mix = (a, b, t) => a + (b - a) * t;
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) { root.classList.add('no-sky'); return; }

  // top, bottom, cloud light, cloud shade, stars
  const moods = {
    dia: [[0, .14, .4], [0, .4, .66], [.95, .96, .97], [.36, .46, .58], [0]],
    tarde: [[.07, .1, .3], [.62, .27, .24], [1, .84, .7], [.42, .3, .42], [0]],
    noite: [[.002, .008, .02], [.004, .15, .21], [.4, .62, .72], [.015, .05, .08], [1]],
  };
  const vertex = `attribute vec2 position;void main(){gl_Position=vec4(position,0.,1.);}`;
  const skySource = `precision highp float;
    uniform vec2 resolution;uniform vec3 top;uniform vec3 bottom;uniform float stars;uniform float time;uniform float climb;
    float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
    float soft(vec2 p){mat2 m=mat2(.8,.6,-.6,.8);float v=noise(p)*.5;p=m*p*2.03;v+=noise(p)*.27;p=m*p*2.01;v+=noise(p)*.15;p=m*p*2.02;return v+noise(p)*.08;}
    // One layer of stars: cells per screen, share of empty cells, radius.
    float layer(vec2 q,float cells,float rare,float size){
      vec2 g=q*cells,i=floor(g);float r=hash(i);
      vec2 o=fract(g)-vec2(hash(i+3.1),hash(i+7.7))*.8-.1;
      return step(rare,r)*smoothstep(size,0.,length(o))*(.55+.45*sin(time*(.7+r*1.6)+r*90.));
    }
    void main(){
      vec2 uv=gl_FragCoord.xy/resolution;float aspect=resolution.x/resolution.y;
      vec3 c=mix(bottom,top,smoothstep(0.,1.,uv.y));
      float side=smoothstep(.2,0.,min(uv.x,1.-uv.x)*max(1.,aspect));
      c*=1.-.3*side*(.4+.6*uv.y);c*=1.-.45*smoothstep(.9,1.02,uv.y);
      if(stars>.01){
        vec2 q=vec2(uv.x*aspect,uv.y),sky=q+vec2(0.,climb);
        float across=(sky.y-.72)-(sky.x-aspect*.5)*.34;
        float haze=exp(-across*across*9.)*(.35+.65*soft(sky*2.6+7.))*soft(sky*5.+2.);
        float near=layer(sky,30.,.9,.085),far=layer(sky+4.7,74.,.8-haze*.25,.12)*.55;
        c+=stars*(vec3(.78,.93,1.)*(near+far)*(.12+.88*uv.y)+vec3(.035,.085,.12)*haze*1.5*uv.y);
        // A shooting star every eleven seconds.
        float turn=floor(time/11.),f=time-turn*11.-3.;
        if(f>0.&&f<.95){
          vec2 path=normalize(vec2(1.,-.36)),head=vec2((.08+.5*hash(vec2(turn,1.3)))*aspect,.74+.22*hash(vec2(turn,5.1)))+path*f*.95;
          float along=clamp(dot(head-q,path),0.,.24),d=length(head-q-path*along);
          c+=vec3(.75,.95,1.)*stars*smoothstep(.0026,0.,d)*(1.-along/.24)*smoothstep(0.,.15,f)*smoothstep(.95,.55,f);
        }
      }
      gl_FragColor=vec4(c,1.);
    }`;
  // Rows of blades from the horizon to the foreground, with fireflies.
  const meadowSource = `precision highp float;
    uniform vec2 resolution;uniform float stars;uniform float time;uniform vec2 field;uniform vec2 hand;
    float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    void main(){
      vec2 uv=gl_FragCoord.xy/resolution;float aspect=resolution.x/resolution.y;vec3 c=vec3(0.);float cover=0.;
        float y=(uv.y-field.x)/field.y,x=(uv.x-.5)*aspect;
        // Rows behind the nearest ground are hidden, and rows too low are skipped.
        int first=int(floor((.5+.12*x*x-y)/.72*16.));
        for(int k=0;k<17;k++){
          if(k<first)continue;
          float n=float(k)/16.,base=.5+.12*x*x-n*.72,tall=mix(.09,.42,n*n),wide=mix(.006,.026,n);
          if(y>base+tall*1.2)continue;
          if(y<base){cover=1.;c=mix(vec3(0.,.055,.06),vec3(0.,.14,.115),n*.7);}
          for(int m=-3;m<4;m++){
            float cell=floor(x/wide)+float(m),h=hash(vec2(cell,float(k)*7.3)),q=hash(vec2(cell,float(k)*3.1+4.));
            float up=(y-base+.02)/(tall*(.45+.75*h));
            if(up<0.||up>1.)continue;
            float gust=smoothstep(.35,1.,sin(x*1.7-time*.22+n*1.3));
            float away=x-hand.x,part=away*exp(-away*away*26.)*5.*hand.y*n;
            float bend=((q-.5)*2.6+sin(time*.42+x*2.4+q*.9+n*5.)*(.22+.16*gust)+gust*.32+part)*wide*up*up*1.6;
            float d=abs(x-(cell+.5+(h-.5)*.7)*wide-bend),w=wide*.32*(1.-up*up*.94);
            vec3 blade=mix(vec3(0.,.07,.07),mix(vec3(.01,.24,.2),vec3(.05,.42,.36),h),up*up)*mix(.6,1.1,n);
            float on=1.-smoothstep(w*.72,w+1.4/resolution.y,d);c=mix(c,blade,on);cover=mix(cover,1.,on);
          }
        }
        for(int k=0;k<22;k++){
          float n=float(k);vec2 at=vec2((hash(vec2(n,2.))-.5)*aspect,.12+.8*hash(vec2(n,5.)));
          at+=vec2(sin(time*.23+n*2.),cos(time*.31+n))*.045;
          float d=length(vec2(x-at.x,(y-at.y)*field.y)),glow=.5+.5*sin(time*1.1+n*4.);
          c+=vec3(.42,.92,1.)*(.000035/(d*d+.00002)*.35+smoothstep(.0045,.001,d))*glow*glow*stars;
        }
      gl_FragColor=vec4(c,cover);
    }`;
  const cloudVertex = `attribute vec2 position;uniform vec4 box;uniform float flip;varying vec2 uv;
    void main(){vec2 q=position*.5+.5;uv=vec2(mix(q.x,1.-q.x,flip),q.y);gl_Position=vec4(box.xy+position*box.zw,0.,1.);}`;
  const cloudSource = `precision highp float;varying vec2 uv;uniform sampler2D image;uniform vec3 light;uniform vec3 shade;uniform float alpha;
    void main(){vec4 s=texture2D(image,uv);float lum=s.r/max(s.a,.004);gl_FragColor=vec4(mix(shade,light,clamp(lum,0.,1.)),1.)*s.a*alpha;}`;
  const glassSource = `precision highp float;
    uniform vec2 resolution;uniform sampler2D behind;uniform mat3 turn;uniform vec3 center;uniform float size;uniform float show;uniform float only;uniform float night;uniform float time;
    float seg(vec2 p,float x,float a,float b){return length(vec2(p.x-x,p.y-clamp(p.y,a,b)));}
    float arc(vec2 p,vec2 sc,float r){p.x=abs(p.x);return sc.y*p.x>sc.x*p.y?length(p-sc*r):abs(length(p)-r);}
    float join(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
    const float R=.135;
    float smile(vec3 p){
      vec2 q=vec2(p.x+1.59*(1.-only),.269-p.y);
      float d=length(vec2(arc(q,vec2(.988,.154),.769),p.z))-R;
      vec3 b=vec3(q.x,p.y-.15,p.z);
      return join(d,min(length(b+vec3(.76,0,0))-.19,length(b-vec3(.76,0,0))-.23),.06);
    }
    float map(vec3 p){
      float d=smile(p);if(only>.5)return d;
      float f=seg(p.xy,-2.78,-.55,.72);
      f=min(f,min(seg(p.xy,-.1,-.55,.27),min(seg(p.xy,.55,-.55,-.055),seg(p.xy,1.2,-.55,-.055))));
      f=min(f,min(arc(p.xy-vec2(.225,-.055),vec2(1.,0.),.325),arc(p.xy-vec2(.875,-.055),vec2(1.,0.),.325)));
      vec2 e=p.xy-vec2(2.2,-.14);
      vec2 a=vec2(.3827*e.x+.9239*e.y,-.9239*e.x+.3827*e.y);
      a=vec2(dot(e,vec2(.3827,.9239)),dot(e,vec2(-.9239,.3827)));
      f=min(f,arc(a,vec2(.3827,-.9239),.41));
      f=min(f,length(vec2(e.x-clamp(e.x,-.41,.41),e.y)));
      return min(d,length(vec2(f,p.z))-R);
    }
    vec3 normalAt(vec3 p){vec2 e=vec2(.0018,-.0018);
      return normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));}
    vec3 back(vec2 p){return texture2D(behind,clamp((p*resolution.y/resolution+1.)*.5,.002,.998)).rgb;}
    vec3 studio(vec3 d){
      vec3 c=back(d.xy*vec2(resolution.x/resolution.y,1.)*.8)*1.05;
      float key=smoothstep(.9,.97,dot(d,normalize(vec3(-.4,.8,.45))));
      float strip=smoothstep(.16,.05,abs(d.y-.42))*smoothstep(-.1,.4,d.z);
      return c+key*1.5+vec3(.85,.95,1.)*strip*.5;
    }
    vec3 through(vec3 p,vec3 d){
      if(d.z>-.08)return studio(d);
      vec3 hit=p+d*((-.9-p.z)/d.z);return back(hit.xy*5./(5.-hit.z));
    }
    void main(){
      vec2 p=(2.*gl_FragCoord.xy-resolution)/resolution.y;
      vec3 color=back(p);
      if(show>.001){
        vec3 o=((vec3(0.,0.,5.)-center)*turn)/size,d=normalize(vec3(p,-5.))*turn;
        vec3 half3=only>.5?vec3(1.05,.8,.26):vec3(2.98,.9,.26);
        vec3 inv=1./d,n1=inv*o,k1=abs(inv)*half3,a=-n1-k1,b=-n1+k1;
        float t=max(max(a.x,a.y),a.z),end=min(min(b.x,b.y),b.z);
        if(t<end){
          float near=9.,at=t;bool hit=false;
          for(int i=0;i<64;i++){float s=map(o+d*t);if(s<near){near=s;at=t;}if(s<.001){hit=true;break;}t+=s;if(t>end)break;}
          float cover=hit?1.:1.-smoothstep(0.,2.2/(resolution.y*size),near);
          if(cover>0.){
            vec3 q=o+d*(hit?t:at),n=normalAt(q);
            float facing=clamp(-dot(n,d),0.,1.),fresnel=.04+.96*pow(1.-facing,5.);
            vec3 inside=refract(d,n,1./1.33);float depth=.03;
            for(int i=0;i<26;i++){float s=-map(q+inside*depth);if(s<.0015)break;depth+=max(s*.95,.004);}
            vec3 leave=q+inside*depth,nb=-normalAt(leave),world=center+turn*leave*size,seen;
            for(int k=0;k<3;k++){
              vec3 e=refract(inside,nb,1.3+.03*float(k));if(dot(e,e)<.01)e=reflect(inside,nb);
              vec3 s=through(world,turn*e);if(k==0)seen.r=s.r;else if(k==1)seen.g=s.g;else seen.b=s.b;
            }
            // The smile keeps the brand gradient, from clear to cyan.
            float own=step(smile(q),.02),hue=own*smoothstep(-.8,.6,q.x+1.59*(1.-only));
            seen*=exp(-mix(vec3(.5,.42,.4),vec3(4.,.35,.1),hue)*depth*1.5);
            seen+=mix(vec3(.05,.06,.07),vec3(0.,.42,.55),hue)*(1.-exp(-depth*3.5));
            seen+=night*(mix(vec3(.1,.17,.19),vec3(0.,.12,.16),hue)*(.45+.55*facing));
            vec3 surface=mix(seen,studio(turn*reflect(d,n)),clamp(fresnel*1.1+.07,0.,1.));
            float rim=pow(1.-facing,3.);
            surface+=mix(vec3(.55,.72,.82),vec3(.1,.8,1.),max(hue,step(.5,-n.y)*.6))*rim*(.5+.35*night);
            surface*=1.-.28*smoothstep(.35,.85,(1.-facing))*(1.-rim);
            color=mix(color,surface,cover*show);
          }
        }
      }
      color+=(fract(sin(dot(gl_FragCoord.xy+fract(time)*91.,vec2(12.9898,78.233)))*43758.5453)-.5)/170.;
      gl_FragColor=vec4(color,1.);
    }`;

  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  async function build(vert, frag) {
    const program = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.bindAttribLocation(program, 0, 'position');
    gl.linkProgram(program);
    while (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) await new Promise(done => setTimeout(done, 16));
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn(gl.getProgramInfoLog(program), ...gl.getAttachedShaders(program).map(shader => gl.getShaderInfoLog(shader)));
      return null;
    }
    const at = {};
    for (let i = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const { name } = gl.getActiveUniform(program, i);
      at[name] = gl.getUniformLocation(program, name);
    }
    return { program, at };
  }
  function rotation(x, y, z) {
    const [a, b, c, d, e, f] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
    return [c * e, a * f + b * d * e, b * f - a * d * e, -c * f, a * e - b * d * f, b * e + a * d * f, d, -b * c, a * c];
  }

  // x: -1 left edge to 1 right edge. y: page position in screens. k: parallax.
  const heroClouds = [
    { x: -.05, y: .1, w: 1.0, k: .5, s: 0, a: .96 }, { x: .85, y: .42, w: 1.9, k: .72, s: 1, a: 1 },
    { x: -1.02, y: .5, w: 1.35, k: .8, s: 2, a: 1 }, { x: -.42, y: .5, w: .95, k: .6, s: 3, a: .5 },
    { x: .3, y: .95, w: 1.15, k: .9, s: 2, a: .9, f: 1 }, { x: -.72, y: 1.2, w: 1.1, k: 1.02, s: 1, a: .95, f: 1 },
  ];
  let clouds = heroClouds, screens = 0;
  function scatter() {
    const total = root.scrollHeight / innerHeight;
    if (Math.abs(total - screens) < .2) return;
    screens = total;
    clouds = [...heroClouds];
    const noise = n => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); };
    for (let i = 0; 1.75 + i * .52 < total * .62; i++) clouds.push({
      x: (i % 2 ? -1 : 1) * (.93 + noise(i) * .16), y: 1.75 + i * .52, w: .72 + noise(i + 9) * .4, k: .56 + noise(i + 4) * .12, s: i % 4, a: 1, f: i % 3 ? 0 : 1,
    });
  }

  async function start() {
    const [skyPass, cloudPass, glassPass] = await Promise.all([build(vertex, skySource), build(cloudVertex, cloudSource), build(vertex, glassSource)]);
    if (!skyPass || !cloudPass || !glassPass) { root.classList.add('no-sky'); return; }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const plain = item => {
      gl.bindTexture(gl.TEXTURE_2D, item);
      for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
      return item;
    };
    gl.activeTexture(gl.TEXTURE0);
    const sprites = await Promise.all([1, 2, 3, 4].map(async n => {
      const image = new Image();
      image.src = new URL(`assets/cloud-${n}.webp`, base).href;
      await image.decode();
      return image;
    })).then(images => images.map(image => {
      const item = plain(gl.createTexture());
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      return item;
    }));
    const scene = gl.createTexture(), target = gl.createFramebuffer();
    const state = { time: 0, enter: 0, grown: 0, touch: 0, x: 0, y: 0, tx: 0, ty: 0 };
    let meadowPass = null, quality = 1, handle = 0, previous = 0, drawn = 0, moved = 0, slow = 0, frames = 0, lost = false, glassy = false;
    let colors = moods[root.dataset.sky] ?? moods.noite;

    function resize() {
      if (lost) return;
      const scale = Math.min(devicePixelRatio || 1, 1.5) * quality;
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * scale));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * scale));
      plain(scene);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, scene, 0);
      scatter();
      draw();
    }
    function draw() {
      if (lost) return;
      const height = innerHeight, aspect = canvas.width / canvas.height, portrait = aspect < .8, scroll = scrollY / height;
      const still = paused(), time = state.time, enter = still ? 1 : 1 - Math.pow(1 - clamp(state.enter / 2.2), 3);
      const box = finale.getBoundingClientRect(), dusk = smooth((height * 1.15 - box.top) / (height * .8));
      const wanted = moods[root.dataset.sky] ?? moods.noite;
      const step = still ? 1 : .05;
      colors = colors.map((part, i) => part.map((v, j) => mix(v, wanted[i][j], step)));
      const [top, bottom, light, shade, stars] = colors.map((part, i) => part.map((v, j) => mix(v, moods.noite[i][j], dusk)));

      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.disable(gl.BLEND);
      gl.useProgram(skyPass.program);
      gl.uniform2f(skyPass.at.resolution, canvas.width, canvas.height);
      gl.uniform3fv(skyPass.at.top, top);
      gl.uniform3fv(skyPass.at.bottom, bottom);
      gl.uniform1f(skyPass.at.stars, stars[0]);
      gl.uniform1f(skyPass.at.time, time);
      gl.uniform1f(skyPass.at.climb, -scroll * .07);
      const meadow = box.top < height && box.bottom > 0;
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.enable(gl.BLEND);
      gl.useProgram(cloudPass.program);
      gl.uniform1i(cloudPass.at.image, 0);
      gl.uniform3fv(cloudPass.at.light, light);
      gl.uniform3fv(cloudPass.at.shade, shade);
      const fade = 1 - smooth(dusk * 1.6 - .3);
      clouds.forEach((cloud, i) => {
        const w = Math.min(cloud.w, aspect * 1.75), h = w * .6, y = 1 - 2 * (cloud.y - scroll * cloud.k);
        // At night the opening belongs to the stars and only thin clouds follow.
        const veil = fade * mix(1, i < heroClouds.length ? 0 : .3, stars[0]);
        if (veil <= .01 || y - h > 1 || y + h < -1) return;
        const part = 1 + (1 - enter) * .35;
        const x = cloud.x * part + (Math.sin(time * .05 + i * 1.7) * .035 + state.x * .012 * cloud.k) / aspect;
        gl.bindTexture(gl.TEXTURE_2D, sprites[cloud.s]);
        gl.uniform4f(cloudPass.at.box, x, y + state.y * .008, w / aspect, h);
        gl.uniform1f(cloudPass.at.flip, cloud.f ? 1 : 0);
        gl.uniform1f(cloudPass.at.alpha, cloud.a * veil);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      });

      // The first meadow grows in when it is ready and sinks with the scroll.
      const grown = still ? 1 : 1 - Math.pow(1 - clamp(state.grown / 2.4), 4);
      const sunk = -.06 - scroll * 1.05 - (1 - stars[0]) * 1.2 - (1 - grown) * .75;
      const field = meadow ? [1 - box.bottom / height, box.height / height] : sunk > -1 ? [sunk, 1.06] : null;
      if (field && meadowPass) {
        gl.useProgram(meadowPass.program);
        gl.uniform2f(meadowPass.at.resolution, canvas.width, canvas.height);
        gl.uniform2f(meadowPass.at.field, ...field);
        gl.uniform2f(meadowPass.at.hand, state.x * aspect / 2, state.touch);
        gl.uniform1f(meadowPass.at.stars, stars[0]);
        gl.uniform1f(meadowPass.at.time, time);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      // The wordmark: large at the start, a menu logo one screen later.
      const span = portrait ? 1.75 : 5.9, large = portrait ? aspect * 1.08 : aspect * .91 * 2 / span;
      const small = 92 / (height / 2) / 6.3 * (portrait ? 1.1 : 1), headerY = 1 - 72 / height;
      const travel = clamp(scroll / .98);
      let show = 0, size = large, y = 0, angle = 0, tilt = 0;
      if (travel < 1) {
        show = 1 - smooth((travel - .93) / .07);
        size = large * Math.pow(small / large, Math.pow(travel, 2.3)) * mix(.6, 1, enter);
        y = mix(portrait ? 0 : -.18, headerY, Math.pow(travel, 1.05));
        angle = travel * Math.PI * 2 + (1 - enter) * -1.5 + (Math.sin(time * .5) * .09 + state.x * .16) * (1 - travel);
        tilt = (-state.y * .1 + Math.sin(time * .4) * .04) * (1 - travel);
      } else if (meadow) {
        show = 1;
        size = large * (portrait ? .7 : .6);
        y = 1 - 2 * (box.top + box.height * .5) / height;
        angle = Math.sin(time * .45) * .32 + state.x * .2 + (1 - clamp((height - box.top) / box.height)) * -1.4;
        tilt = -state.y * .12;
      }
      glassy = show > 0;
      root.classList.toggle('logo-landed', travel >= .97);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(glassPass.program);
      gl.bindTexture(gl.TEXTURE_2D, scene);
      const { at } = glassPass;
      gl.uniform1i(at.behind, 0);
      gl.uniform2f(at.resolution, canvas.width, canvas.height);
      gl.uniformMatrix3fv(at.turn, false, rotation(tilt, angle, 0));
      gl.uniform3f(at.center, 0, y, 0);
      gl.uniform1f(at.size, size);
      gl.uniform1f(at.show, show);
      gl.uniform1f(at.only, portrait ? 1 : 0);
      gl.uniform1f(at.night, stars[0]);
      gl.uniform1f(at.time, time);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    function tick(now) {
      handle = 0;
      if (document.hidden || paused()) { previous = 0; return; }
      handle = requestAnimationFrame(tick);
      const delta = previous ? (now - previous) / 1000 : 0;
      previous = now;
      const step = Math.min(.1, delta);
      state.time += step;
      state.enter += step;
      if (meadowPass) state.grown += step;
      const follow = 1 - Math.exp(-step * 4);
      state.x += (state.tx - state.x) * follow;
      state.y += (state.ty - state.y) * follow;
      state.touch *= Math.exp(-step * .8);
      // Drifting clouds alone do not need every frame.
      if (!glassy && now - moved > 250 && now - drawn < 30) return;
      drawn = now;
      frames++;
      if (delta > .024) slow++;
      if (frames === 60) {
        if (slow > 30 && quality > .5) { quality *= .8; resize(); }
        frames = slow = 0;
      }
      draw();
    }
    function sync() {
      cancelAnimationFrame(handle);
      handle = previous = frames = slow = 0;
      if (!document.hidden && !paused()) handle = requestAnimationFrame(tick);
      else draw();
    }
    new ResizeObserver(resize).observe(canvas);
    new ResizeObserver(() => { scatter(); if (!handle) draw(); }).observe(document.body);
    addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') return;
      state.tx = event.clientX / innerWidth * 2 - 1;
      state.ty = 1 - event.clientY / innerHeight * 2;
      state.touch = 1;
    }, { passive: true });
    addEventListener('scroll', () => { moved = performance.now(); if (!handle) draw(); }, { passive: true });
    canvas.addEventListener('webglcontextlost', () => { lost = true; cancelAnimationFrame(handle); root.classList.add('no-sky'); });
    document.addEventListener('visibilitychange', sync);
    reduced.addEventListener('change', sync);
    new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['data-paused', 'data-sky'] });
    resize();
    root.classList.add('has-sky');
    sync();
    meadowPass = await build(vertex, meadowSource);
    if (!handle) draw();
  }
  start().catch(error => { console.warn(error); root.classList.add('no-sky'); });
})();
