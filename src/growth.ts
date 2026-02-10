import * as THREE from 'three';

export interface GrowthNode {
    start: THREE.Vector3;
    end: THREE.Vector3;
    depth: number;
    birthTime: number;
    duration: number;
    isCore: boolean;
    isWandering: boolean;
    opacity: number;
}

const globalSparkleGrid = new Map<string, boolean>();
const G_CELL_SIZE = 2.0;

export class GrowthEngine {
    private scene: THREE.Scene;
    private plantStates: Map<THREE.Group, { nodes: GrowthNode[], theme: any }> = new Map();
    private plants: THREE.Group[] = [];

    constructor(scene: THREE.Scene) {
        this.scene = scene;
    }

    public reset() {
        globalSparkleGrid.clear();
    }

    public grow(startPos: THREE.Vector3): THREE.Group {
        const startTime = performance.now() * 0.001;
        const newNodes: GrowthNode[] = [];

        const colorThemes = [
            { root: 0x0a1a4a, mid: 0x00aaff, tip: 0xff0088 },
            { root: 0x1a0a4a, mid: 0xaa00ff, tip: 0x00ff88 },
            { root: 0x4a1a0a, mid: 0xffaa00, tip: 0x00ffcc },
            { root: 0x0a4a1a, mid: 0x00ffaa, tip: 0xaaaa00 },
            { root: 0x4a0a4a, mid: 0xff00aa, tip: 0x00ffff }
        ];
        const theme = colorThemes[Math.floor(Math.random() * colorThemes.length)];

        const root: GrowthNode = {
            start: startPos.clone(),
            end: startPos.clone().add(new THREE.Vector3(0, 3.0, 0)),
            depth: 0,
            birthTime: startTime,
            duration: 2.5,
            isCore: true,
            isWandering: false,
            opacity: 1.0
        };

        newNodes.push(root);
        this.recursiveGenerate(root, 6, startTime + 1.0, newNodes);

        const plantGroup = this.createGeometry(newNodes, theme);
        this.scene.add(plantGroup);
        this.plants.push(plantGroup);
        this.plantStates.set(plantGroup, { nodes: newNodes, theme });

        return plantGroup;
    }

    private recursiveGenerate(node: GrowthNode, maxDepth: number, currentTime: number, nodeList: GrowthNode[]): void {
        if (node.depth >= maxDepth) return;

        const baseBranchCount = node.isCore ? 4 : 2;
        const childCount = baseBranchCount + Math.floor(Math.random() * 6);

        const dir = node.end.clone().sub(node.start).normalize();
        const dist = node.start.distanceTo(node.end);

        for (let i = 0; i < childCount; i++) {
            const isCore = Math.random() > 0.85;
            const isWandering = Math.random() < 0.25;

            let childDir: THREE.Vector3;
            if (isWandering) {
                childDir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
            } else {
                const angle = (Math.random() - 0.5) * 3.5;
                const axis = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
                childDir = dir.clone().applyAxisAngle(axis, angle).normalize();
                childDir.y += 0.3;
                childDir.normalize();
            }

            const lengthMult = Math.random() > 0.8 ? (0.8 + Math.random() * 0.6) : (0.4 + Math.random() * 0.4);
            const length = dist * lengthMult;

            const birth = currentTime + Math.random() * 0.3;
            const dur = node.duration * (0.85 + Math.random() * 0.1);
            const opacity = isCore ? 0.8 : 0.08;

            const endPos = node.end.clone().add(childDir.multiplyScalar(length));

            const childNode: GrowthNode = {
                start: node.end.clone(),
                end: endPos,
                depth: node.depth + 1,
                birthTime: birth,
                duration: dur,
                isCore: isCore,
                isWandering: isWandering,
                opacity: opacity
            };

            nodeList.push(childNode);
            const nextDepthOffset = isCore ? 0 : (Math.random() > 0.4 ? 1 : 0);
            this.recursiveGenerate(childNode, maxDepth - nextDepthOffset, birth + dur * 0.4, nodeList);
        }
    }

