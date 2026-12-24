import { BLOOM_DOWN, BLOOM_UP, COMPOSITE, FRAGMENT, FULLSCREEN, HISTORY, SNOW_VERTEX, TEXT_VERTEX, VERTEX } from './shaders';
import { ease, FIVE, mix } from './maths';

const compile = (gl, type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        throw new Error(gl.getShaderInfoLog(shader) || 'Shader failed to compile');
    }
    return shader;
};

const buildParticles = (count) => {
    const data = new Float32Array(count * 8);
    for (let i = 0; i < count; i++) {
        const kind = Math.random();
        const distance = kind < 0.72 ? 0.86 + Math.random() * 0.14 : kind < 0.95 ? Math.sqrt(Math.random()) * 0.86 : 1.05 + Math.random() ** 3 * 1.5;
        const strand = kind < 0.6 ? Math.floor(Math.random() * 26) / 26 + Math.random() * 0.012 : Math.random();
        data.set([Math.random(), strand, distance, Math.random(), i % 5, Math.random(), Math.random(), Math.random()], i * 8);
    }
    return data;
};

const link = (gl, vertex, fragment) => {
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertex));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
        throw new Error(gl.getProgramInfoLog(program) || 'Program failed to link');
    }
    const cache = new Map();
    return {
        use: () => gl.useProgram(program),
        at: (name) => {
            if (!cache.has(name)) cache.set(name, gl.getUniformLocation(program, name));
            return cache.get(name);
        }
    };
};

const BLOOM_LEVELS = 5;

/**
 * The finish: the particles are drawn as light into a high-range buffer, that light is spread into a soft glow, and the
 * two are developed together like film. Returns null where the device can't render to such a buffer.
 */
const createDarkroom = (gl) => {
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;

    const target = (width, height) => {
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const buffer = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        return { texture, buffer, width, height, complete };
    };
    const discard = ({ texture, buffer }) => { gl.deleteTexture(texture); gl.deleteFramebuffer(buffer); };

    const probe = target(4, 4);
    discard(probe);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!probe.complete) return null;

    const history = link(gl, FULLSCREEN, HISTORY);
    const down = link(gl, FULLSCREEN, BLOOM_DOWN);
    const up = link(gl, FULLSCREEN, BLOOM_UP);
    const composite = link(gl, FULLSCREEN, COMPOSITE);
    const nothing = gl.createVertexArray();
    let size = '';
    let scene;
    let trails = [];
    let levels = [];

    const resize = (width, height) => {
        if (size === `${width}x${height}`) return;
        size = `${width}x${height}`;
        [scene, ...trails, ...levels].filter(Boolean).forEach(discard);
        const half = (n, steps) => Math.max(1, Math.round(n / 2 ** steps));
        scene = target(width, height);
        trails = [0, 1].map(() => target(half(width, 1), half(height, 1)));
        levels = Array.from({ length: BLOOM_LEVELS }, (_, i) => target(half(width, i + 2), half(height, i + 2)));
    };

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
            resize(width, height);
            gl.bindFramebuffer(gl.FRAMEBUFFER, scene.buffer);
            gl.viewport(0, 0, width, height);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
        },
        develop({ ground, paper, time, light }) {
            gl.bindVertexArray(nothing);
            gl.disable(gl.BLEND);
            const glowing = light.bloom > 0 && paper < 1;
            if (glowing) {
                trails.reverse();
                pass(history, trails[0], scene, trails[1]);
                gl.uniform1f(history.at('uKeep'), light.keep);
                paint();
                levels.forEach((level, i) => {
                    pass(down, level, i ? levels[i - 1] : trails[0]);
                    paint();
                });
                gl.enable(gl.BLEND);
                gl.blendFunc(gl.ONE, gl.ONE);
                for (let i = BLOOM_LEVELS - 1; i > 0; i--) {
                    pass(up, levels[i - 1], levels[i]);
                    paint();
                }
                gl.disable(gl.BLEND);
            }
            pass(composite, null, scene, levels[0], trails[0]);
            gl.uniform3fv(composite.at('uGround'), ground);
            gl.uniform1f(composite.at('uPaper'), paper);
            gl.uniform1f(composite.at('uTime'), time % 10);
            gl.uniform1f(composite.at('uBloom'), glowing ? light.bloom * (1 - paper) : 0);
            gl.uniform1f(composite.at('uTrail'), glowing ? light.trail * (1 - paper) : 0);
            paint();
        }
    };
};

