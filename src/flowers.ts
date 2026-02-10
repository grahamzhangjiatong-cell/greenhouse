import * as THREE from 'three';
import { gsap } from 'gsap';

export class FlowerField {
    private scene: THREE.Scene;
    private group: THREE.Group;
    private flowerCount = 80;

    constructor(scene: THREE.Scene) {
        this.scene = scene;
        this.group = new THREE.Group();
        this.scene.add(this.group);
    }

    public grow(): void {
        const petalColors = [0xff69b4, 0xff85a2, 0xffb6c1, 0xec407a, 0xf48fb1];

        for (let i = 0; i < this.flowerCount; i++) {
            const angle = Math.random() * Math.PI * 2;
            const r = 2 + Math.sqrt(Math.random()) * 12;
            const x = Math.cos(angle) * r;
            const z = Math.sin(angle) * r;

            const flower = this.createFlower(petalColors[Math.floor(Math.random() * petalColors.length)]);
            flower.position.set(x, 0, z);
            flower.rotation.y = Math.random() * Math.PI * 2;
            flower.scale.set(0, 0, 0);

            this.group.add(flower);

            gsap.to(flower.scale, {
                x: 1, y: 1, z: 1,
                duration: 1.5,
                delay: Math.random() * 2,
                ease: "back.out(2)"
            });
        }
    }

    private createFlower(color: number): THREE.Group {
        const group = new THREE.Group();
        const petalCount = 6;
        const petalGeo = new THREE.SphereGeometry(0.15, 8, 8);
        const petalMat = new THREE.MeshStandardMaterial({
            color: color,
            emissive: color,
            emissiveIntensity: 0.2
        });

        for (let i = 0; i < petalCount; i++) {
            const petal = new THREE.Mesh(petalGeo, petalMat);
            const a = (i / petalCount) * Math.PI * 2;
            petal.position.set(Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1);
            petal.scale.set(1.5, 0.2, 0.8);
            petal.rotation.z = Math.PI * 0.1;
            petal.rotation.y = -a;
            group.add(petal);
        }

        const centerGeo = new THREE.SphereGeometry(0.08, 8, 8);
        const centerMat = new THREE.MeshBasicMaterial({ color: 0xffff00 });
        const center = new THREE.Mesh(centerGeo, centerMat);
        center.position.y = 0.05;
        group.add(center);

        return group;
    }
}
