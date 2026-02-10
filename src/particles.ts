import * as THREE from 'three';

export class ParticleEngine {
    private scene: THREE.Scene;
    private particles: THREE.Points[] = [];
    private materials: THREE.ShaderMaterial[] = [];

    constructor(scene: THREE.Scene) {
        this.scene = scene;
        this.init();
    }

    private init(): void {
        const count = 3000;
        const geometry = new THREE.BufferGeometry();
        const positions = new Float32Array(count * 3);
        const sizes = new Float32Array(count);
        const seeds = new Float32Array(count);

        for (let i = 0; i < count; i++) {
            positions[i * 3 + 0] = (Math.random() - 0.5) * 30;
            positions[i * 3 + 1] = Math.random() * 15;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 30;
            sizes[i] = Math.random() * 0.1 + 0.05;
            seeds[i] = Math.random() * 100;
        }

        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
        geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

        const material = new THREE.ShaderMaterial({
            uniforms: {
                uTime: { value: 0 },
                uBass: { value: 0 },
                uTreble: { value: 0 },
                uColor: { value: new THREE.Color(0x00ffff) },
                uAlpha: { value: 0.15 }
            },
            vertexShader: `
                uniform float uTime;
                uniform float uBass;
                attribute float aSize;
                attribute float aSeed;
                varying float vOpacity;

                void main() {
                    vec3 pos = position;
                    float t = uTime * 0.2 + aSeed;
                    pos.x += sin(t) * 0.5;
                    pos.y += cos(t * 0.8) * 0.5;
                    pos.z += sin(t * 1.2) * 0.5;

                    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
                    gl_PointSize = aSize * (300.0 / -mvPosition.z) * (1.0 + uBass * 0.5);
                    gl_Position = projectionMatrix * mvPosition;
                    vOpacity = 0.5 + 0.5 * sin(t);
                }
            `,
            fragmentShader: `
                uniform vec3 uColor;
                uniform float uAlpha;
                varying float vOpacity;

                void main() {
                    float d = length(gl_PointCoord - vec2(0.5));
                    if (d > 0.5) discard;
                    float glow = pow(1.0 - d * 2.0, 2.0);
                    gl_FragColor = vec4(uColor, glow * vOpacity * uAlpha);
                }
            `,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        const points = new THREE.Points(geometry, material);
        this.scene.add(points);
        this.particles.push(points);
        this.materials.push(material);
    }

    public update(time: number, bass: number, high: number): void {
        this.materials.forEach(m => {
            m.uniforms.uTime.value = time;
            m.uniforms.uBass.value = bass;
            m.uniforms.uTreble.value = high;
        });

        // Update Explosion Particles
        if (this.explosionSystem) {
            const positions = this.explosionSystem.geometry.attributes.position.array as Float32Array;
            const count = this.explosionSystem.geometry.attributes.position.count;

            for (let i = 0; i < count; i++) {
                const ix = i * 3;
                positions[ix] += this.explosionVelocities[ix];
                positions[ix + 1] += this.explosionVelocities[ix + 1];
                positions[ix + 2] += this.explosionVelocities[ix + 2];

                this.explosionVelocities[ix] *= 0.96;
                this.explosionVelocities[ix + 1] *= 0.96;
                this.explosionVelocities[ix + 2] *= 0.96;
            }
            this.explosionSystem.geometry.attributes.position.needsUpdate = true;

            this.explosionSystem.geometry.attributes.position.needsUpdate = true;

            // Fade out custom shader
            const mat = this.explosionSystem.material as THREE.ShaderMaterial;
            if (mat.uniforms && mat.uniforms.uAlpha) {
                mat.uniforms.uAlpha.value *= 0.995; // MUCH Slower fade (lasts ~4-5s)
                if (mat.uniforms.uAlpha.value < 0.01) {
                    this.scene.remove(this.explosionSystem);
                    this.explosionSystem = null;
                }
            }
        }

        // Update Shockwave (Fresnel Sphere)
        if (this.shockwaveMesh) {
            this.shockwaveMesh.scale.multiplyScalar(1.18); // Fast expansion

            const mat = this.shockwaveMesh.material as THREE.ShaderMaterial;
            if (mat.uniforms && mat.uniforms.uAlpha) {
                mat.uniforms.uAlpha.value *= 0.92; // Fast fade
                if (mat.uniforms.uAlpha.value < 0.01) {
                    this.scene.remove(this.shockwaveMesh);
                    this.shockwaveMesh = null;
                }
            }
        }

        // Update Streaks
        if (this.streakSystem) {
            const positions = this.streakSystem.geometry.attributes.position.array as Float32Array;
            const count = positions.length / 6; // lines

            for (let i = 0; i < count; i++) {
                const ix = i * 6;
                // Move Head (pt 2) fast
                positions[ix + 3] += this.streakVelocities[i * 3];
                positions[ix + 4] += this.streakVelocities[i * 3 + 1];
                positions[ix + 5] += this.streakVelocities[i * 3 + 2];

                // Move Tail (pt 1) slightly slower to stretch, or same speed to keep length?
                // Let's pull tail towards head
                positions[ix] = positions[ix + 3] - this.streakVelocities[i * 3] * 0.5;
                positions[ix + 1] = positions[ix + 4] - this.streakVelocities[i * 3 + 1] * 0.5;
                positions[ix + 2] = positions[ix + 5] - this.streakVelocities[i * 3 + 2] * 0.5;
            }
            this.streakSystem.geometry.attributes.position.needsUpdate = true;

            (this.streakSystem.material as THREE.LineBasicMaterial).opacity *= 0.94;
            if ((this.streakSystem.material as THREE.LineBasicMaterial).opacity < 0.01) {
                this.scene.remove(this.streakSystem);
                this.streakSystem = null;
            }
        }
    }

    private explosionSystem: THREE.Points | null = null;
    private explosionVelocities: Float32Array = new Float32Array(0);

    private shockwaveMesh: THREE.Mesh | null = null;
    private streakSystem: THREE.LineSegments | null = null;
    private streakVelocities: Float32Array = new Float32Array(0);

    public triggerExplosion(): void {
        // 1. PARTICLE SPHERE (High Density Heat-Map)
        const count = 8000; // Double density
        const geometry = new THREE.BufferGeometry();
        const positions = new Float32Array(count * 3);
        const heats = new Float32Array(count); // 0.0 (Cool) to 1.0 (Hot)
        const sizes = new Float32Array(count);
        this.explosionVelocities = new Float32Array(count * 3);

        for (let i = 0; i < count; i++) {
            positions[i * 3] = 0; positions[i * 3 + 1] = 0; positions[i * 3 + 2] = 0;

            // Spherical burst
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2 * Math.random() - 1);
            // Ultra-fast explosive speed
            const speed = (Math.random() * 0.8 + 0.2) * 5.0;

            this.explosionVelocities[i * 3] = speed * Math.sin(phi) * Math.cos(theta);
            this.explosionVelocities[i * 3 + 1] = speed * Math.sin(phi) * Math.sin(theta);
            this.explosionVelocities[i * 3 + 2] = speed * Math.cos(phi);

            // Heat distribution: Faster particles are hotter
            heats[i] = Math.random() * 0.3 + (speed / 5.0) * 0.7;

            // Size variation: Hotter particles are larger
            sizes[i] = Math.random() * 0.2 + heats[i] * 0.4;
        }

        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('aHeat', new THREE.BufferAttribute(heats, 1));
        geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

        const material = new THREE.ShaderMaterial({
            uniforms: {
                uTime: { value: 0 },
                uAlpha: { value: 1.0 }
            },
            vertexShader: `
                uniform float uTime;
                attribute float aHeat;
                attribute float aSize;
                varying float vHeat;
                varying float vOpacity;

                void main() {
                    vec3 pos = position;
                    // Slight expansion over time in shader? No, handled by velocity.
                    
                    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
                    gl_PointSize = aSize * (500.0 / -mvPosition.z);
                    gl_Position = projectionMatrix * mvPosition;
                    
                    vHeat = aHeat;
                    vOpacity = 1.0;
                }
            `,
            fragmentShader: `
                varying float vHeat;
                varying float vOpacity;
                uniform float uAlpha;

                // Color Ramp Function
                                vec3 getColor(float heat) {
                    vec3 cool = vec3(0.05, 0.0, 0.2); // Deep Space Blue/Violet
                    vec3 mid = vec3(0.0, 0.8, 1.0);  // Ethereal Cyan
                    vec3 hot = vec3(1.0, 0.5, 0.2);  // Electric Orange/Gold (Less white)

                    if (heat < 0.4) {
                        return mix(cool, mid, heat * 2.5);
                    } else {
                        return mix(mid, hot, (heat - 0.4) * 1.666);
                    }
                }

                void main() {
                    // Soft Gaussian falloff
                    vec2 xy = gl_PointCoord.xy - vec2(0.5);
                    float r = length(xy);
                    if (r > 0.5) discard;
                    
                    float glow = exp(-r * r * 16.0); // Sharp glow center
                    
                    vec3 color = getColor(vHeat);
                    gl_FragColor = vec4(color, glow * vOpacity * uAlpha);
                }
            `,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        this.explosionSystem = new THREE.Points(geometry, material);
        this.scene.add(this.explosionSystem);

        // 2. SHOCKWAVE RING - REMOVED PER USER FEEDBACK (Too "gamey")
        this.shockwaveMesh = null;

        // 3. GOD RAYS (Streaks) - Longer and Piercing
        const streakCount = 800; // More rays
        const streakGeo = new THREE.BufferGeometry();
        const streakPos = new Float32Array(streakCount * 6);
        this.streakVelocities = new Float32Array(streakCount * 3);

        for (let i = 0; i < streakCount; i++) {
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2 * Math.random() - 1);
            const speed = (Math.random() * 0.5 + 1.0) * 8.0; // Extremely Fast

            const vx = speed * Math.sin(phi) * Math.cos(theta);
            const vy = speed * Math.sin(phi) * Math.sin(theta);
            const vz = speed * Math.cos(phi);

            this.streakVelocities[i * 3] = vx;
            this.streakVelocities[i * 3 + 1] = vy;
            this.streakVelocities[i * 3 + 2] = vz;

            streakPos[i * 6] = 0; streakPos[i * 6 + 1] = 0; streakPos[i * 6 + 2] = 0;
            streakPos[i * 6 + 3] = vx * 0.2; streakPos[i * 6 + 4] = vy * 0.2; streakPos[i * 6 + 5] = vz * 0.2; // Longer tails
        }
        streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
        const streakMat = new THREE.LineBasicMaterial({
            color: 0x00ffff, // Cyan Rays
            transparent: true,
            opacity: 0.5,
            blending: THREE.AdditiveBlending
        });
        this.streakSystem = new THREE.LineSegments(streakGeo, streakMat);
        this.scene.add(this.streakSystem);
    }
}
