// Units are eye radii. The suspended iris rotates independently of its rim.
// The same frame projects the iris, roots of the strands and corneal cap.
import {WebGLRenderer, PerspectiveCamera, Scene, Vector2, Mesh, ShaderMaterial,
  InstancedBufferGeometry, InstancedBufferAttribute, Float32BufferAttribute,
  RingGeometry, CanvasTexture, DoubleSide}
  from './assets/vendor/three-eye.js?v=dfc7509e1f8a';

const frame = `
  uniform vec2 gaze, inertia;
  uniform float pulse, opening, aperture, time;
  // Slow eccentric contractions pass through the entire diaphragm.
  vec2 swell(float a, float radius) {
    float tide = sin(3.*a + time*1.16 - radius*5.);
    float fold = sin(7.*a - time*.81 + radius*9.) + .43*sin(17.*a + time*1.7);
    return vec2(.005*tide + .003*fold, .006*fold - .004*tide);
  }
  vec3 projectIris(vec2 p, float height) {
    vec2 n = gaze*.32;
    float z = sqrt(max(.15, 1.-dot(n,n)));
    vec2 xy = p - n*dot(n,p)/(1.+z);
    return vec3(gaze*.184 + xy*(1.-pulse*.058) + n*height, height*z - dot(n,p));
  }
  float curvature(float r) {
    return .066 + .235*(.46-r*r);
  }
  // Both transmitted and reflected light meet the same convex surface.
  float capHeight(vec2 p) { return sqrt(1.08-dot(p,p)); }
  vec3 capNormal(vec2 p, float z) { return normalize(vec3(p+gaze*.215,z)); }
`;

// Coordinates stay attached to the material. The inner edge rolls down
// into the aperture, and folds bunch against the outer rim on dilation.
const irisVertex = frame + `
  uniform sampler2D relief;
  varying vec2 rest, refraction;
  varying vec3 world;
  varying float wall;
  void main() {
    rest = position.xy;
    float r = length(rest);
    vec2 dir = rest / r;
    float a = atan(dir.y,dir.x);
    float s = (r-.215)/.465;
    float h = texture2D(relief,.5 + rest/1.4).g;
    float fold = .004*sin(19.*a+1.1) + .003*sin(37.*a-9.*r) + .002*sin(89.*a);
    vec2 motion = swell(a, r);
    float radius = mix(aperture,.68,s) + fold*(1.-s) + motion.x;
    wall = smoothstep(.0,.13,s);
    float height = curvature(radius) + (h-.36)*.054 - .092*(1.-wall)
      + motion.y + opening*(h-.33)*.14;
    float pull = sin(3.14159*s);
    float bend = motion.y*(.36+pull)
      + pull*(.015*(h-.45) + .014*dot(inertia,dir) + .057*opening*sin(14.*a));
    vec2 pos = dir*radius + vec2(-dir.y,dir.x)*bend;
    world = projectIris(pos,height);
    // Bend the incoming ray through the clear layer over the iris. Trace
    // only the short gap to the pigment, tapering to zero at the rim.
    float cap = capHeight(pos);
    vec3 incident = normalize(world-cameraPosition);
    vec3 ray = refract(incident,capNormal(pos,cap),.75);
    float gap = max(0.,cap-.739-curvature(radius));
    refraction = (ray.xy-incident.xy)*gap*(1.-opening)/1.4;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(world,1.);
  }
`;