export const createGlRenderer = (canvas, count) => {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) return null;

    let program;
    let particles;
    let textProgram;
    let snowProgram;
    let text;
    let words = new Float32Array(0);
    let darkroom;
    const init = () => {
        program = link(gl, VERTEX, FRAGMENT);
        particles = gl.createVertexArray();
        gl.bindVertexArray(particles);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, buildParticles(count), gl.STATIC_DRAW);
        [0, 1].forEach(index => {
            gl.enableVertexAttribArray(index);
            gl.vertexAttribPointer(index, 4, gl.FLOAT, false, 32, index * 16);
        });
        snowProgram = link(gl, SNOW_VERTEX, FRAGMENT);
        textProgram = link(gl, TEXT_VERTEX, FRAGMENT);
        text = { array: gl.createVertexArray(), buffer: gl.createBuffer() };
        gl.bindVertexArray(text.array);
        gl.bindBuffer(gl.ARRAY_BUFFER, text.buffer);
        gl.bufferData(gl.ARRAY_BUFFER, words, gl.DYNAMIC_DRAW);
        [0, 1].forEach(index => {
            gl.enableVertexAttribArray(index);
            gl.vertexAttribPointer(index, 4, gl.FLOAT, false, 32, index * 16);
        });
        try {
            darkroom = createDarkroom(gl);
        } catch (error) {
            console.warn('Landing page is drawing without its glow:', error);
            darkroom = null;
        }
    };
    init();

    return {
        restore: init,
        destroy: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
        setWords(dots) {
            words = dots;
            gl.bindBuffer(gl.ARRAY_BUFFER, text.buffer);
            gl.bufferData(gl.ARRAY_BUFFER, words, gl.DYNAMIC_DRAW);
        },
        draw(frame) {
            if (gl.isContextLost()) return;
            const { width, height, dpr, ground } = frame;
            if (darkroom) {
                darkroom.expose(canvas.width, canvas.height);
            } else {
                gl.viewport(0, 0, canvas.width, canvas.height);
                gl.clearColor(ground[0], ground[1], ground[2], 1);
                gl.clear(gl.COLOR_BUFFER_BIT);
            }

            program.use();
            gl.bindVertexArray(particles);
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            const f1 = (name, value) => gl.uniform1f(program.at(name), value);
            const v4 = (name, value) => gl.uniform4fv(program.at(name), value);
            gl.uniform2f(program.at('uView'), width, height);
            f1('uDpr', dpr);
            f1('uTime', frame.time);
            f1('uFlow', frame.flow);
            f1('uT', frame.t);
            f1('uIntro', frame.intro);
            f1('uSeen', frame.seen);
            f1('uPaper', frame.paper);
            f1('uCover', frame.paper);
            f1('uGrain', frame.grain);
            v4('uA0', frame.from.place); v4('uA1', frame.from.bend);
            v4('uB0', frame.to.place); v4('uB1', frame.to.bend);
            gl.uniform3fv(program.at('uGA'), frame.from.pivot);
            gl.uniform3fv(program.at('uGB'), frame.to.pivot);
            gl.uniform2fv(program.at('uTilt'), frame.tilt);
            v4('uState', frame.state);
            gl.uniform2fv(program.at('uVib'), frame.vibration);
            gl.uniform1fv(program.at('uBead'), frame.beads);
            v4('uPtr', frame.pointers);
            v4('uWave', frame.waves);
            const { tree } = frame;
            f1('uTree', tree.up);
            v4('uTreeBox', tree.box);
            gl.uniform2f(program.at('uTreeLight'), tree.beat, tree.star);
            gl.drawArrays(gl.POINTS, 0, Math.floor(count * frame.share));

            if (tree.snow > 0) {
                snowProgram.use();
                gl.uniform2f(snowProgram.at('uView'), width, height);
                gl.uniform1f(snowProgram.at('uDpr'), dpr);
                gl.uniform1f(snowProgram.at('uTime'), frame.time);
                gl.uniform1f(snowProgram.at('uSnow'), tree.snow);
                gl.uniform1f(snowProgram.at('uCover'), 0);
                gl.uniform4fv(snowProgram.at('uPtr'), frame.pointers);
                gl.drawArrays(gl.POINTS, 0, Math.floor(Math.min(count, 5200, width * height / 230) * frame.share));
            }

            const { type } = frame;
            if (type && words.length) {
                textProgram.use();
                gl.bindVertexArray(text.array);
                gl.uniform2f(textProgram.at('uView'), width, height);
                gl.uniform2fv(textProgram.at('uSwing'), type.swing);
                const t1 = (name, value) => gl.uniform1f(textProgram.at(name), value);
                t1('uDpr', dpr);
                t1('uTime', frame.time);
                t1('uIntro', type.t);
                t1('uSeen', type.seen);
                t1('uShift', type.shift);
                t1('uCover', frame.paper);
                gl.drawArrays(gl.POINTS, 0, words.length / 8);
            }

            darkroom?.develop(frame);
        }
    };
};