    private createGeometry(nodes: GrowthNode[], theme: any): THREE.Group {
        const group = new THREE.Group();
        const lineMaterial = this.getLineMaterial(theme);
        const pointMaterial = this.getPointMaterial(theme);

        const count = nodes.length;

        const layeredPositions = new Float32Array(count * 18);
        const layeredStartPositions = new Float32Array(count * 18);
        const layeredUvs = new Float32Array(count * 12);

        // Manual attribute splitting to avoid filter overhead
        const layeredBirthTimes = new Float32Array(count * 6);
        const layeredDurations = new Float32Array(count * 6);
        const layeredOpacities = new Float32Array(count * 6);
        const layeredDepths = new Float32Array(count * 6);

        const ptPositions = new Float32Array(count * 3);
        const ptSizes = new Float32Array(count);
        const ptBirthTimes = new Float32Array(count);
        const ptRandoms = new Float32Array(count);

        nodes.forEach((node, i) => {
            const baseOffset = (6.0 - node.depth) * 0.003;
            for (let l = 0; l < 3; l++) {
                const angle = (l / 3) * Math.PI * 2;
                const ox = Math.cos(angle) * baseOffset;
                const oz = Math.sin(angle) * baseOffset;
                const oIdx = (i * 3 + l) * 6;
                layeredPositions[oIdx + 0] = node.start.x + ox;
                layeredPositions[oIdx + 1] = node.start.y;
                layeredPositions[oIdx + 2] = node.start.z + oz;
                layeredPositions[oIdx + 3] = node.end.x + ox;
                layeredPositions[oIdx + 4] = node.end.y;
                layeredPositions[oIdx + 5] = node.end.z + oz;

                layeredStartPositions[oIdx + 0] = node.start.x + ox;
                layeredStartPositions[oIdx + 1] = node.start.y;
                layeredStartPositions[oIdx + 2] = node.start.z + oz;
                layeredStartPositions[oIdx + 3] = node.start.x + ox;
                layeredStartPositions[oIdx + 4] = node.start.y;
                layeredStartPositions[oIdx + 5] = node.start.z + oz;

                const uIdx = (i * 3 + l) * 4;
                layeredUvs[uIdx + 0] = 0; layeredUvs[uIdx + 1] = 0;
                layeredUvs[uIdx + 2] = 1; layeredUvs[uIdx + 3] = 0;

                const aIdx = (i * 3 + l) * 2;
                layeredBirthTimes[aIdx] = node.birthTime; layeredBirthTimes[aIdx + 1] = node.birthTime;
                layeredDurations[aIdx] = node.duration; layeredDurations[aIdx + 1] = node.duration;
                layeredOpacities[aIdx] = node.opacity; layeredOpacities[aIdx + 1] = node.opacity;
                layeredDepths[aIdx] = node.depth; layeredDepths[aIdx + 1] = node.depth;
            }

            const pIdx = i * 3;
            ptPositions[pIdx + 0] = node.end.x;
            ptPositions[pIdx + 1] = node.end.y;
            ptPositions[pIdx + 2] = node.end.z;

            // SHRINK FOR ETHEREAL LOOK
            ptSizes[i] = node.isCore ? (Math.random() * 0.15 + 0.1) : (Math.random() * 0.05 + 0.03);
            ptBirthTimes[i] = node.birthTime + node.duration;
            ptRandoms[i] = this.getGlobalSparkle(node.end);
        });

        const lineGeo = new THREE.BufferGeometry();
        lineGeo.setAttribute('position', new THREE.BufferAttribute(layeredPositions, 3));
        lineGeo.setAttribute('aStartPos', new THREE.BufferAttribute(layeredStartPositions, 3));
        lineGeo.setAttribute('uv', new THREE.BufferAttribute(layeredUvs, 2));
        lineGeo.setAttribute('aBirthTime', new THREE.BufferAttribute(layeredBirthTimes, 1));
        lineGeo.setAttribute('aDuration', new THREE.BufferAttribute(layeredDurations, 1));
        lineGeo.setAttribute('aOpacity', new THREE.BufferAttribute(layeredOpacities, 1));
        lineGeo.setAttribute('aDepth', new THREE.BufferAttribute(layeredDepths, 1));
        const lineMesh = new THREE.LineSegments(lineGeo, lineMaterial);
        lineMesh.frustumCulled = false;
        group.add(lineMesh);

        const ptGeo = new THREE.BufferGeometry();
        ptGeo.setAttribute('position', new THREE.BufferAttribute(ptPositions, 3));
        ptGeo.setAttribute('aSize', new THREE.BufferAttribute(ptSizes, 1));
        ptGeo.setAttribute('aBirthTime', new THREE.BufferAttribute(ptBirthTimes, 1));
        ptGeo.setAttribute('aRandom', new THREE.BufferAttribute(ptRandoms, 1));
        const ptPoints = new THREE.Points(ptGeo, pointMaterial);
        ptPoints.frustumCulled = false;
        group.add(ptPoints);

        return group;
    }