const irisFragment = `
  uniform sampler2D relief, digits;
  uniform vec2 gaze, aim;
  uniform float time, pulse, opening, closeUp, symbols, spark, cue, transfer, strength;
  varying vec2 rest, refraction;
  varying vec3 world;
  varying float wall;
  float hash(float t) { return fract(sin(t*37.2)*14435.67); }

  // The pattern moves in material space. A ridge in front of a channel
  // hides part of the stream, even as the pupil stretches the channel.
  float signal(vec2 p, float h, float bank, float flash) {
    float r = length(p);
    float angle = atan(p.y,p.x);
    float lane = (angle/6.2831853+.5)*108. + .17*sin(18.*r+angle*11.) + .13*sin(33.*angle);
    float id = floor(lane);
    float seed = hash(id);
    float row = (r-.215)*29. + time*(.65+1.55*seed) + seed*13.;
    float digit = mod(floor(row)+2.*floor(seed*symbols*.5),symbols);
    vec2 cell = vec2(fract(lane),fract(row));
    float ink = texture2D(digits,vec2((digit+cell.x)/(2.*symbols),cell.y)).a;
    float front = pow(fract((floor(row)+seed*31.)/8.),3.);
    float gap = smoothstep(.055,.21,h)*(1.-smoothstep(.37,.62,bank));
    float energy = smoothstep(.33,.88,.5+.5*sin(time*.84+seed*45.));
    float visibility = (.07+.93*energy)*(.15+.85*front)*gap;
    return (ink+.095)*visibility*(.59+.55*closeUp) + ink*gap*flash*(.3+seed);
  }

  void main() {
    vec3 V = normalize(cameraPosition-world);
    float r = length(rest);
    vec2 uv = .5+rest/1.4+refraction;
    // Refraction increases obliquely. A small traveling ripple bends
    // the view into the deeper grooves independently of the surface.
    float a = atan(rest.y,rest.x);
    float ripple = sin(9.*a + 31.*r + time*1.1) + .48*cos(15.*a - time*1.7);
    vec2 slope = (V.xy-.34*gaze) * .026;
    // Offset the deeper samples behind the curved wet surface.
    float h0 = texture2D(relief,uv).g;
    uv += slope*(h0-.48) + rest*((.46-r*r)*.032 + .0015*ripple);
    vec3 tissue = texture2D(relief,uv).rgb;
    float h = tissue.g;
    vec2 e = vec2(.0014,0.);
    float du = texture2D(relief,uv+e).g-texture2D(relief,uv-e).g;
    float dv = texture2D(relief,uv+e.yx).g-texture2D(relief,uv-e.yx).g;
    vec3 N = normalize(vec3(gaze*.32 + rest*(.56+.052*ripple) - vec2(du,dv)*2.25,1.));
    vec3 L = normalize(vec3(-.57,.82,.87));
    float light = max(0.,dot(N,L));
    float glint = pow(max(dot(N,normalize(L+V)),0.),20.);
    float bank = texture2D(relief,uv + L.xy*.006).g;
    float shelf = texture2D(relief,uv + L.xy*.018).g;
    float shade = (1.-.62*smoothstep(.015,.34,bank-h))*(1.-.44*smoothstep(.08,.48,shelf-h));
    float dusk = 1. - .68*smoothstep(.475,.675,r);
    float collarette = smoothstep(.23,.34,r)*(1.-smoothstep(.4,.55,r));
    vec3 pigment = tissue*vec3(.92,1.035,.96) + vec3(.115,.087,.018)*h*collarette;
    float drift = sin(4.*a + 12.*r - time*.66);
    pigment *= vec3(1.+.08*drift, .985+.034*ripple, 1.-.055*drift);
    vec3 color = pigment*(.33+light*.93)*shade*dusk;
    float ridge = smoothstep(.015,.22,h-bank);
    color += vec3(.69,.94,1.)*glint*h*(.35+.28*ridge*glint)*shade;
    // Returning bytes run down the ridges toward the pupil. The settled
    // eye sends smaller pulses in the direction of the visitor's gaze.
    float cone = pow(max(0.,dot(rest/r,aim)),18.);
    float travel = clamp((r-.26)/.34,0.,1.);
    float beat = .04+.24*travel+.05*h;
    float flash = cone*strength*(1.-smoothstep(0.,.1,abs(spark-beat)));
    flash += (1.-smoothstep(0.,.14,abs(transfer-.94+.45*travel+.07*h)))*(.68+.23*ripple);
    color += vec3(.23,.91,1.)*signal((uv-.5)*1.4,h,bank,flash)*smoothstep(.26,.35,r)*dusk;
    color += vec3(.62,.95,1.)*flash*smoothstep(.24,.73,h)*shade*(.36+.28*ridge);
    // Each contraction pushes light out along the raised folds of the iris.
    float gleam = 1.-smoothstep(.275,.41,r-.044*cue);
    color += vec3(.22,1.02,1.3)*cue*gleam*h*(.8+.7*ridge);
    // A tightening wave runs into the pupil before the iris separates.
    float crest = 1.-smoothstep(.0,.072,abs(r - (.69-opening*.94)));
    color += vec3(.15,.45,.54)*(pulse*.65 + crest*opening*5.5)*h;
    float lip = smoothstep(.223,.286,r);
    color *= wall*(.29+.71*lip);
    // Recessed channels expose the strand roots sooner than raised folds.
    float edge = 1.-smoothstep(.546,.675,r-.058*h);
    float gap = smoothstep(.26,.91,opening)*(1.-smoothstep(.11,.46,h));
    gl_FragColor = vec4(color,edge*(1.-gap));
  }
`;

