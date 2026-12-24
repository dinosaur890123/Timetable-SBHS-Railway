import { DEVELOP, FRAGMENT, FULLSCREEN, GLOW_DOWN, GLOW_UP, VERTEX } from './shaders';

const FIVE = [0, 1, 2, 3, 4];
const GLOW_LEVELS = 4;

const link = (gl, vertex, fragment) => {
    const program = gl.createProgram();
    [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].forEach(([type, source]) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
            throw new Error(gl.getShaderInfoLog(shader) || 'Shader failed to compile');
        }
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
        throw new Error(gl.getProgramInfoLog(program) || 'Program failed to link');
    }
    const places = new Map();
    return {
        use: () => gl.useProgram(program),
        at: (name) => {
            if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
            return places.get(name);
        }
    };
};

const buildGrains = (count) => {
    const data = new Float32Array(count * 8);
    for (let i = 0; i < count; i++) {
        const kind = Math.random();
        // Most grains sit on the skin of the tube, some fill it, and a few have strayed.
        const distance = kind < 0.72 ? 0.86 + Math.random() * 0.14 : kind < 0.95 ? Math.sqrt(Math.random()) * 0.86 : 1.05 + Math.random() ** 3 * 1.5;
        data.set([Math.random(), Math.random(), distance, Math.random(), i % 5, Math.random(), Math.random(), Math.random()], i * 8);
    }
    return data;
};

/** Returns null where the device can't draw into a high-range buffer. The grains still work, without their glow. */
const createDarkroom = (gl) => {
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;

    const target = (width, height) => {
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
        [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]
            .forEach(([key, value]) => gl.texParameteri(gl.TEXTURE_2D, key, value));
        const buffer = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        return { texture, buffer, width, height };
    };
    const discard = ({ texture, buffer }) => { gl.deleteTexture(texture); gl.deleteFramebuffer(buffer); };

    const probe = target(4, 4);
    const works = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    discard(probe);
    if (!works) return null;

    const down = link(gl, FULLSCREEN, GLOW_DOWN);
    const up = link(gl, FULLSCREEN, GLOW_UP);
    const develop = link(gl, FULLSCREEN, DEVELOP);
    const nothing = gl.createVertexArray();
    let size = '';
    let scene;
    let levels = [];

    const pass = (program, to, ...textures) => {
        program.use();
        gl.bindFramebuffer(gl.FRAMEBUFFER, to?.buffer ?? null);
        gl.viewport(0, 0, to?.width ?? gl.drawingBufferWidth, to?.height ?? gl.drawingBufferHeight);
        textures.forEach((from, unit) => {
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(gl.TEXTURE_2D, from.texture);
            gl.uniform1i(program.at(`uTex${unit}`), unit);
        });
        gl.uniform2f(program.at('uTexel'), 1 / textures[0].width, 1 / textures[0].height);
    };
    const paint = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

    return {
        expose(width, height) {
            if (size !== `${width}x${height}`) {
                size = `${width}x${height}`;
                [scene, ...levels].filter(Boolean).forEach(discard);
                const part = (n, steps) => Math.max(1, Math.round(n / 2 ** steps));
                scene = target(width, height);
                levels = Array.from({ length: GLOW_LEVELS }, (_, i) => target(part(width, i + 1), part(height, i + 1)));
            }
            gl.bindFramebuffer(gl.FRAMEBUFFER, scene.buffer);
            gl.viewport(0, 0, width, height);
        },
        develop({ ink, time, glow }) {
            gl.bindVertexArray(nothing);
            gl.disable(gl.BLEND);
            const glowing = glow > 0 && ink < 1;
            if (glowing) {
                levels.forEach((level, i) => { pass(down, level, i ? levels[i - 1] : scene); paint(); });
                gl.enable(gl.BLEND);
                gl.blendFunc(gl.ONE, gl.ONE);
                for (let i = GLOW_LEVELS - 1; i > 0; i--) { pass(up, levels[i - 1], levels[i]); paint(); }
                gl.disable(gl.BLEND);
            }
            pass(develop, null, scene, levels[0]);
            gl.uniform1f(develop.at('uInk'), ink);
            gl.uniform1f(develop.at('uTime'), time % 10);
            gl.uniform1f(develop.at('uGlow'), glowing ? glow * (1 - ink) : 0);
            paint();
        }
    };
};