    private getGlobalSparkle(pos: THREE.Vector3): number {
        const gx = Math.floor(pos.x / G_CELL_SIZE);
        const gy = Math.floor(pos.y / G_CELL_SIZE);
        const gz = Math.floor(pos.z / G_CELL_SIZE);
        const key = `${gx}_${gy}_${gz}`;
        let val = Math.random();
        if (val > 0.95) {
            if (globalSparkleGrid.has(key)) val = 0.5;
            else {
                globalSparkleGrid.set(key, true);
                val = 0.985 + Math.random() * 0.015;
            }
        } else val *= 0.9;
        return val;
    }

    private getLineMaterial(theme: any) {
        return new THREE.ShaderMaterial({
            uniforms: {
                uTime: { value: 0 }, uBass: { value: 0 }, uTreble: { value: 0 },
                uColorRoot: { value: new THREE.Color(theme.root) },
                uColorMid: { value: new THREE.Color(theme.mid) },
                uColorTip: { value: new THREE.Color(theme.tip) },
                uGlobalOpacity: { value: 1.0 }
            },
            vertexShader: `
                uniform float uTime; uniform float uBass; uniform float uTreble;
                attribute float aBirthTime; attribute float aDuration; attribute vec3 aStartPos;
                attribute float aOpacity; attribute float aDepth;
                varying float vProgress, vAlpha, vOpacity; varying vec3 vColor;
                uniform vec3 uColorRoot, uColorMid, uColorTip;
                float hash(vec3 p) { p = fract(p*0.3183+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
                float noise(vec3 x) { vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f); return mix(mix(mix(hash(i+vec3(0,0,0)),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
                void main() {
                    vProgress = uv.x;
                    float life = clamp((uTime-aBirthTime)/aDuration,0.0,1.0);
                    vAlpha = life; vOpacity = aOpacity;
                    vec3 pos = position;
                    float jitterScale = 0.005 + aDepth * 0.015;
                    pos += (noise(pos*2.0 + uTime*0.4)-0.5) * jitterScale;
                    pos.x += sin(uTime*0.3+pos.y*0.2)*0.2*(aDepth/6.0);
                    if (vProgress > 0.5) pos = mix(aStartPos, pos, smoothstep(0.0,1.0,life));
                    float h = smoothstep(0.0,20.0,pos.y);
                    vColor = mix(mix(uColorRoot, uColorMid, smoothstep(0.0,0.6,h)), uColorTip, smoothstep(0.6,1.0,h));
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
                }
            `,
            fragmentShader: `
                varying float vProgress, vAlpha, vOpacity; varying vec3 vColor;
                uniform float uGlobalOpacity, uBass;
                void main() {
                    float alpha = vOpacity * vAlpha * uGlobalOpacity * pow(1.0-vProgress,2.0) * smoothstep(1.0,0.8,vProgress);
                    float core = pow(vProgress,4.0)*(4.0+uBass*1.5) + 0.2*(1.0-vProgress);
                    gl_FragColor = vec4(vColor + core, alpha);
                }
            `,
            transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false
        });
    }