// A separate convex shell. Reflections follow the viewer, so the light
// slides across the grooves instead of rotating with the pigment.
const corneaVertex = frame + `
  varying vec3 world;
  varying vec3 normalEye;
  varying vec2 point;
  void main() {
    point = position.xy;
    float z = capHeight(point);
    world = projectIris(point,z-.739);
    normalEye = capNormal(point,z);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(world,1.);
  }
`;
const corneaFragment = `
  varying vec3 world;
  varying vec3 normalEye;
  varying vec2 point;
  uniform float aperture, opening, time;
  float softbox(vec2 p, vec2 size, float blur) {
    vec2 d = abs(p)-size;
    return 1.-smoothstep(-blur,blur,length(max(d,0.))+min(max(d.x,d.y),0.));
  }
  void main() {
    vec3 ray = reflect(normalize(world-cameraPosition),normalize(normalEye));
    vec2 q = ray.xy - vec2(-.45,.61);
    q += vec2(.009*sin(time*.93+point.y*12.),.006*cos(time*.74+point.x*13.));
    q = mat2(.847,-.532,.532,.847)*q;
    float sheen = .59*softbox(q,vec2(.127,.032),.024)
      + .27*softbox(q-vec2(.188,.0),vec2(.026,.032),.017);
    float falloff = exp(-dot(q,q)*11.);
    float trace = exp(-130.*abs(ray.y-.95+.13*ray.x*ray.x));
    float r = length(point);
    float bounce = exp(-24.*length(ray.xy-vec2(.59,-.5)*vec2(1.,.95)));
    float amount = sheen + .115*falloff + .068*trace + .14*bounce + .017*max(0.,ray.y);
    amount *= smoothstep(aperture+.008,aperture+.082,r)*(1.-smoothstep(.55,.73,r));
    gl_FragColor = vec4(.8,.96,1.,amount*(1.-opening));
  }
`;

