// The folded panels of the LinkedIn banner, lit by one lamp.
//
// The page draws the same panels in CSS (.facets), so nothing is lost where WebGL is missing.
// Here a shader redraws them with light and shadow: the lamp follows the pointer, the panels
// slide apart when you leave the first screen, and close around the contact details.

const SLOPE = 0.606; // 240 across for every 396 down, as in the banner
const REST = { x: 0.5, y: 0.43 }; // where the lamp hangs when nobody moves it

// From the middle outwards. foot: where the edge meets the floor, out: how far the panel slides
// when it opens (both as a share of the width), tilt: how it is folded towards the lamp.
const PANELS = [
  { foot: 0.362, out: 0.2, tone: [21, 21, 23], tilt: 0.34 },
  { foot: 0.274, out: 0.15, tone: [11, 11, 13], tilt: -0.42 },
  { foot: 0.198, out: 0.09, tone: [34, 34, 37], tilt: 0.3 },
  { foot: 0.105, out: 0.04, tone: [50, 50, 53], tilt: -0.3 },
];

const VERTEX = "attribute vec2 at; void main() { gl_Position = vec4(at, 0., 1.); }";

const FRAGMENT = `
precision highp float;
uniform vec2 size;    // of the section, in CSS pixels
uniform float ratio;  // device pixels in one CSS pixel
uniform vec2 lamp;    // in CSS pixels, from the top left
uniform float power;  // 0 off, 1 on
uniform float open;   // 0 closed, 1 slid apart
uniform vec4 panel[4]; // foot, out, tilt, how wide the shadow falls
uniform vec3 tone[4];

const float SLOPE = ${SLOPE};
const vec3 LIT = vec3(.322, .318, .331);
const vec3 FLOOR = vec3(.102, .098, .106);

float grain(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x / ratio, size.y - gl_FragCoord.y / ratio);

  // How far this point is from the lamp, in the ellipse of the banner.
  vec2 reach = max(vec2(.48, .78) * size, vec2(330., 420.));
  float far = length((p - lamp) / reach);
  vec3 colour = mix(FLOOR, LIT, exp(-far * far * 3.6));

  // The right half is the left half in a mirror.
  bool mirrored = p.x > size.x * .5;
  vec2 q = mirrored ? vec2(size.x - p.x, p.y) : p;
  vec2 l = mirrored ? vec2(size.x - lamp.x, lamp.y) : lamp;

  float lean = inversesqrt(1. + SLOPE * SLOPE);
  vec2 across = vec2(lean, -SLOPE * lean); // out of the panel, towards the middle
  float glow = exp(-far * far * 1.15);
  float high = size.y * .62; // how far the lamp hangs in front of the wall
  float shade = 0.;
  float rim = 0.;

  for (int i = 0; i < 4; i++) {
    float edge = panel[i].x * size.x - SLOPE * (size.y - q.y) - open * panel[i].y * size.x;
    float past = (q.x - edge) * lean; // below 0 on the panel, above 0 next to it
    float soft = clamp(.5 - past * ratio, 0., 1.);

    // Each panel is folded the other way, so they catch the light in turn.
    vec3 facing = normalize(vec3(across * panel[i].z, 1.));
    vec3 toLamp = normalize(vec3(l - q, high));
    float turned = max(dot(facing, toLamp), 0.);
    float sheen = pow(max(dot(facing, normalize(toLamp + vec3(0., 0., 1.))), 0.), 34.);
    vec3 face = tone[i] * (.62 + .78 * turned * (.45 + .9 * glow)) + vec3(.061, .061, .064) * sheen * glow;

    // A panel hides the light from what lies behind it.
    float shift = dot(across, q - l) / high * panel[i].w;
    float pen = 10. + abs(shift) * .55;
    float thrown = smoothstep(shift + pen, shift - pen, past) * .5;
    float nook = exp(-max(past, 0.) / (panel[i].w * .42)) * .34;
    float dark = past > 0. ? max(thrown, nook) : 0.;

    // The cut edge of the panel shines where it faces the lamp.
    float line = smoothstep(1.4, 0., abs(past + .7));
    float looks = max(dot(across, normalize(l - q)), 0.);

    colour = mix(colour * (1. - dark), face, soft);
    rim = mix(rim * (1. - dark), 0., soft) + line * soft * looks * (.05 + .3 * glow);
  }

  colour += rim * vec3(.71, .71, .74);
  colour *= mix(.0, 1., power);
  colour += (grain(floor(p * 1.5) + 3.) - .5) * .011;   // a dull, slightly rough surface
  colour += (grain(gl_FragCoord.xy) - .5) / 255.;       // and no bands in the dark greys
  gl_FragColor = vec4(colour, 1.);
}`;

function program(gl) {
  const made = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
  }
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) {
    throw new Error(gl.getAttachedShaders(made).map((s) => gl.getShaderInfoLog(s)).join("\n") || gl.getProgramInfoLog(made));
  }
  return made;
}

let weak = false; // this device could not keep up, so it gets the CSS version

const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const easeOut = (t) => 1 - (1 - clamp(t)) ** 4;

/**
 * @param section the element with the .facets in it
 * @param arrives true: the panels close as the section comes in, and there is no opening scene
 * @param still true: a picture that does not move, for people who asked for less motion
 * @param onLight called with the lamp's position in the section, in pixels
 */