    private getPointMaterial(theme: any) {
        return new THREE.ShaderMaterial({
            uniforms: {
                uTime: { value: 0 }, uBass: { value: 0 }, uTreble: { value: 0 },
                uColor: { value: new THREE.Color(theme.tip) }, uGlobalOpacity: { value: 1.0 }
            },
            vertexShader: `
                uniform float uTime; uniform float uBass; uniform float uTreble;
                attribute float aSize, aBirthTime, aRandom;
                varying float vAlpha, vRandom;
                void main() {
                    vec3 pos = position;
                    pos.x += sin(uTime*8.0+pos.y)*uTreble*0.03; // Even slower jitter
                    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
                    vAlpha = clamp((uTime-aBirthTime)*0.5, 0.0, 1.0);
                    vRandom = aRandom;
                    float breath = sin(uTime*3.0+pos.y*10.0)*0.2+1.0;
                    gl_PointSize = aSize * breath * (1.0+uBass) * (300.0/-mvPos.z) * vAlpha;
                    gl_Position = projectionMatrix * mvPos;
                }
            `,
            fragmentShader: `
                uniform vec3 uColor; uniform float uTreble, uTime, uBass;
                varying float vAlpha, vRandom; uniform float uGlobalOpacity;
                void main() {
                    vec2 coord = gl_PointCoord - 0.5;
                    float dist = length(coord);
                    if (dist > 0.5) discard;
                    
                    // 1. ETHEREAL GAUSSIAN GLOW
                    float glow = exp(-dist * dist * 35.0); // Extreme soft edges
                    float core = exp(-dist * dist * 150.0) * 1.5;
                    
                    // 2. STABLE MULTI-RHYTHM
                    float frequencySplit = step(0.5, fract(vRandom*7.7));
                    float audioReact = mix(uBass, uTreble, frequencySplit);
                    
                    float phase = sin(uTime * 2.5 + vRandom * 100.0) * 0.2 + 1.0;
                    float isSparkle = step(0.98, vRandom);
                    float spark = isSparkle * 1.2 * audioReact * phase; // Reduced multiplier
                    
                    // 3. COLOR & BRIGHTNESS
                    vec3 freqColor = mix(uColor, vec3(1.0, 0.8, 0.5), (1.0 - frequencySplit) * 0.3);
                    float energy = (glow * 0.5 + spark + core * 0.4) * vAlpha * uGlobalOpacity;
                    
                    float intensity = 1.0 - exp(-energy * 1.5);
                    vec3 finalCol = freqColor * intensity;
                    finalCol += vec3(intensity * intensity * core * 0.4);

                    gl_FragColor = vec4(finalCol, intensity * glow); // Multiply alpha by glow for even softer edges
                }
            `,
            transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
        });
    }

    public update(time: number, bass: number, high: number): void {
        this.plants.forEach(group => {
            group.children.forEach(child => {
                const mat = (child as any).material as THREE.ShaderMaterial;
                if (mat && mat.uniforms) {
                    mat.uniforms.uTime.value = time;
                    if (mat.uniforms.uBass) mat.uniforms.uBass.value = bass;
                    if (mat.uniforms.uTreble) mat.uniforms.uTreble.value = high;
                }
            });
            group.rotation.y = Math.sin(time * 0.05) * 0.1;
            if (Math.random() < 0.005) this.maybeSprout(group, time);
        });
    }

    private maybeSprout(group: THREE.Group, time: number) {
        const state = this.plantStates.get(group);
        if (!state || state.nodes.length > 2000) return;
        const matureTips = state.nodes.filter(n => (time - n.birthTime) > n.duration);
        if (matureTips.length === 0) return;
        const tip = matureTips[Math.floor(Math.random() * matureTips.length)];

        const dir = tip.end.clone().sub(tip.start).normalize();
        const axis = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
        const newDir = dir.clone().applyAxisAngle(axis, (Math.random() - 0.5) * 2.0).normalize();
        newDir.y += 0.2; newDir.normalize();

        const newNode: GrowthNode = {
            start: tip.end.clone(),
            end: tip.end.clone().add(newDir.multiplyScalar(tip.start.distanceTo(tip.end) * 0.6)),
            depth: tip.depth + 1, birthTime: time, duration: 5.0 + Math.random() * 5.0,
            isCore: false, isWandering: true, opacity: 0.15
        };
        state.nodes.push(newNode);
        this.appendNode(group, newNode, state.theme);
    }

    private appendNode(group: THREE.Group, node: GrowthNode, theme: any) {
        const nodeGroup = this.createGeometry([node], theme);
        while (nodeGroup.children.length > 0) {
            group.add(nodeGroup.children[0]);
        }
    }

    public removePlant(plant: THREE.Group): void {
        plant.children.forEach(child => {
            if ((child as any).geometry) (child as any).geometry.dispose();
            if ((child as any).material) (child as any).material.dispose();
        });
        this.scene.remove(plant);
        this.plants = this.plants.filter(p => p !== plant);
        this.plantStates.delete(plant);
    }
}
