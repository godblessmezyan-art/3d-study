// Exterior texture coordinates. Origin at the top left.
varying vec3 sourceRay, windowXY;
uniform sampler2D horizon, vapor;
uniform vec3 mistTint;
uniform vec2 parallax;
uniform float time, sun, shade, ratio;
uniform int route;

vec4 layer(sampler2D tex, vec2 p) {
  return texture2D(tex,vec2(p.x,1.-p.y));
}

// The texture's soft ends disappear before its coordinates wrap.
// The nearest clouds move faster relative to the train and the observer.
vec3 cloudBank(vec3 behind, vec2 p, float width, float base, float pitch,
               float speed, float phase, float opacity) {
  float cycle = p.x / width + time*speed + phase;
  float u = fract(cycle);
  float level = base + .027*sin(2.7*floor(cycle)+phase) + .013*sin(.133*time+phase);
  float v = .5 + (p.y-level+pitch*(u-.5)) / (width*ratio*.324);
  if (v < 0. || v > 1.) return behind;
  vec4 cloud = layer(vapor,vec2(u,v));
  float fade = smoothstep(.0,.085,min(u,1.-u));
  vec3 stone = mix(cloud.rgb,vec3(dot(cloud.rgb,vec3(.30,.59,.11))),.69);
  return mix(behind,stone*mistTint*(.93+.07*shade),cloud.a*opacity*fade);
}

float ribbon(vec2 p, float x, float top, float bottom, float w) {
  float y = (p.y-top)/(bottom-top);
  float dx = (p.x-x)/w;
  if (abs(dx)>1. || y<0. || y>1.) return 0.;
  float fall = smoothstep(.0,.12,y)*(1.-smoothstep(.77,1.,y));
  float thread = sin(dx*13.3)*.8 + sin(dx*51.)*.34;
  float spray = .5+.5*sin(29.*y+thread*3.-time*5.);
  return fall*(1.-smoothstep(.22,1.,abs(dx)))*(.27+.47*spray+.22*thread);
}

vec3 animateView(vec2 p, vec3 sky) {
  float water = 0.;
  if (route == 0) return sky;
  if (route == 1) {
    water = ribbon(p,.379,.45,.71,.034)+ribbon(p,.26,.563,.72,.029);
    float light = sin(p.x*321.+sin(p.y*483.+time*.8)*5.+time*.53);
    float sea = smoothstep(.08,.195,sky.b-sky.r)*smoothstep(.44,.57,p.y);
    sky += sea*.117*smoothstep(.91,1.,light)*(.5+.5*sin(p.y*765.+time*2.1));
  } else if (route == 2) {
    water = ribbon(p,.522,.53,.63,.022);
    float lamps = smoothstep(.18,.43,sky.r-sky.b);
    sky += lamps * .084 * sin(time*1.14+sin(352.*p.x)*3.+p.y*56.);
    float curtain = sin(22.*p.x-3.*p.y+.233*time+.8*sin(6.*p.x+.19*time));
    sky += (1.-smoothstep(.01,.24,p.y)) * (.5+.5*curtain) * vec3(.004,.049,.032);
  } else {
    sky += vec3(.052,.029,.01)*smoothstep(.80,.98,sky.r)*sin(.38*time+p.x*6.);
  }
  return sky+vec3(.117,.134,.14)*water;
}

void main() {
  vec2 p = sourceRay.xy/sourceRay.z;
  vec2 screen = .5+windowXY.xy/windowXY.z;
  vec3 sky = animateView(p,layer(horizon,p).rgb);
  sky *= .965+.035*shade;
  sky = cloudBank(sky,p+parallax*.24,.51,.753,.045,.012,.31,.28);
  sky = cloudBank(sky,p+parallax*.63,.67,.833,-.066,.023,.66,.49);
  float glint = 1.-smoothstep(.0,.156,abs(screen.x + .2*screen.y -.29 + .22*parallax.x));
  sky += vec3(.042,.032,.024)*glint*(.28+.72*sun);
  gl_FragColor = vec4(sky,1.);
}