export function panels(section, { arrives = false, still = false, onLight = () => {} } = {}) {
  const holder = section.querySelector(".facets");
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: "low-power",
    failIfMajorPerformanceCaveat: true, // no graphics chip: the CSS version is the better one then
  });
  if (!gl) {
    section.classList.add("lampless");
    return;
  }

  let uniforms;
  function prepare() {
    const used = program(gl);
    gl.useProgram(used);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(used, "at");
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    uniforms = Object.fromEntries(
      ["size", "ratio", "lamp", "power", "open", "panel", "tone"].map((name) => [name, gl.getUniformLocation(used, name)]),
    );
    gl.uniform3fv(uniforms.tone, PANELS.flatMap((panel) => panel.tone.map((part) => part / 255)));
  }

  try {
    prepare();
  } catch (error) {
    console.warn("The panels stay as they are in CSS:", error.message);
    section.classList.add("lampless");
    return;
  }

  // The opening scene is only for the first moment. Whoever already sees the banner keeps the light.
  const opens = !arrives && !still && Number(getComputedStyle(holder).opacity) < 0.05;
  const SCENE = 2; // seconds

  let width = 1;
  let height = 1;
  let ratio = 1;
  let detail = 1; // less than 1 on a device that cannot keep up
  let slow = 0; // how many frames in a row came late
  let visible = true;
  let frame = 0;
  let last = 0;
  let began = 0; // when the opening scene started
  const lamp = opens ? { x: -0.12, y: 0.5 } : { ...REST };
  const target = { ...REST };

  function measure() {
    const box = section.getBoundingClientRect();
    width = Math.max(1, box.width);
    height = Math.max(1, box.height);
    // Sharp edges on a phone, without asking a 4K screen for eight million points.
    ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.6e6 / (width * height))) * detail;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uniforms.size, width, height);
    gl.uniform1f(uniforms.ratio, ratio);
    const deep = Math.min(width, height * 1.6) / 1440;
    gl.uniform4fv(uniforms.panel, PANELS.flatMap(({ foot, out, tilt }) => [foot, out, tilt, 26 + 60 * deep]));
  }

  /** How far the panels are apart because of the scroll position. */
  function apart() {
    if (still) return 0;
    const { top } = section.getBoundingClientRect();
    return arrives ? 1 - clamp((innerHeight - top) / Math.min(height, innerHeight)) : clamp(-top / height);
  }

  function draw(now) {
    const elapsed = Math.min((now - last) / 1000, 0.05);
    slow = now - last > 60 ? slow + 1 : 0;
    last = now;
    if (slow >= 4) {
      // First with fewer points, and if that does not help either, without WebGL.
      slow = 0;
      weak = detail < 1;
      detail = 0.6;
      measure();
    }
    if (weak) {
      frame = 0;
      canvas.remove();
      return;
    }
    const age = (now - began) / 1000;
    const scene = opens ? easeOut(age / SCENE) : 1;

    const pull = 1 - Math.exp(-elapsed * (opens && age < SCENE ? 2.8 : 6));
    lamp.x += (target.x - lamp.x) * pull;
    lamp.y += (target.y - lamp.y) * pull;

    gl.uniform2f(uniforms.lamp, lamp.x * width, lamp.y * height);
    gl.uniform1f(uniforms.power, opens ? clamp(age / 1.1) ** 0.7 : 1);
    gl.uniform1f(uniforms.open, apart() + (1 - scene) * 1.6);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    onLight(lamp.x * width, lamp.y * height);

    const settled = Math.abs(target.x - lamp.x) + Math.abs(target.y - lamp.y) < 0.0008;
    frame = visible && !(settled && scene >= 1) ? requestAnimationFrame(draw) : 0;
  }

  function wake() {
    if (frame || !visible || weak) return;
    last = performance.now();
    frame = requestAnimationFrame(draw);
  }

  const follow = (x, y) => {
    const box = section.getBoundingClientRect();
    // The lamp stays near the text, or the name would be left in the dark.
    target.x = REST.x + ((x - box.left) / box.width - REST.x) * 0.78;
    target.y = REST.y + ((y - box.top) / box.height - REST.y) * 0.7;
    wake();
  };
  const leave = () => {
    Object.assign(target, REST);
    wake();
  };
  if (!still) {
    section.addEventListener("pointermove", (event) => event.pointerType !== "touch" && follow(event.clientX, event.clientY));
    section.addEventListener("pointerleave", (event) => event.pointerType !== "touch" && leave());
    section.addEventListener("touchmove", ({ touches: [touch] }) => follow(touch.clientX, touch.clientY), { passive: true });
    section.addEventListener("touchend", leave, { passive: true });
    addEventListener("scroll", wake, { passive: true });
  }

  new ResizeObserver(() => {
    measure();
    wake();
  }).observe(section);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    wake();
  }).observe(section);

  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    cancelAnimationFrame(frame);
    frame = 0;
    canvas.hidden = true;
  });
  canvas.addEventListener("webglcontextrestored", () => {
    prepare();
    measure();
    canvas.hidden = false;
    wake();
  });

  measure();
  began = last = performance.now();
  holder.append(canvas);
  section.classList.add("lamp");
  draw(last);
}
