// Five strings, five notes: C D E F G. That happens to be every note in the chorus of Jingle Bells (Pierpont, 1857), so
// anyone who plays the opening gets the rest of it, and a tree.

const STRINGS = [523.25, 587.33, 659.26, 698.46, 783.99];

/** The opening, as strings counted from 0: "Jingle bells, jingle bells, jingle all the way". */
export const OPENING = [2, 2, 2, 2, 2, 2, 2, 4, 0, 1, 2];
export const OPENING_PHRASES = [[0, 3], [3, 6], [6, 11]];

const BEAT = 0.33;
const REPLY_AFTER = 0.95;
// "Oh what fun it is to ride in a one-horse open sleigh": [string, beats]
const REPLY = [[3, 1], [3, 1], [3, 1.5], [3, 0.5], [3, 1], [2, 1], [2, 1], [2, 0.5], [2, 0.5], [4, 1], [4, 1], [3, 1], [1, 1], [0, 4]];
const CHORDS = [[174.61, 220, 261.63], [130.81, 196, 329.63], [196, 246.94, 349.23], [130.81, 261.63, 392]];

/** When each note of the reply sounds, in seconds from the last note of the opening. */
export const REPLY_TIMES = REPLY.reduce((times, [, beats]) => [...times, times.at(-1) + beats * BEAT], [REPLY_AFTER]).slice(0, -1);

/** Follows along and says how much of the opening has been played. A wrong note only costs what it breaks. */
export const createListener = () => {
    let played = [];
    let last = 0;
    return {
        hear(string, now) {
            if (now - last > 4000) played = [];
            last = now;
            played = [...played, string].slice(-OPENING.length);
            for (let length = played.length; length > 0; length--) {
                if (played.slice(-length).every((note, i) => note === OPENING[i])) return length;
            }
            return 0;
        },
        forget: () => { played = []; }
    };
};

/** Small glockenspiel bells, made on the spot. Nothing is created until the first note, which is always someone's press. */
export const createBells = () => {
    let ctx = null;
    let out = null;
    let muted = false;

    const open = () => {
        if (!ctx) {
            const Context = window.AudioContext || window.webkitAudioContext;
            if (!Context) return false;
            ctx = new Context();
            out = ctx.createGain();
            out.gain.value = 0.2;
            const room = ctx.createConvolver();
            const length = Math.floor(ctx.sampleRate * 2.2);
            const echo = ctx.createBuffer(2, length, ctx.sampleRate);
            [0, 1].forEach(side => {
                const data = echo.getChannelData(side);
                for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3.2;
            });
            room.buffer = echo;
            const wet = ctx.createGain();
            wet.gain.value = 0.22;
            const limit = ctx.createDynamicsCompressor();
            out.connect(limit);
            out.connect(room).connect(wet).connect(limit);
            limit.connect(ctx.destination);
        }
        if (ctx.state === 'suspended') ctx.resume();
        return true;
    };

    // A struck metal bar rings at these multiples of its note, the high ones dying first.
    const strike = (frequency, at, loudness = 1) => {
        [[1, 1, 1.9], [2.76, 0.3, 0.7], [5.4, 0.1, 0.25]].forEach(([ratio, level, ring]) => {
            const tone = ctx.createOscillator();
            const shape = ctx.createGain();
            tone.frequency.value = frequency * ratio;
            shape.gain.setValueAtTime(0, at);
            shape.gain.linearRampToValueAtTime(level * loudness, at + 0.004);
            shape.gain.exponentialRampToValueAtTime(0.0001, at + ring);
            tone.connect(shape).connect(out);
            tone.start(at);
            tone.stop(at + ring + 0.05);
        });
    };

    const jingle = (at, loudness) => {
        const noise = ctx.createBufferSource();
        const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.12, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 4;
        noise.buffer = buffer;
        const high = ctx.createBiquadFilter();
        high.type = 'highpass';
        high.frequency.value = 7000;
        const level = ctx.createGain();
        level.gain.value = loudness;
        noise.connect(high).connect(level).connect(out);
        noise.start(at);
    };

    return {
        pluck(string) {
            if (muted || !open()) return;
            strike(STRINGS[string], ctx.currentTime);
        },
        reply() {
            if (muted || !open()) return;
            const from = ctx.currentTime;
            REPLY.forEach(([string], i) => strike(STRINGS[string], from + REPLY_TIMES[i]));
            CHORDS.forEach((chord, bar) => [0, 2].forEach(beat => {
                if (bar === 3 && beat) return;
                chord.forEach(note => strike(note, from + REPLY_AFTER + (bar * 4 + beat) * BEAT, 0.34));
            }));
            for (let beat = 0; beat <= 16; beat++) jingle(from + REPLY_AFTER + beat * BEAT, beat % 2 ? 0.16 : 0.3);
            [1046.5, 1318.51, 1567.98, 2093].forEach((note, i) => strike(note, from + REPLY_TIMES.at(-1) + 0.12 + i * 0.11, 0.3));
        },
        setMuted(value) {
            muted = value;
            // Cuts off anything still to come, too.
            if (muted && ctx) this.close();
        },
        close() {
            ctx?.close();
            ctx = null;
        }
    };
};
