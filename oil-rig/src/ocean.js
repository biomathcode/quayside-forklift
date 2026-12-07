import * as THREE from 'three';

const sunDirection = new THREE.Vector3(-.62, .29, -.73).normalize();
const skyColor = `
  uniform vec3 uSun;
  vec3 sky(vec3 ray) {
    float h = max(ray.y, 0.);
    float halo = pow(max(dot(ray, uSun), 0.), 7.);
    vec3 color = mix(vec3(.31,.47,.51), vec3(.052,.16,.24), pow(clamp(h * 1.65, 0., 1.), .55));
    color += halo * vec3(.52,.32,.13);
    color += smoothstep(.9991, .9997, dot(ray, uSun)) * vec3(1.5, 1., .45);
    return color;
  }
`;

export function createOcean(scene, mobile) {
  const skyMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uSun: { value: sunDirection } },
    vertexShader: `
      varying vec3 vRay;
      void main() {
        vRay = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 vRay;
      ${skyColor}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.-2.*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+1.), f.x), f.y);
      }
      void main() {
        vec3 ray = normalize(vRay);
        vec3 color = sky(ray);
        vec2 plane = ray.xz / max(.09, ray.y+.20) * vec2(2.8, 5.);
        float clouds = noise(plane) * .54 + noise(plane*2.1)*.27 + noise(plane*4.5)*.14 + noise(plane*9.)*.05;
        float cover = smoothstep(.47,.74,clouds) * smoothstep(-.04, .22, ray.y);
        vec3 cloudColor = mix(vec3(.26,.39,.43), vec3(.68,.54,.39), pow(max(0.,dot(ray,uSun)),3.));
        color = mix(color, cloudColor, cover*.65);
        gl_FragColor = vec4(color, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(830, 24, 12), skyMaterial);
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -10;
  scene.add(skyDome);

  const waveFunctions = `
    uniform float uTime;
    float wave(vec2 p, vec2 d, float k, float speed, float phase) {
      return dot(p,d)*k+uTime*speed+phase + .26*sin(dot(p, vec2(.073,-.094))+phase);
    }
    const vec2 a = vec2(.91,.4146);
    const vec2 b = vec2(-.6,.8);
    const vec2 c = vec2(.196,.981);
  `;
  const waterMaterial = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSun: { value: sunDirection } },
    vertexShader: `
      varying vec3 vWorld;
      ${waveFunctions}
      void main() {
        vec3 p = position;
        float edge = 1. - smoothstep(110., 230., length(p.xz));
        p.y += (sin(wave(p.xz,a,.29,1.05,0.))*.43 + sin(wave(p.xz,b,.48,1.37,1.))*.16 +
          sin(wave(p.xz,c,.85,1.8,2.))*.11) * edge;
        vWorld = (modelMatrix * vec4(p,1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld,1.);
      }`,
    fragmentShader: `
      varying vec3 vWorld;
      ${waveFunctions}
      ${skyColor}
      void main() {
        vec2 p = vWorld.xz;
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float distanceToEye = length(cameraPosition - vWorld);
        float detail = 1. - smoothstep(35., 235., distanceToEye);
        float wa = wave(p,a,.29,1.05,0.);
        float wb = wave(p,b,.48,1.37,1.);
        float wc = wave(p,c,.85,1.8,2.);
        float wd = wave(p,vec2(-.79,.61),3.9,3.2,0.) + sin(wc)*.65;
        float we = wave(p,vec2(.68,-.73),6.3,4.1,1.) + cos(wb)*.65;
        vec2 gradient = a*cos(wa)*.125 + b*cos(wb)*.077 + c*cos(wc)*.094;
        gradient += (.075*cos(wd)*vec2(-.79,.61) + .045*cos(we)*vec2(.68,-.73))*detail;
        vec3 normal = normalize(vec3(-gradient.x,1.,-gradient.y));
        vec3 reflected = reflect(-viewDir,normal);
        float fresnel = .035 + .87*pow(1.-clamp(dot(viewDir,normal),0.,1.),4.5);
        float shine = pow(max(0.,dot(reflected,uSun)),45.);
        float crest = smoothstep(1.1,1.8,sin(wa)+.55*sin(wb)+.35*sin(wc)) *
                      smoothstep(.53,.94,sin(wd)*.6+sin(we)*.4) * detail;
        float platformShade = 1. - .40 * (1. - smoothstep(.62,1.58,length(p/vec2(21.,16.))));
        vec3 deep = mix(vec3(.014,.071,.090),vec3(.034,.16,.17),.49+.39*sin(wa)+.1*sin(wb));
        vec3 color = mix(deep, sky(reflected)*.68, fresnel) + shine*vec3(.59,.36,.14) + vec3(.17,.29,.26)*crest;
        color *= platformShade;
        float mist = 1. - exp(-distanceToEye*.0016);
        color = mix(color, sky(normalize(vec3(-viewDir.x,.035,-viewDir.z)))*.82, mist);
        gl_FragColor = vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const nearGeometry = new THREE.PlaneGeometry(460, 460, mobile ? 96 : 142, mobile ? 96 : 142);
  nearGeometry.rotateX(-Math.PI / 2);
  scene.add(new THREE.Mesh(nearGeometry, waterMaterial));
  const farGeometry = new THREE.RingGeometry(317, 1750, 40);
  farGeometry.rotateX(-Math.PI / 2);
  const horizon = new THREE.Mesh(farGeometry, waterMaterial);
  horizon.position.y = -.12;
  scene.add(horizon);

  // The far plane lies just below the animated surface and fills the corners of the grid.
  const underlay = new THREE.PlaneGeometry(680, 680);
  underlay.rotateX(-Math.PI / 2);
  const fill = new THREE.Mesh(underlay, waterMaterial);
  fill.position.y = -.8;
  scene.add(fill);

  return (time, camera) => {
    waterMaterial.uniforms.uTime.value = time;
    skyDome.position.copy(camera.position);
  };
}

export { sunDirection };