export const createGrainRenderer = (canvas, count) => {
    const gl = canvas.getContext('webgl2', {
        alpha: true, premultipliedAlpha: true, antialias: false, depth: false,
        powerPreference: 'low-power', failIfMajorPerformanceCaveat: true
    });
    if (!gl) return null;

    let program;
    let grains;
    let darkroom;
    const init = () => {
        program = link(gl, VERTEX, FRAGMENT);
        grains = gl.createVertexArray();
        gl.bindVertexArray(grains);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, buildGrains(count), gl.STATIC_DRAW);
        [0, 1].forEach(index => {
            gl.enableVertexAttribArray(index);
            gl.vertexAttribPointer(index, 4, gl.FLOAT, false, 32, index * 16);
        });
        darkroom = createDarkroom(gl);
    };
    init();

    return {
        restore: init,
        destroy: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
        draw(frame) {
            if (gl.isContextLost()) return;
            if (darkroom) {
                darkroom.expose(canvas.width, canvas.height);
            } else {
                gl.viewport(0, 0, canvas.width, canvas.height);
            }
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);

            program.use();
            gl.bindVertexArray(grains);
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            const f1 = (name, value) => gl.uniform1f(program.at(name), value);
            const v2 = (name, value) => gl.uniform2fv(program.at(name), value);
            const v3 = (name, value) => gl.uniform3fv(program.at(name), value);
            const v4 = (name, value) => gl.uniform4fv(program.at(name), value);
            const { rest, dial, colours } = frame;
            v2('uView', [frame.width, frame.height]);
            f1('uDpr', frame.dpr);
            f1('uTime', frame.time);
            f1('uFlow', frame.flow);
            f1('uT', frame.t);
            f1('uGather', frame.gather);
            f1('uInk', frame.ink);
            // Light adds up on dark ground and ink covers on paper. One blend function does both.
            f1('uCover', darkroom ? frame.ink : 1);
            f1('uBreath', frame.breath);
            v4('uA0', rest.place); v2('uA1', rest.bend); v4('uGA', rest.pivot); v4('uPoseA', rest.pose);
            v4('uB0', dial.place); v2('uB1', dial.bend); v4('uGB', dial.pivot); v4('uPoseB', dial.pose);
            v4('uState', frame.state);
            v4('uPtr', frame.pointer);
            v4('uWave', frame.waves);
            v4('uWords', frame.words);
            v3('uNeutral', colours.neutral); v3('uLit', colours.lit); v3('uLitHigh', colours.litHigh);
            v3('uFairy', colours.fairy);
            f1('uFairyOn', frame.fairy);
            gl.drawArrays(gl.POINTS, 0, Math.floor(count * frame.share));

            darkroom?.develop(frame);
        }
    };
};

/** Without WebGL2 the ring is five plain strokes. It says the same thing, and nothing moves. */
export const createPlainRenderer = (canvas) => {
    const ctx = canvas.getContext('2d');
    const css = (rgb, alpha) => `rgb(${rgb.map(v => Math.round(v * 255)).join(' ')} / ${alpha})`;
    return {
        plain: true,
        restore: () => {},
        destroy: () => {},
        draw({ width, height, dpr, t, rest, dial, state, colours, ink, words }) {
            const pose = t > 0.5 ? dial : rest;
            const strength = pose.pose[2] * (ink > 0.5 ? 0.3 : 0.24);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, width, height);
            ctx.lineCap = 'round';
            const [px, py, tiltX, tiltY] = pose.pivot;
            ctx.save();
            ctx.translate(px, py);
            ctx.scale(Math.cos(tiltY), Math.cos(tiltX));
            ctx.translate(-px, -py);
            FIVE.forEach(i => {
                const [x, y, L, r] = pose.place.subarray(i * 4, i * 4 + 4);
                const [phi, k] = pose.bend.subarray(i * 2, i * 2 + 2);
                const [lit, elapsed, level] = state.subarray(i * 4, i * 4 + 4);
                const R = 1 / k;
                const [cx, cy] = [x - Math.sin(phi) * R, y + Math.cos(phi) * R];
                const stroke = (end, colour) => {
                    const from = phi - Math.PI / 2 - L * k;
                    ctx.strokeStyle = colour;
                    ctx.lineWidth = r * 2;
                    ctx.beginPath();
                    ctx.arc(cx, cy, R, from, from + 2 * L * k * Math.min(1, end));
                    ctx.stroke();
                };
                stroke(1, css(colours.neutral, strength * level));
                if (lit > 0.02 && elapsed > 0) stroke(elapsed, css(colours.lit, Math.min(1, strength * 3) * lit));
            });
            ctx.restore();
            if (pose === rest) ctx.clearRect(words[0], words[1], words[2] - words[0], words[3] - words[1]);
        }
    };
};
