(() => {
    const createPixelBlast = (() => {
    // Adapted from React Bits Pixel Blast (David Haz), using its Bayer-dithered
    // noise field and cursor brush in a single pass for the homepage.
    const bayer2 = (x, y) => (Math.floor(x) / 2 + Math.floor(y) ** 2 * .75) % 1;
    const bayer = Array.from({ length: 64 }, (_, index) => {
        const x = index % 8;
        const y = Math.floor(index / 8);
        return ((bayer2(x / 4, y / 4) * .25 + bayer2(x / 2, y / 2)) * .25 + bayer2(x, y)).toFixed(6);
    });
    const vertex = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
    const fragment = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform vec2 uPointer;
uniform vec3 uLetter;
uniform float uTime;
uniform float uPresence;
uniform float uRadius;
uniform vec3 uColor;
out vec4 color;
const float bayer[64] = float[64](${bayer.join(",")});

float hash(vec3 p) { return fract(sin(dot(p, vec3(1., 57., 113.))) * 43758.5453); }
float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = smoothstep(0., 1., fract(p));
  float a = mix(hash(i), hash(i + vec3(1,0,0)), f.x);
  float b = mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x);
  float c = mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x);
  float d = mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x);
  return mix(mix(a,b,f.y), mix(c,d,f.y), f.z);
}