// Each strand has a tapered elliptical cross-section. Its centerline
// shares a moving root with the iris and a stationary tip at the membrane.
const fiberVertex = frame + `
  attribute vec2 axis;
  attribute vec4 strand, anchor;
  uniform vec2 rebound, aim;
  uniform float focus, spark, transfer, strength, pull;
  varying vec3 normalEye, world, response;
  void main() {
    vec2 side = vec2(-axis.y,axis.x);
    float t = position.z, phi = anchor.z;
    float slackness = 1.-strand.z;
    float angle = atan(axis.y,axis.x);
    vec2 motion = swell(angle,strand.x);
    float r = strand.x + (aperture-.255)*.18 + motion.x;
    // When the iris opens, roots unroll into the pupil, then travel past
    // the viewer. Their staggered depths continue into the chapter paths.
    float depth = (strand.z-.55)/.45;
    r = mix(r,.27+.14*depth,opening);
    vec3 start = projectIris(axis*r + side*motion.y,curvature(r)-.037 + opening*.24);
    vec3 end = vec3(anchor.xy,-.055+.06*sin(phi));
    float strain = length(end-start)/(length(anchor.xy-axis*strand.x)+.01);
    // Straighten the illuminated fibers without detaching either end.
    float aligned = smoothstep(.87,.99,dot(axis,aim));
    float slack = clamp(1.41-strain+slackness*.55,.03,1.)*(1.-.8*pull*aligned);
    float bow = sin(t*3.14159);
    float coil = t*7. + phi + time*(.6+slackness);
    float drift = time*.91 + phi*2. + t*4.;
    float ripple = sin(coil), floatDrift = sin(drift);
    // Taut strands follow the iris. Slacker strands and their distal
    // ends respond later. The bow keeps both attachments exactly fixed.
    float drag = .105*(1.+slackness*1.7);
    vec2 delay = rebound-inertia;
    vec2 trail = inertia + delay*(.69*(1.-depth)+.24*t);
    float bowing = .18+slack*1.36;
    float bend = (strand.y + anchor.w*(t-.4))*bowing + slack*(.021*ripple+.012*floatDrift);
    float lift = (.215-.09*depth)*slack + .057*ripple + .075*strand.y + .045*dot(delay,axis);
    vec3 offset = vec3(side*bend + trail*drag, lift);
    vec3 center = mix(start,end,t) + bow*offset;
    // Use the derivative of this curved centerline, including its twist.
    // The highlight follows the local bend even when endpoints are fixed.
    float slope = anchor.w*bowing + slack*(.147*cos(coil)+.048*cos(drift));
    vec3 tangent = normalize(end-start + 3.14159*cos(t*3.14159)*offset
      + bow*vec3(side*slope + .24*drag*delay,.399*cos(coil)));
    vec3 across = normalize(cross(vec3(0.,0.,1.),tangent));
    vec3 up = cross(tangent,across);
    float width = strand.w*(.74+.75*slack)*(.94+.09*ripple+.07*floatDrift);
    width *= 1.+.95*pow(1.-t,5.)+1.35*pow(t,5.);
    float roll = phi+5.*t+slack*ripple;
    vec2 section = mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*position.xy;
    normalEye = across*section.x+up*(section.y/.66);
    world = center + width*(across*section.x+up*section.y*.66);
    float wave = exp(-92.*pow(abs(t-1.+focus+(strand.z-.78)*.38),2.))*pulse;
    // Light runs inward. Neighboring filaments carry the same impulse
    // at slightly different speeds, with dark gaps between passes.
    float head = 1.18 - 2.25*fract(time*(.27+.08*slackness)+phi*.31);
    float dist = t-head;
    float flash = exp(-155.*dist*dist)*smoothstep(.35,.98,sin(phi*5.));
    // Returning bytes light up the same bundles at staggered depths.
    float beat = .27+.12*t+.03*(1.-depth);
    float catchLight = aligned*strength*(1.-smoothstep(0.,.085,abs(spark-beat)));
    catchLight += (1.-smoothstep(0.,.1,abs(transfer-.49+.41*t+.07*(depth-.5))))*(.79+.58*ripple);
    float facing = dot(axis,cameraPosition.xy)*.22;
    float shade = clamp(.81+center.z*1.15+.13*floatDrift+facing,.42,1.);
    response = vec3(t,strand.z*shade,wave+.49*flash+.29*catchLight);
    gl_Position = projectionMatrix*modelViewMatrix*vec4(world,1.);
  }
`;
const fiberFragment = `
  varying vec3 normalEye, world, response;
  void main() {
    vec3 n = normalize(normalEye);
    vec3 light = normalize(vec3(-.54,.79,.44));
    vec3 view = normalize(cameraPosition-world);
    float key = max(0.,dot(n,light));
    float shine = pow(max(0.,dot(n,normalize(view+light))),18.);
    float under = max(0.,-dot(n,light));
    float exposure = .81+.24*dot(world.xy,light.xy);
    float tips = smoothstep(.0,.16,response.x)*(1.-smoothstep(.76,1.,response.x));
    vec3 base = vec3(.023,.105,.14)+vec3(.24,.5,.58)*key+vec3(.038,.15,.21)*under;
    base += vec3(.58,.85,.99)*shine*.57;
    float flank = smoothstep(.02,.62,abs(dot(n,view)));
    vec3 color = base*response.y*exposure*(.44+.56*flank) + vec3(.22,.95,1.)*response.z;
    float membrane = 1.-smoothstep(.88,.986,length(world.xy)*4./(4.-world.z));
    float opacity = tips*.9*membrane;
    // A fully faded tip must not write depth over the bundle behind it.
    if (opacity<.012) discard;
    gl_FragColor = vec4(color,opacity);
  }
`;