/** Without WebGL2 the same five shapes are drawn as plain strokes. */
export const createFlatRenderer = (canvas) => {
    const ctx = canvas.getContext('2d');
    const colour = (rgb, alpha) => `rgb(${rgb.map(v => Math.round(v * 255)).join(' ')} / ${alpha})`;
    return {
        restore: () => {},
        destroy: () => {},
        setWords: () => {},
        draw({ width, height, dpr, ground, t, from, to, state, beads, paper, tree }) {
            const e = ease(t);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.globalAlpha = 1;
            ctx.fillStyle = colour(ground, 1);
            ctx.fillRect(0, 0, width, height);
            if (tree.up > 0) {
                const [middle, top, tall, half] = tree.box;
                ctx.globalAlpha = tree.up;
                FIVE.forEach(i => {
                    ctx.fillStyle = colour([0.957, 0.922, 0.855], 0.3 + i * 0.09);
                    ctx.beginPath();
                    ctx.moveTo(middle, top + (0.05 + i * 0.168) * tall);
                    [-1, 1].forEach(side => ctx.lineTo(middle + side * (0.2 + 0.2 * i) * half, top + (0.31 + i * 0.168) * tall));
                    ctx.fill();
                });
                ctx.fillStyle = colour([0.118, 0.561, 0.882], tree.star);
                ctx.beginPath();
                ctx.arc(middle, top, half * 0.07, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = 1 - tree.up;
            ctx.lineCap = 'round';
            const neutral = paper > 0.5 ? [0.094, 0.094, 0.106] : [0.957, 0.922, 0.855];
            FIVE.forEach(i => {
                const [x, y, L, r] = [0, 1, 2, 3].map(n => mix(from.place[i * 4 + n], to.place[i * 4 + n], e));
                const [phi, k, , bead] = [0, 1, 2, 3].map(n => mix(from.bend[i * 4 + n], to.bend[i * 4 + n], e));
                const [lit, elapsed, level, gone] = [0, 1, 2, 3].map(n => state[i * 4 + n]);
                const at = (s) => {
                    const px = Math.abs(k) < 1e-6 ? s : Math.sin(k * s) / k;
                    const py = Math.abs(k) < 1e-6 ? 0 : (1 - Math.cos(k * s)) / k;
                    return [x + px * Math.cos(phi) - py * Math.sin(phi), y + px * Math.sin(phi) + py * Math.cos(phi)];
                };
                const stroke = (a, b, rgb, alpha) => {
                    ctx.strokeStyle = colour(rgb, alpha * (1 - gone * 0.85));
                    ctx.lineWidth = Math.max(1, r * 2);
                    ctx.beginPath();
                    for (let n = 0; n <= 24; n++) ctx.lineTo(...at(mix(a, b, n / 24)));
                    ctx.stroke();
                };
                const blue = [0.118, 0.561, 0.882];
                if (bead > 0.5) {
                    for (let n = 0; n < 15; n++) {
                        const s = ((n + 0.5) / 7.5 - 1) * (L + r);
                        stroke(s, s + 0.01, beads[i * 15 + n] > 0.5 ? blue : neutral, beads[i * 15 + n] > 0.5 ? 1 : 0.4 * level);
                    }
                    return;
                }
                stroke(-L, L, neutral, mix(0.55 * level, 0.96, paper));
                if (lit > 0.05) stroke(-L, mix(-L, L, elapsed), blue, lit);
            });
        }
    };
};