void main() {
  vec2 screen = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);
  vec2 cell = floor(screen / 3.);
  vec2 center = (cell + .5) * 3.;
  vec2 toLetter = uLetter.xy - center;
  float letterDistance = length(toLetter) / uRadius;
  float pull = uLetter.z * (1. - smoothstep(.18, .92, letterDistance));
  // Sample the cloud farther from the letter so its visible pattern contracts inward.
  vec2 advected = center - toLetter * pull * .38;
  vec2 field = floor(advected / 24.) * 24. / uSize.y;
  vec3 p = vec3(field * 4. + vec2(uTime * .045, 0.), uTime * .09);
  float cloud = noise(p) * .78 + noise(p * 2.07) * .22;
  vec2 delta = (center - uPointer) / uRadius;
  float brush = exp(-dot(delta, delta) * 2.) * uPresence;
  float stream = .5 + .5 * sin(letterDistance * 26. + uTime * 8.);
  float cluster = pull * (.45 + .55 * stream);
  float density = cloud * .57 - .20 + brush * .22 + cluster * .38;
  ivec2 index = ivec2(mod(cell, 8.));
  float coverage = smoothstep(-.035, .045, density - bayer[index.y * 8 + index.x]);
  vec2 uv = center / uSize;
  vec2 edge = smoothstep(vec2(0.), vec2(.10, .19), min(uv, 1. - uv));
  vec2 square = abs(fract(screen / 3.) - .5);
  float tile = 1. - smoothstep(.28 + cluster * .09, .5, max(square.x, square.y));
  color = vec4(uColor, coverage * tile * edge.x * edge.y * (.075 + .065 * cloud + .085 * brush + .28 * cluster));
}`;
    function createPixelBlast(canvas, brand) {
        const gl = canvas.getContext("webgl2", {
            alpha: true, antialias: false, depth: false, premultipliedAlpha: false,
            powerPreference: "low-power", failIfMajorPerformanceCaveat: true,
        });
        if (!gl)
            return;
        const program = gl.createProgram();
        const shaders = [];
        for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
            const shader = gl.createShader(type);
            if (!shader)
                break;
            shaders.push(shader);
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            gl.attachShader(program, shader);
        }
        gl.linkProgram(program);
        shaders.forEach(shader => gl.deleteShader(shader));
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            gl.deleteProgram(program);
            return;
        }
        gl.useProgram(program);
        const size = gl.getUniformLocation(program, "uSize");
        const pointer = gl.getUniformLocation(program, "uPointer");
        const time = gl.getUniformLocation(program, "uTime");
        const letter = gl.getUniformLocation(program, "uLetter");
        const presence = gl.getUniformLocation(program, "uPresence");
        const radius = gl.getUniformLocation(program, "uRadius");
        const color = gl.getUniformLocation(program, "uColor");
        gl.uniform3fv(color, (brand.match(/[\d.]+/g) ?? []).slice(0, 3).map(value => Number(value) / 255));
        return {
            draw(x, y, seconds, strength, brushRadius, anchor) {
                gl.viewport(0, 0, canvas.width, canvas.height);
                gl.uniform2f(size, canvas.width, canvas.height);
                gl.uniform2f(pointer, x, y);
                gl.uniform1f(time, seconds);
                gl.uniform1f(presence, strength);
                gl.uniform1f(radius, brushRadius);
                gl.uniform3f(letter, ...anchor);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
            },
            dispose() { gl.deleteProgram(program); },
        };
    }
        return createPixelBlast;
    })();
    const createMagneticChrome = (() => {
    // Liquid Chrome surface and reflected studio lighting adapted from React Bits,
    // Copyright (c) 2026 David Haz (MIT + Commons Clause).
    // https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md
    const vertex = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
    const fragment = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform vec2 uPointer;
uniform float uTime;
uniform float uPresence;
uniform float uRadius;
uniform int uDetail;
out vec4 color;

float lamp(vec2 p, vec2 center, vec2 size) {
  vec2 q = (p - center) / size;
  q *= q;
  return 1.0 - smoothstep(.45, 1.16, sqrt(dot(q, q)));
}

float studio(vec3 reflected) {
  vec2 p = reflected.xy / max(1.0 + reflected.z, .08);
  float radius = length(p);
  float rim = exp(-abs(radius - .79) / .085);
  return .015 + lamp(p, vec2(-.28,.38), vec2(.39,.14)) * .76
    + lamp(p, vec2(.52,.12), vec2(.09,.32)) * .58
    + lamp(p, vec2(-.18,-.56), vec2(.40,.075)) * .26
    + rim * .21 * smoothstep(-.75,.30,p.y);
}

void main() {
  vec2 screen = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);
  float unit = uSize.y * .74;
  vec2 uv = (2.0 * screen - uSize) / unit;
  vec2 offset = (screen - uPointer) / uRadius;
  float radius = length(offset);
  float magnetic = uPresence * exp(-2.0 * dot(offset, offset));
  vec2 p = uv - offset * magnetic * .32;
  p += vec2(-offset.y, offset.x) * magnetic * .18;

  vec2 rowX = vec2(1,0);
  vec2 rowY = vec2(0,1);
  float time = uTime * .23;
  for (int j = 1; j <= 5; ++j) {
    if (j > uDetail) break;
    float i = float(j);
    float a = .32 / i;
    float soften = exp(.29 - .29 * i);
    float ax = i * 2.3 * p.y + time;
    p.x += a * cos(ax);
    rowX -= a * sin(ax) * i * 2.3 * soften * rowY;
    float ay = i * 2.9 * p.x + time * .87;
    p.y += a * cos(ay);
    rowY -= a * sin(ay) * i * 2.9 * soften * rowX;
  }

  float phase = time - 1.33 * p.x - 1.05 * p.y;
  float crest = tanh(1.48 * sin(phase));
  vec2 slope = -(1.33 * rowX + 1.05 * rowY) * cos(phase) * (1.0 - crest * crest) * .60;
  slope += offset * magnetic * (.64 + .23 * sin(radius * 11.0 - uTime * 3.0));
  float steep = length(slope);
  slope *= 2.2 * tanh(steep / 2.2) / max(steep, .00001);
  vec3 normal = normalize(vec3(-slope,1));
  vec3 view = normalize(vec3(uv * .075,-1));
  float highlight = studio(reflect(view, normal));
  float facing = max(0.0, dot(normal, -view));
  float metal = .036 + .042 * (1.0 - facing) + .44 * pow(highlight, .78);
  vec2 edge = min(screen, uSize - screen) / uSize;
  float blend = smoothstep(0.0,.17,edge.x) * smoothstep(0.0,.23,edge.y);
  blend *= 1.0 - .64 * smoothstep(.67,.94,screen.y / uSize.y);
  color = vec4(vec3(mix(28.0 / 255.0, metal, blend)), 1.0);
}`;
    function createMagneticChrome(canvas) {
        const gl = canvas.getContext("webgl2", {
            alpha: false, antialias: false, depth: false,
            powerPreference: "low-power", failIfMajorPerformanceCaveat: true,
        });
        if (!gl)
            return;
        const program = gl.createProgram();
        if (!program)
            return;
        for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
            const shader = gl.createShader(type);
            if (!shader)
                break;
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            gl.attachShader(program, shader);
            gl.deleteShader(shader);
        }
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            gl.deleteProgram(program);
            return;
        }
        gl.useProgram(program);
        const size = gl.getUniformLocation(program, "uSize");
        const pointer = gl.getUniformLocation(program, "uPointer");
        const time = gl.getUniformLocation(program, "uTime");
        const presence = gl.getUniformLocation(program, "uPresence");
        const radius = gl.getUniformLocation(program, "uRadius");
        const detail = gl.getUniformLocation(program, "uDetail");
        return {
            draw(x, y, seconds, strength, brushRadius, lowDetail) {
                gl.viewport(0, 0, canvas.width, canvas.height);
                gl.uniform2f(size, canvas.width, canvas.height);
                gl.uniform2f(pointer, x, y);
                gl.uniform1f(time, seconds);
                gl.uniform1f(presence, strength);
                gl.uniform1f(radius, brushRadius);
                gl.uniform1i(detail, lowDetail ? 3 : 5);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
            },
            dispose() { gl.deleteProgram(program); },
        };
    }
        return createMagneticChrome;
    })();
    const hero = document.querySelector("[data-offline-hero]");
    if (!hero)
        return;
    const canvas = hero.querySelector("canvas");
    const word = hero.querySelector("[data-offline-wordmark]");
    if (!canvas || !word)
        return;
    const chrome = new URLSearchParams(location.search).get("hero") === "chrome";
    if (chrome)
        hero.dataset.chrome = "";
    const letters = Array.from(word.querySelectorAll("span"), element => ({
        element, x: 0, y: 0, response: 0,
    }));
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const touch = matchMedia("(hover: none), (pointer: coarse)");
    const limited = (navigator.hardwareConcurrency || 8) <= 4 ||
        (navigator.deviceMemory ?? 8) <= 4;
    let renderer;
    let metal;
    let frame = 0;
    let visible = false;
    let failed = false;
    let previous = 0;
    let lastDraw = 0;
    let slowFrames = 0;
    let slow = false;
    let elapsed = 0;
    let strength = 0;
    let inside = false;
    let x = 0, y = 0;
    let pointerX = 0, pointerY = 0;
    let width = 0, height = 0;
    let scale = 1;
    function resize() {
        const bounds = hero.getBoundingClientRect();
        width = bounds.width;
        height = bounds.height;
        for (const letter of letters) {
            if (chrome)
                letter.element.style.removeProperty("--magnetic-deformation");
            const glyph = letter.element.getBoundingClientRect();
            letter.x = glyph.left + glyph.width / 2 - bounds.left;
            letter.y = glyph.top + glyph.height / 2 - bounds.top;
        }
        scale = Math.min(touch.matches || limited || slow ? .65 : 1, 1440 / Math.max(1, width));
        if (chrome)
            scale = Math.min(scale, touch.matches || limited || slow ? .52 : .82, Math.sqrt(900000 / Math.max(1, width * height)));
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
    }
    function draw(now) {
        const gap = previous ? now - previous : 0;
        previous = now;
        frame = requestAnimationFrame(draw);
        if (!slow && gap > 0) {
            slowFrames = gap > 24 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
            if (slowFrames >= 40) {
                slow = true;
                resize();
            }
        }
        const lowDetail = limited || slow || touch.matches;
        const interval = lowDetail ? (chrome ? 41 : 32) : 15;
        if (lastDraw && now - lastDraw < interval)
            return;
        const delta = lastDraw ? Math.min(.05, (now - lastDraw) / 1000) : 0;
        lastDraw = now;
        elapsed += delta;
        const active = inside && !touch.matches;
        strength += ((active ? 1 : 0) - strength) * (1 - Math.exp(-delta * (active ? 18 : 2.65)));
        if (strength > .998)
            strength = 1;
        if (strength < .002)
            strength = 0;
        const radius = Math.min(300, Math.max(83, width * .205));
        if (chrome) {
            const easing = 1 - Math.exp(-delta * 15);
            pointerX += (x - pointerX) * easing;
            pointerY += (y - pointerY) * easing;
            metal?.draw(pointerX * scale, pointerY * scale, elapsed, strength, radius * scale, lowDetail);
            canvas.dataset.ready = "";
            for (const letter of letters) {
                const dx = (pointerX - letter.x) / radius;
                const dy = (pointerY - letter.y) / radius;
                const influence = strength * Math.exp(-2 * (dx * dx + dy * dy));
                if (influence < .002) {
                    letter.element.style.removeProperty("--magnetic-deformation");
                    continue;
                }
                letter.element.style.setProperty("--magnetic-deformation", `translate(${(4 * dx * influence).toFixed(2)}px, ${(4 * dy * influence).toFixed(2)}px) scale(${(1 + .026 * influence).toFixed(4)}, ${(1 - .025 * influence).toFixed(4)}) skewX(${(4 * dx * influence).toFixed(2)}deg)`);
            }
            return;
        }
        let letterX = 0, letterY = 0, totalInfluence = 0, peakInfluence = 0;
        for (const letter of letters) {
            const distance = Math.hypot(x - letter.x, y - letter.y) / (radius * .62);
            const influence = strength * Math.exp(-2 * distance ** 2);
            totalInfluence += influence;
            letterX += letter.x * influence;
            letterY += letter.y * influence;
            peakInfluence = Math.max(peakInfluence, influence);
            const response = Math.round(24 * influence);
            if (response === letter.response)
                continue;
            letter.response = response;
            letter.element.style.setProperty("--letter-response", `${response}%`);
        }
        const anchorX = totalInfluence > .001 ? letterX / totalInfluence : x;
        const anchorY = totalInfluence > .001 ? letterY / totalInfluence : y;
        renderer?.draw(x * scale, y * scale, elapsed, strength, radius * scale, [
            anchorX * scale, anchorY * scale, peakInfluence,
        ]);
    }
    function resetLetters() {
        for (const letter of letters) {
            letter.response = 0;
            letter.element.style.removeProperty("--letter-response");
            letter.element.style.removeProperty("--magnetic-deformation");
        }
    }
    function sync() {
        if (!visible || document.hidden || reduced.matches || failed) {
            cancelAnimationFrame(frame);
            frame = previous = lastDraw = 0;
            inside = false;
            strength = 0;
            resetLetters();
            return;
        }
        if (frame)
            return;
        if (!renderer && !metal) {
            if (chrome)
                metal = createMagneticChrome(canvas);
            else
                renderer = createPixelBlast(canvas, getComputedStyle(word).color);
            if (!renderer && !metal) {
                failed = true;
                return;
            }
        }
        resize();
        frame = requestAnimationFrame(draw);
    }
    function move(event) {
        if (event.pointerType === "touch")
            return;
        const bounds = hero.getBoundingClientRect();
        x = event.clientX - bounds.left;
        y = event.clientY - bounds.top;
        if (chrome && !inside && strength === 0) {
            pointerX = x;
            pointerY = y;
        }
        inside = true;
    }
    function leave() { inside = false; }
    function loseContext(event) {
        event.preventDefault();
        failed = true;
        delete canvas.dataset.ready;
        sync();
    }
    function restoreContext() {
        renderer = undefined;
        metal = undefined;
        failed = false;
        sync();
    }
    const intersection = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        sync();
    });
    intersection.observe(hero);
    const dimensions = new ResizeObserver(() => { if (frame)
        resize(); });
    dimensions.observe(hero);
    dimensions.observe(word);
    hero.addEventListener("pointermove", move);
    hero.addEventListener("pointerleave", leave);
    hero.addEventListener("pointercancel", leave);
    canvas.addEventListener("webglcontextlost", loseContext);
    canvas.addEventListener("webglcontextrestored", restoreContext);
    reduced.addEventListener("change", sync);
    touch.addEventListener("change", resize);
    document.addEventListener("visibilitychange", sync);
})();