// Share one tube across all strands. Only ten numbers vary per filament.
function suspension(threads) {
  const geometry = new InstancedBufferGeometry();
  const vertices=[], indices=[];
  const steps=32, sides=6;
  for (let j=0;j<=steps;j++) {
    for (let k=0;k<sides;k++) {
      const a = 2*Math.PI*k/sides;
      vertices.push(Math.cos(a),Math.sin(a),j/steps);
      if (!j) continue;
      const n=j*sides+k, m=j*sides+(k+1)%sides;
      indices.push(n-sides,m-sides,n,n,m-sides,m);
    }
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));
  geometry.instanceCount = threads.length;
  const attribute = (name,size) => {
    const values = new InstancedBufferAttribute(new Float32Array(threads.length*size),size);
    geometry.setAttribute(name,values);
    return values;
  };
  const axis = attribute('axis',2), strand = attribute('strand',4), anchor = attribute('anchor',4);
  threads.forEach(({u,v,ox,oy,radius,curl,reach,tension,width,phase,branch},i)=>{
    axis.setXY(i,u,-v);
    strand.setXYZW(i,reach/540,curl/465,tension,width/695);
    anchor.setXYZW(i,ox*radius/540,-oy*radius/540,phase,branch);
  });
  return geometry;
}

function createLens(canvas,context,threads,field,digits) {
  const renderer = new WebGLRenderer({canvas,context,alpha:true,premultipliedAlpha:true});
  renderer.debug.onShaderError = (gl,program,vertex,fragment) => {
    throw new Error(gl.getShaderInfoLog(vertex) || gl.getShaderInfoLog(fragment) || gl.getProgramInfoLog(program));
  };
  const scene = new Scene();
  const view = new PerspectiveCamera(360*Math.atan(.25)/Math.PI,1,1,8);
  const uniforms = {
    gaze:{value:new Vector2()}, inertia:{value:new Vector2()}, time:{value:0}, aperture:{value:.25},
    rebound:{value:new Vector2()}, aim:{value:new Vector2()}, strength:{value:0}, pull:{value:0},
    focus:{value:0}, pulse:{value:0}, opening:{value:0}, closeUp:{value:0},
    symbols:{value:digits.width/64}, spark:{value:0}, cue:{value:0}, transfer:{value:0},
    relief:{value:new CanvasTexture(field)}, digits:{value:new CanvasTexture(digits)}
  };
  // Share one lightly damped mode across the bundle. Each strand weights
  // it by tension. Substeps keep the spring stable across refresh rates.
  const velocity = new Vector2();
  function follow(time) {
    const dt = time-uniforms.time.value;
    const trail = uniforms.inertia.value, rebound = uniforms.rebound.value;
    if (dt<=0 || dt>.15) {
      rebound.copy(trail);
      velocity.set(0,0);
      return;
    }
    const steps = Math.ceil(dt*180), h = dt/steps;
    for (let i=0;i<steps;i++) {
      velocity.multiplyScalar(1-13*h).addScaledVector(trail,576*h).addScaledVector(rebound,-576*h);
      rebound.addScaledVector(velocity,h);
    }
  }
  function layer(geometry,vertexShader,fragmentShader,depthWrite=false) {
    const material = new ShaderMaterial({uniforms,vertexShader,fragmentShader,
      side:DoubleSide,transparent:true,depthWrite,depthTest:depthWrite});
    material.forceSinglePass = true;
    const mesh = new Mesh(geometry,material);
    mesh.renderOrder = scene.children.length;
    scene.add(mesh);
  }
  layer(suspension(threads),fiberVertex,fiberFragment,true);
  // A black cavity behind the recessed pupil also hides the far-side fibers.
  layer(new RingGeometry(0,.56,128),frame+`
    void main() {
      gl_Position = projectionMatrix*modelViewMatrix*vec4(projectIris(position.xy,.08),1.);
    }`, 'void main() { gl_FragColor = vec4(0.,0.,0.,1.); }');
  layer(new RingGeometry(.215,.68,384,56),irisVertex,irisFragment);
  layer(new RingGeometry(0,.735,96,16),corneaVertex,corneaFragment);

  return {
    async prepare() {
      const shaders = renderer.compileAsync(scene,view);
      renderer.initTexture(uniforms.relief.value);
      renderer.initTexture(uniforms.digits.value);
      await shaders;
    },
    paint(size,x,y,time,pupil,focus,panX,panY,trailX,trailY,opening,spark,cue,transfer,aimX,aimY,strength,pull) {
      if (canvas.width !== size) renderer.setSize(size,size,false);
      // Move the view off-axis while keeping the stationary rim in register.
      const dx=.46*panX*(1-focus), dy=-.46*panY*(1-focus);
      view.position.set(dx,dy,4);
      view.setViewOffset(2,2,-dx,dy,2,2);
      uniforms.gaze.value.set(x,-y);
      uniforms.aim.value.set(aimX,-aimY).normalize();
      uniforms.strength.value = strength;
      uniforms.pull.value = pull;
      uniforms.inertia.value.set(trailX,-trailY);
      follow(time);
      uniforms.time.value = time;
      uniforms.spark.value = spark;
      uniforms.cue.value = cue;
      uniforms.transfer.value = transfer;
      uniforms.aperture.value = pupil*.00128;
      uniforms.focus.value = focus;
      uniforms.pulse.value = Math.sin(Math.PI*focus);
      uniforms.opening.value = opening;
      uniforms.closeUp.value = Math.min(1,Math.hypot(panX,panY)*(1-focus)+opening);
      renderer.render(scene,view);
    }
  };
}

// A single module worker owns the graphics context for the life of this page.
// The main thread sends poses, so preparing shaders never blocks pointer input.
let lens;
self.onmessage = async ({data}) => {
  try {
    if (lens) {
      lens.paint(...data);
      return self.postMessage('painted');
    }
    const {canvas,threads,field,digits} = data;
    const start = performance.now();
    const context = canvas.getContext('webgl2', {alpha:true, antialias:true,
      failIfMajorPerformanceCaveat:true, powerPreference:'low-power'});
    if (!context) return self.postMessage('fallback');
    const contextCost = performance.now()-start;
    canvas.addEventListener('webglcontextlost',()=>self.postMessage('fallback'),{once:true});
    lens = createLens(canvas,context,threads,field,digits);
    await lens.prepare();
    self.postMessage({ready:true,contextStart:performance.timeOrigin+start,contextCost});
  } catch (error) {
    console.warn('Using Canvas for the iris.',error);
    self.postMessage('fallback');
  }
};
