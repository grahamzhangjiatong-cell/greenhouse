import * as THREE from 'three';
import { AudioEngine } from './audio';
import { VisualEngine } from './visuals';
import { GrowthEngine } from './growth';
import { ParticleEngine } from './particles';
import { gsap } from 'gsap';

const container = document.querySelector('#app') as HTMLElement;
const narrativeText = document.querySelector('#narrative-text') as HTMLElement;
const overlay = document.querySelector('#overlay') as HTMLElement;
const hint = document.querySelector('#hint') as HTMLElement;

const visual = new VisualEngine(container);
const audio = new AudioEngine();
const growth = new GrowthEngine(visual.getScene());
const particles = new ParticleEngine(visual.getScene());

const Raycaster = new THREE.Raycaster();
const Mouse = new THREE.Vector2();

const MAX_PLANTS = 30;
const activePlants: THREE.Group[] = [];

let clickCount = 0;
let currentQuoteIndex = 0;
const FINALE_THRESHOLD = 20;
let finaleTriggered = false;

// INTERACTION TRACKING
let lastInteractionTime = performance.now();
const IDLE_LIMIT = 10000; // 10 seconds
const current3DPos = new THREE.Vector3();
let cursorVisible = false;
let narrativeTimeout: ReturnType<typeof setTimeout> | null = null;

const quotes = [
    "在这个荒原里，你是唯一的生机",
    "生命在寻找有序的脉动",
    "在时间的褶皱里，种下永恒的微光",
    "你只管向前奔跑",
    "萤火汇聚成星海",
    "光影交织，重绘宇宙的轮廓",
    "越过寂静的回响",
    "所有的熵，在此刻化为有序",
    "愿你前路浩灿，而我永远是你身后的底气",
    "情人节快乐"
];

async function init() {
    // 1. ADD LISTENERS IMMEDIATELY (Don't await anything)
    window.addEventListener('pointerdown', (e) => {
        // e.preventDefault(); // Might be too aggressive and block some devices
        onInteraction(e.clientX, e.clientY);
    }, { passive: false });

    window.addEventListener('pointermove', (e) => onMouseMove(e.clientX, e.clientY), { passive: true });

    // 2. LOAD AUDIO IN BACKGROUND
    audio.load('/assets/bloom.mp3').then(() => {
        console.log("🎵 Audio Engine Ready");
    }).catch(err => console.error("Audio Load Error:", err));

    // Wild Sprouting (Auto-grow every 10s)
    setInterval(() => {
        if (!finaleTriggered) {
            const x = (Math.random() - 0.5) * 10;
            const z = (Math.random() - 0.5) * 10;
            const intersection = new THREE.Vector3(x, 0, z);
            spawnPlant(intersection, false);
        }
    }, 10000);

    animate();
}

function onMouseMove(x: number, y: number) {
    cursorVisible = true;
    lastInteractionTime = performance.now();

    Mouse.x = (x / window.innerWidth) * 2 - 1;
    Mouse.y = -(y / window.innerHeight) * 2 + 1;

    Raycaster.setFromCamera(Mouse, visual.getCamera());
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    Raycaster.ray.intersectPlane(plane, current3DPos);
}

function onInteraction(x: number, y: number) {
    // Handle Audio separately - don't let it block the plant
    audio.play();
    overlay.style.opacity = '0';

    // FADE OUT HINT ON FIRST INTERACTION
    if (hint) hint.style.opacity = '0';

    lastInteractionTime = performance.now();

    Mouse.x = (x / window.innerWidth) * 2 - 1;
    Mouse.y = -(y / window.innerHeight) * 2 + 1;

    Raycaster.setFromCamera(Mouse, visual.getCamera());

    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const intersection = new THREE.Vector3();
    Raycaster.ray.intersectPlane(plane, intersection);

    if (intersection) {
        current3DPos.copy(intersection);
        if (!finaleTriggered) {
            spawnPlant(intersection, true);
        }
    }
}

function spawnPlant(pos: THREE.Vector3, isManual: boolean = true) {
    const newPlant = growth.grow(pos);
    activePlants.push(newPlant);

    if (isManual) {
        clickCount++;
        triggerNarrative();
        if (clickCount >= FINALE_THRESHOLD) {
            triggerFinale();
        }
    }

    if (activePlants.length > MAX_PLANTS) {
        const oldest = activePlants.shift()!;
        oldest.children.forEach(child => {
            const mat = (child as any).material as THREE.ShaderMaterial;
            if (mat && mat.uniforms.uGlobalOpacity) {
                gsap.to(mat.uniforms.uGlobalOpacity, {
                    value: 0,
                    duration: 3,
                    onComplete: () => {
                        if (activePlants.indexOf(oldest) === -1) {
                            growth.removePlant(oldest);
                        }
                    }
                });
            }
        });
    }
}


