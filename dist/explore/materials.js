import * as T from "../vendor/three.module.js";

// Keep detail maps in their own colour space. They modulate the locally
// coloured vector tiles, instead of replacing their road/land boundaries.
export function surface(url, srgb = false) {
  const t = new T.TextureLoader().load(
    new URL("./media/" + url, import.meta.url).href,
  );
  t.wrapS = t.wrapT = T.RepeatWrapping;
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export function streetMaterial(tex, shared, cell) {
  const material = new T.MeshLambertMaterial({ map: tex });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      road: { value: shared.asphalt },
      turf: { value: shared.grass },
      grit: { value: shared.stone },
      groundSize: { value: cell.size },
      groundOrigin: { value: new T.Vector2(cell.x, cell.z) },
    });
    shader.fragmentShader =
      "uniform sampler2D road,turf,grit; uniform float groundSize;uniform vec2 groundOrigin;\n" +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
 #include <map_fragment>
 vec2 pos=groundOrigin+groundSize*vMapUv;
 vec3 colour=diffuseColor.rgb;
 float asphalt=1.-smoothstep(.15,.26,colour.r+abs(colour.g-colour.r)*7.);
 float lawn=smoothstep(.009,.058,colour.g-colour.b)*(1.-smoothstep(.02,.085,colour.r-colour.g));
 vec3 t=texture2D(road,pos/5.6).rgb;
 vec3 t2=texture2D(road,mat2(.8,.6,-.6,.8)*pos/13.).rgb;
 vec3 asphaltDetail=clamp(mix(t,t2,.34)*3.25-.14,.22,1.9);
 vec3 grassDetail=texture2D(turf,pos/8.).rgb*2.9;
 vec3 paving=texture2D(grit,pos/4.).rgb*1.52;
 vec2 slab=abs(fract(pos*.92)-.5);
 float seam=smoothstep(.473,.497,max(slab.x,slab.y))*(1.-smoothstep(.02,.18,length(fwidth(pos))));
 paving*=vec3(1.-seam*.24);
 diffuseColor.rgb*=mix(mix(paving,grassDetail*vec3(.79,1.06,.87),lawn),asphaltDetail,asphalt);
 `,
      );
  };
  return material;
}
export function masonry(map, stone) {
  const m = new T.MeshLambertMaterial({
    map,
    side: T.DoubleSide,
    vertexColors: true,
  });
  m.userData.illumination = { value: 0 };
  m.onBeforeCompile = (s) => {
    s.uniforms.illumination = m.userData.illumination;
    s.uniforms.plaster = { value: stone };
    s.fragmentShader =
      "uniform float illumination;uniform sampler2D plaster;\n" +
      s.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
 #include <map_fragment>
 vec2 uv=fract(vMapUv);
 vec2 pane=floor(vMapUv);
 float id=fract(52.982*fract(dot(pane,vec2(.06711,.005837))));
 float shade=1.-.24*smoothstep(.71,1.,uv.y);
 vec3 raw=texture2D(map,vMapUv).rgb;
 float windowPane=step(raw.r+.012,raw.b);
 diffuseColor.rgb=mix(diffuseColor.rgb,raw,windowPane);
 vec3 stucco=texture2D(plaster,vMapUv*vec2(.47,.39)).rgb;
 diffuseColor.rgb*=mix(vec3(.77)+.39*stucco,vec3(.52+id*.83),windowPane)*shade;
 diffuseColor.rgb*=.72+.28*smoothstep(.05,.46,vMapUv.y);
 float awning=1.-smoothstep(.0,.13,abs(uv.y-.89));
 diffuseColor.rgb*=1.-.15*awning;
 `,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `
 #include <emissivemap_fragment>
 float lit=step(.61,id)*windowPane*illumination;
 totalEmissiveRadiance+=vec3(.87,.49,.19)*lit*(.35+.64*uv.y);
 `,
        );
  };
  return m;
}
// A small canopy atlas generated from twigs and leaf clusters. Crossed
// cutouts preserve an irregular silhouette from both ground and air.
export function foliage(texture) {
  const leaves = texture(512, 512, (c) => {
    let seed = 1234567;
    const rand = () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    function branch(x, y, angle, length, level) {
      const u = x + Math.sin(angle) * length,
        v = y - Math.cos(angle) * length;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(u, v);
      c.lineWidth = level * 1.1;
      c.strokeStyle = "#5e5946";
      c.stroke();
      if (level > 1) {
        for (let j = -1; j < 2; j++)
          branch(
            u,
            v,
            angle + j * 0.67 + rand() * 0.58 - 0.29,
            length * (0.55 + rand() * 0.24),
            level - 1,
          );
      } else {
        const light = 105 + rand() * 74 + (360 - v) * 0.18;
        for (let j = 0; j < 90; j++) {
          const theta = rand() * 6.283,
            r = rand() ** 0.65 * 34;
          const col = Math.min(255, Math.round(light + rand() * 75 - 38));
          c.fillStyle =
            "rgb(" + col + "," + col + "," + Math.round(0.8 * col) + ")";
          c.beginPath();
          c.ellipse(
            u + r * Math.sin(theta),
            v + r * Math.cos(theta),
            1.2 + rand() * 3,
            2.4 + rand() * 4,
            theta,
            0,
            Math.PI * 2,
          );
          c.fill();
        }
      }
    }
    for (const a of [-1.22, -0.88, -0.32, 0.19, 0.81, 1.23])
      branch(256, 351, a, 72 + rand() * 18, 5);
  });
  const vertices = [],
    uv = [];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 4;
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      vertices.push(Math.cos(a) * x, y, Math.sin(a) * x);
      uv.push(0.5 + 0.5 * x, 0.5 + 0.5 * y);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return {
    branches: geo,
    canopy: new T.MeshLambertMaterial({
      map: leaves,
      alphaTest: 0.39,
      side: T.DoubleSide,
    }),
  };
}
