import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { gsap } from 'gsap';

export class VisualEngine {
    private renderer: THREE.WebGLRenderer;
    private scene: THREE.Scene;
    private camera: THREE.PerspectiveCamera;
    private composer: EffectComposer;
    private bloomPass: UnrealBloomPass;
    private backgroundMaterial: THREE.ShaderMaterial | null = null;
    private customCursor: THREE.Mesh | null = null;
    private idlePulse: THREE.Mesh | null = null;
    private bigBangPass: ShaderPass | null = null;
    private glitchPass: ShaderPass | null = null;

    // Stable Camera State for Audio Shakes
    private baseCameraPosition: THREE.Vector3 = new THREE.Vector3(0, 4, 15);
    private baseCameraRotation: THREE.Euler = new THREE.Euler(0, 0, 0);

    constructor(container: HTMLElement) {
        this.renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false });
        this.renderer.setPixelRatio(window.devicePixelRatio);
        this.renderer.setSize(container.clientWidth, container.clientHeight);
        this.renderer.toneMapping = THREE.ReinhardToneMapping;
        container.appendChild(this.renderer.domElement);

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x000000);

        this.camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 1000);
        this.camera.position.set(0, 4, 15);
        this.camera.lookAt(0, 2, 0);

        // 0. CUSTOM CURSOR (Ethereal Spark Shader)
        const sparkMat = new THREE.ShaderMaterial({
            uniforms: {
                uTime: { value: 0 },
                uColor: { value: new THREE.Color(0x00ffff) },
                uAudioHigh: { value: 0 }
            },
            vertexShader: `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                varying vec2 vUv;
                uniform float uTime;
                uniform vec3 uColor;
                uniform float uAudioHigh;

                void main() {
                    vec2 uv = vUv - 0.5;
                    float d = length(uv);
                    
                    float flicker = 0.85 + 0.15 * sin(uTime * 18.0);
                    
                    // Visible but clean core
                    float core = pow(0.02 / d, 1.4);
                    // Soft, manageable glow
                    float glow = pow(0.04 / d, 1.2) * 0.25;
                    
                    float alpha = (core + glow) * flicker;
                    // Lower threshold for "visible" but not "blobby" edges
                    if (alpha < 0.02) discard;
                    
                    vec3 finalCol = mix(uColor, vec3(1.0), uAudioHigh * 0.3);
                    gl_FragColor = vec4(finalCol, clamp(alpha, 0.0, 1.0));
                }
            `,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            depthTest: false
        });
        const sparkGeo = new THREE.PlaneGeometry(0.3, 0.3); // Balanced size
        this.customCursor = new THREE.Mesh(sparkGeo, sparkMat);
        this.scene.add(this.customCursor);

        // 0. IDLE PULSE (Fuzzy Resonance Shader)
        const resonanceMat = new THREE.ShaderMaterial({
            uniforms: {
                uTime: { value: 0 },
                uOpacity: { value: 0.0 }
            },
            vertexShader: `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                varying vec2 vUv;
                uniform float uTime;
                uniform float uOpacity;
                void main() {
                    float d = length(vUv - 0.5);
                    // Double harmonic breath
                    float breath = sin(uTime * 2.5) * 0.5 + 0.5;
                    float smallBreath = sin(uTime * 7.0) * 0.1;
                    float finalCircle = smoothstep(0.5, 0.1, d);
                    float ring = smoothstep(0.48, 0.45, d) * (1.0 - smoothstep(0.45, 0.42, d));
                    
                    float alpha = (ring * 0.8) * uOpacity * (breath + smallBreath); 
                    gl_FragColor = vec4(0.0, 0.4, 0.5, alpha); // Soft deep cyan
                }
            `,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        const resonanceGeo = new THREE.PlaneGeometry(2.0, 2.0);
        this.idlePulse = new THREE.Mesh(resonanceGeo, resonanceMat);
        this.idlePulse.rotation.x = -Math.PI / 2;
        this.scene.add(this.idlePulse);

        // 0. Evolving Background Shader (Phase 1 version: 15 clicks evolution, no ripples)
        const nebulaShader = {
            uniforms: {
                uTime: { value: 0 },
                uClickCount: { value: 0 },
                uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) }
            },
            vertexShader: `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = vec4(position.xy, 0.9999, 1.0);
                }
            `,
            fragmentShader: `
                uniform float uTime;
                uniform float uClickCount;
                uniform vec2 uResolution;
                varying vec2 vUv;

                float noise(vec2 p) {
                    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
                }

                void main() {
                    vec2 uv = vUv;
                    float progress = clamp(uClickCount / 15.0, 0.0, 1.0);
                    
                    vec3 color = vec3(0.0);
                    vec3 cyan = vec3(0.0, 0.1, 0.15);
                    vec3 purple = vec3(0.1, 0.05, 0.2);
                    
                    float n = noise(uv * 2.0 + uTime * 0.05);
                    float cloud = sin(uv.x * 3.0 + uTime * 0.1) * cos(uv.y * 2.0 - uTime * 0.08);
                    
                    vec3 nebula = mix(cyan, purple, uv.y + cloud * 0.5);
                    nebula *= (0.5 + 0.5 * sin(uTime * 0.2 + uv.x * 5.0));
                    
                    color = mix(color, nebula, progress * 0.6);

                    float dist = distance(uv, vec2(0.5));
                    color *= smoothstep(1.5, 0.5, dist);
                    
                    gl_FragColor = vec4(color, 1.0);
                }
            `
        };
        this.backgroundMaterial = new THREE.ShaderMaterial(nebulaShader);
        const bgPlane = new THREE.PlaneGeometry(2, 2);
        const bgMesh = new THREE.Mesh(bgPlane, this.backgroundMaterial);
        bgMesh.frustumCulled = false;
        this.scene.add(bgMesh);

        // Post Processing Stack
        this.composer = new EffectComposer(this.renderer);
        this.composer.addPass(new RenderPass(this.scene, this.camera));

        // 1. Bloom
        this.bloomPass = new UnrealBloomPass(
            new THREE.Vector2(window.innerWidth, window.innerHeight),
            1.2, // Reduced from 1.5
            1.2, // Reduced from 1.5
            0.9
        );
        this.composer.addPass(this.bloomPass);

        // 2. Film Grain & Vignette
        const filmShader = {
            uniforms: {
                tDiffuse: { value: null },
                uTime: { value: 0 },
                uGrainStrength: { value: 0.1 },
                uVignetteStrength: { value: 1.2 }
            },
            vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
            fragmentShader: `
                uniform sampler2D tDiffuse;
                uniform float uTime;
                uniform float uGrainStrength;
                uniform float uVignetteStrength;
                varying vec2 vUv;
                float rand(vec2 co) { return fract(sin(dot(co.xy ,vec2(12.9898,78.233))) * 43758.5453); }
                void main() {
                    vec4 color = texture2D(tDiffuse, vUv);
                    float noise = (rand(vUv + uTime) - 0.5) * uGrainStrength;
                    color.rgb += noise;
                    vec2 dist = (vUv - 0.5);
                    color.rgb *= smoothstep(0.8, 0.2, length(dist) * uVignetteStrength);
                    gl_FragColor = color;
                }
            `
        };
        const filmPass = new ShaderPass(filmShader);
        this.composer.addPass(filmPass);
        (this as any).filmPass = filmPass;

        // 3. Chromatic Aberration
        const chromaticShader = {
            uniforms: {
                tDiffuse: { value: null },
                uAmount: { value: 0.002 }
            },
            vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
            fragmentShader: `
                uniform sampler2D tDiffuse;
                uniform float uAmount;
                varying vec2 vUv;
                void main() {
                    vec2 uv = vUv;
                    float dist = distance(uv, vec2(0.5));
                    vec2 offset = (uv - 0.5) * uAmount * pow(dist * 2.0, 2.0);
                    float r = texture2D(tDiffuse, uv + offset).r;
                    float g = texture2D(tDiffuse, uv).g;
                    float b = texture2D(tDiffuse, uv - offset).b;
                    gl_FragColor = vec4(r, g, b, 1.0);
                }
            `
        };
        const chromaticPass = new ShaderPass(chromaticShader);
        this.composer.addPass(chromaticPass);

        // 3.5 GLITCH PASS
        const glitchShader = {
            uniforms: {
                tDiffuse: { value: null },
                uTime: { value: 0 },
                uIntensity: { value: 0.0 }
            },
            vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
            fragmentShader: `
                uniform sampler2D tDiffuse;
                uniform float uTime;
                uniform float uIntensity;
                varying vec2 vUv;

                float hash(vec2 p) {
                    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453123);
                }

                void main() {
                    vec2 uv = vUv;
                    
                    // 2. Scanlines & Jitter (Combined)
                    float scanline = sin(vUv.y * 800.0 + uTime * 10.0) * 0.04 * uIntensity;
                    if (hash(vec2(uTime, 1.0)) > 0.99 - uIntensity * 0.01) { // Much rarer
                        uv.x += (hash(vec2(uTime, 2.0)) - 0.5) * 0.02 * uIntensity; // Subtle shift
                    }
                    
                    // 3. RGB Shift (Enhanced with noise)
                    float shift = (0.02 * uIntensity + 0.01) * hash(vec2(floor(vUv.y * 10.0), uTime));
                    float r = texture2D(tDiffuse, uv + vec2(shift, 0.0)).r;
                    float g = texture2D(tDiffuse, uv).g;
                    float b = texture2D(tDiffuse, uv - vec2(shift, 0.0)).b;
                    
                    vec3 col = vec3(r, g, b) - scanline;
                    gl_FragColor = vec4(col, 1.0);
                }
            `
        };
        this.glitchPass = new ShaderPass(glitchShader);
        this.composer.addPass(this.glitchPass);

        // 4. BIG BANG RADIAL EXPLOSION
        const whiteOutShader = {
            uniforms: {
                tDiffuse: { value: null },
                uIntensity: { value: 0.0 },
                uTime: { value: 0.0 },
                uColor: { value: new THREE.Color(1.0, 1.0, 1.0) } // Default White
            },
            vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
            fragmentShader: `
                uniform sampler2D tDiffuse;
                uniform float uIntensity;
                uniform float uTime;
                uniform vec3 uColor;
                varying vec2 vUv;

                float hash(vec2 p) {
                    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
                }

                void main() {
                    vec4 color = texture2D(tDiffuse, vUv);
                    vec2 uv = vUv - 0.5;
                    float dist = length(uv);
                    
                    // 1. Radial Expansion Mask
                    float explosionRadius = uIntensity * 1.5; 
                    float radialProgress = smoothstep(0.0, 0.2, explosionRadius - dist);
                    
                    // 2. Cosmic Rays
                    float angle = atan(uv.y, uv.x);
                    float rays = fract(sin(angle * 10.0 + uTime * 2.0));
                    rays += fract(sin(angle * 25.0 - uTime * 1.5)) * 0.5;
                    
                    // 3. Noise Dust
                    float noiseValue = hash(vUv + uTime * 0.1);
                    
                    // 4. Combine
                    float explosion = radialProgress * (1.1 + rays * 0.4 * uIntensity);
                    explosion = pow(explosion, 2.0) * (1.0 + noiseValue * 0.15);
                    
                    // Mix with custom color (with some ray brightness added)
                    vec3 targetColor = uColor + rays * 0.5;
                    
                    gl_FragColor = mix(color, vec4(targetColor, 1.0), clamp(explosion, 0.0, 1.0));
                }
            `
        };
        this.bigBangPass = new ShaderPass(whiteOutShader);
        // this.composer.addPass(this.bigBangPass); // REVERTED: User disliked the flat shader look.
        // 5. RADIAL WARP BLUR (Finale Only)
        const radialBlurShader = {
            uniforms: {
                tDiffuse: { value: null },
                uStrength: { value: 0.0 }, // 0 to 1
                uCenter: { value: new THREE.Vector2(0.5, 0.5) }
            },
            vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
            fragmentShader: `
                uniform sampler2D tDiffuse;
                uniform float uStrength;
                uniform vec2 uCenter;
                varying vec2 vUv;

                void main() {
                    vec2 uv = vUv;
                    vec4 color = vec4(0.0);
                    float total = 0.0;
                    vec2 toCenter = uCenter - uv;
                    
                    // 10 Samples for blur
                    for(float t = 0.0; t <= 20.0; t++) {
                        float percent = (t + 0.0) / 20.0;
                        float weight = 1.0 - percent;
                        vec2 sampleUv = uv + toCenter * percent * uStrength * 0.5;
                        color += texture2D(tDiffuse, sampleUv) * weight;
                        total += weight;
                    }
                    
                    gl_FragColor = color / total;
                }
            `
        };
        this.radialBlurPass = new ShaderPass(radialBlurShader);
        this.composer.addPass(this.radialBlurPass);

        window.addEventListener('resize', () => this.onResize(container));
    }

    private radialBlurPass: ShaderPass;
    public shakeIntensity: number = 0;

    public setRadialBlur(strength: number) {
        if (this.radialBlurPass) this.radialBlurPass.uniforms.uStrength.value = strength;
    }

    public update(time: number, audioLevel: number, bass: number = 0, high: number = 0, clickCount: number, cursorVisible: boolean, isIdle: boolean, cursorPos: THREE.Vector3): void {
        // ALWAYS SYNC BASE POSITION FIRST
        this.camera.position.copy(this.baseCameraPosition);

        // 1. DYNAMIC STABILIZATION
        // Force the camera to look at the center BEFORE adding offsets
        this.camera.lookAt(0, 2, 0);
        this.baseCameraRotation.copy(this.camera.rotation);

        // 2. HARDCORE AUDIO-REACTIVE SHAKE (High Frequency)
        // NOISE GATE: Kill phantom tremors when audio is low
        const gate = 0.04;
        const activeBass = Math.max(0, bass - gate);
        const activeHigh = Math.max(0, high - gate);

        if (this.shakeIntensity > 0 && (activeBass > 0 || activeHigh > 0)) {
            // Bass provides the "kick", High provides the "buzz"
            const shakeBass = activeBass * this.shakeIntensity * 15.0;
            const shakeHigh = activeHigh * this.shakeIntensity * 3.5;

            // Multi-harmonic vibration for "organic" feel (not a simple sine)
            const offX = Math.sin(time * 82.0) * 0.7 + Math.sin(time * 144.0) * 0.3;
            const offY = Math.cos(time * 78.0) * 0.7 + Math.cos(time * 133.0) * 0.3;

            this.camera.position.x += offX * shakeBass + (Math.random() - 0.5) * shakeHigh;
            this.camera.position.y += offY * shakeBass + (Math.random() - 0.5) * shakeHigh;

            // Rotational jitter (Z-axis) - Real-time reaction
            this.camera.rotation.z += (Math.sin(time * 115.0) * 0.6 + Math.sin(time * 190.0) * 0.4) * shakeBass * 0.08;
        } else if (isIdle) {
            // 3. IDLE SWAY (Gentle drift)
            this.baseCameraPosition.x = Math.sin(time * 0.2) * 0.1;
            this.baseCameraPosition.y = 4.0 + Math.cos(time * 0.25) * 0.1;
        }
        // ... rest of update

        if (this.customCursor) {
            this.customCursor.position.lerp(cursorPos, 0.2);
            this.customCursor.visible = cursorVisible;
            if (this.customCursor.material instanceof THREE.ShaderMaterial) {
                this.customCursor.material.uniforms.uTime.value = time;
                this.customCursor.material.uniforms.uAudioHigh.value = audioLevel;
            }
        }

        // DEBUG: Trace BigBang Intensity
        if (Math.floor(time * 60) % 60 === 0 && this.bigBangPass) {
            console.log("VisualEngine: BigBang uIntensity =", this.bigBangPass.uniforms.uIntensity.value);
        }

        // Update Idle Pulse
        if (this.idlePulse) {
            this.idlePulse.position.copy(this.customCursor ? this.customCursor.position : cursorPos);
            this.idlePulse.position.y = 0.005;

            if (this.idlePulse.material instanceof THREE.ShaderMaterial) {
                this.idlePulse.material.uniforms.uTime.value = time;
                const targetOpacity = (isIdle && cursorVisible) ? 1.0 : 0.0;
                this.idlePulse.material.uniforms.uOpacity.value = THREE.MathUtils.lerp(
                    this.idlePulse.material.uniforms.uOpacity.value,
                    targetOpacity,
                    0.05
                );
            }
        }

        if ((this as any).filmPass) {
            (this as any).filmPass.uniforms.uTime.value = time;
        }

        if (this.backgroundMaterial) {
            this.backgroundMaterial.uniforms.uTime.value = time;
            this.backgroundMaterial.uniforms.uClickCount.value = clickCount;
        }

        if (this.bloomPass) {
            // CAP BLOOM: 1.8 is the safe limit for additive glow
            this.bloomPass.strength = Math.min(1.8, 1.1 + (audioLevel * 1.0));
        }

        if (this.bigBangPass) {
            this.bigBangPass.uniforms.uTime.value = time;
        }

        if (this.radialBlurPass) {
            // No time uniform needed for now
        }

        if (this.glitchPass) {
            this.glitchPass.uniforms.uTime.value = time;
            // Bass-driven glitch
            const threshold = 1.2;
            let targetIntensity = audioLevel > threshold ? (audioLevel - threshold) * 2.0 : 0.0;

            // Manual Override (Chromatic Spike)
            targetIntensity = Math.max(targetIntensity, this.glitchOverride);

            this.glitchPass.uniforms.uIntensity.value = THREE.MathUtils.lerp(
                this.glitchPass.uniforms.uIntensity.value,
                targetIntensity,
                0.2
            );
        }
    }

    public glitchOverride: number = 0;

    private onResize(container: HTMLElement): void {
        this.camera.aspect = container.clientWidth / container.clientHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(container.clientWidth, container.clientHeight);
        this.composer.setSize(container.clientWidth, container.clientHeight);
        if (this.backgroundMaterial) {
            this.backgroundMaterial.uniforms.uResolution.value.set(container.clientWidth, container.clientHeight);
        }
    }

    public getScene(): THREE.Scene { return this.scene; }
    public getCamera(): THREE.PerspectiveCamera { return this.camera; }

    public setBigBang(intensity: number): void {
        if (this.bigBangPass) {
            this.bigBangPass.uniforms.uIntensity.value = intensity;
        }
    }

    public setBigBangColor(r: number, g: number, b: number): void {
        if (this.bigBangPass) {
            this.bigBangPass.uniforms.uColor.value.setRGB(r, g, b);
        }
    }

    public getBaseCameraPosition(): THREE.Vector3 {
        return this.baseCameraPosition;
    }

    public setBaseCameraPosition(x: number, y: number, z: number): void {
        this.baseCameraPosition.set(x, y, z);
    }

    public reset(excludeBigBang: boolean = false): void {
        if (!excludeBigBang) this.setBigBang(0);
        this.setRadialBlur(0);
        this.shakeIntensity = 0;
        this.glitchOverride = 0;
        if (this.glitchPass) this.glitchPass.uniforms.uIntensity.value = 0;
        if (this.bloomPass) this.bloomPass.strength = 1.2;

        // Reset base camera state
        this.baseCameraPosition.set(0, 4, 15);
        this.baseCameraRotation.set(0, 0, 0);

        // SMOOTH BACKGROUND TRANSITION
        if (this.backgroundMaterial) {
            gsap.to(this.backgroundMaterial.uniforms.uClickCount, {
                value: 0,
                duration: 4.0,
                ease: "power2.inOut"
            });
        }
    }

    public flash(): void {
        const div = document.createElement('div');
        div.style.cssText = "position:fixed;top:0;left:0;width:100%;height:100%;background:white;opacity:0;z-index:9999;pointer-events:none;";
        document.body.appendChild(div);
        gsap.to(div.style, { opacity: 1, duration: 0.2, yoyo: true, repeat: 1, onComplete: () => div.remove() });
    }

    public render(): void { this.composer.render(); }
}