function showNarrative(text: string, isFinal: boolean = false) {
    if (narrativeTimeout) clearTimeout(narrativeTimeout);

    narrativeText.textContent = text;
    narrativeText.classList.remove('visible');
    void narrativeText.offsetWidth; // Force reflow
    narrativeText.classList.add('visible');

    const exposure = isFinal ? 15000 : 5000;
    narrativeTimeout = setTimeout(() => {
        if (!isFinal || !finaleTriggered) {
            narrativeText.classList.remove('visible');
        }
    }, exposure);
}

function triggerFinale() {
    console.log("🚀 TRIGGER FINALE: Starting Sequence");
    finaleTriggered = true;

    // HIDE TEXT & HINT
    narrativeText.classList.remove('visible');
    if (hint) hint.style.opacity = '0';

    const camera = visual.getCamera();

    // 1. CINE SURGE
    gsap.to(visual, { shakeIntensity: 0.5, duration: 4.0, ease: "power2.in" });
    gsap.to({ val: 0 }, {
        val: 1,
        duration: 4.0,
        ease: "power2.in",
        onUpdate: function () { visual.setRadialBlur(this.targets()[0].val); }
    });

    const basePos = visual.getBaseCameraPosition();
    gsap.to(basePos, {
        z: -10,
        duration: 4.5,
        ease: "power2.in",
        onUpdate: () => camera.lookAt(0, 2, 0)
    });

    gsap.to({ val: 0 }, {
        val: 1,
        duration: 4.5,
        ease: "power2.in",
        onUpdate: function () { (visual as any).setBigBang(this.targets()[0].val); },
        onComplete: () => {
            console.log("💥 EXPLOSION");
            particles.triggerExplosion();
            activePlants.forEach(p => growth.removePlant(p));
            activePlants.length = 0;

            visual.reset(true);
            camera.position.set(0, 4, 15);
            camera.lookAt(0, 2, 0);

            // 3. THE VOID
            setTimeout(() => {
                overlay.style.transition = 'opacity 2s ease-in-out';
                overlay.style.opacity = '1';

                // 4. THE REVELATION
                setTimeout(() => {
                    showNarrative(quotes[9], true);

                    // 5. TEAR DOWN & RESET
                    setTimeout(() => {
                        narrativeText.classList.remove('visible');

                        setTimeout(() => {
                            setTimeout(() => {
                                console.log("🔄 SYSTEM RESET");
                                clickCount = 0;
                                currentQuoteIndex = 0;
                                finaleTriggered = false;

                                // START SMOOTH FADE
                                visual.reset();
                                growth.reset();

                                // SYSTEM REVEAL (Fades back to荒原)
                                overlay.style.transition = 'opacity 4s ease-in-out';
                                overlay.style.opacity = '0';

                                // SHOW HINT AGAIN FOR NEW CYCLE
                                if (hint) {
                                    hint.style.opacity = '1';
                                    hint.style.display = 'block';
                                }

                                setTimeout(() => {
                                    showNarrative(quotes[0]);
                                }, 4000);

                            }, 1000);
                        }, 6000);
                    }, 2000);
                }, 3000);
            }, 3000);
        }
    });
}

function triggerNarrative() {
    if (currentQuoteIndex >= quotes.length - 1) return;

    const manualTarget = Math.floor((clickCount - 1) / 2);
    const capIndex = Math.min(manualTarget, quotes.length - 2);

    if (capIndex >= currentQuoteIndex) {
        showNarrative(quotes[currentQuoteIndex]);
        currentQuoteIndex++;
    }
}

function animate() {
    requestAnimationFrame(animate);

    const time = performance.now() * 0.001;
    const analysis = audio.getAnalysis();
    const isIdle = (performance.now() - lastInteractionTime) > IDLE_LIMIT;

    growth.update(time, analysis.bass, analysis.high);
    particles.update(time, analysis.bass, analysis.high);
    visual.update(time, analysis.level, analysis.bass, analysis.high, clickCount, cursorVisible, isIdle, current3DPos);

    visual.render();
}

init();
