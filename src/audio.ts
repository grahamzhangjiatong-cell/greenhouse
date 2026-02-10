import * as THREE from 'three';

export interface AudioAnalysis {
    bass: number;
    mid: number;
    high: number;
    level: number;
}

export class AudioEngine {
    private listener: THREE.AudioListener;
    private sound: THREE.Audio;
    private analyser: THREE.AudioAnalyser | null = null;
    private ready = false;
    private playRequested = false; // Flag to play as soon as loading finishes

    constructor() {
        this.listener = new THREE.AudioListener();
        this.sound = new THREE.Audio(this.listener);
    }

    public getListener(): THREE.AudioListener {
        return this.listener;
    }

    public async load(url: string): Promise<void> {
        const loader = new THREE.AudioLoader();
        return new Promise((resolve, reject) => {
            loader.load(url, (buffer) => {
                this.sound.setBuffer(buffer);
                this.sound.setLoop(true);
                this.sound.setVolume(0.5);
                this.analyser = new THREE.AudioAnalyser(this.sound, 512);
                this.ready = true;

                // If user clicked while we were loading, start playing now
                if (this.playRequested) {
                    this.play();
                }

                resolve();
            }, undefined, reject);
        });
    }

    public play(): void {
        this.playRequested = true; // Mark as wanting to play
        if (this.ready) {
            if (this.sound.context.state === 'suspended') {
                this.sound.context.resume();
            }
            if (!this.sound.isPlaying) {
                this.sound.play();
            }
        }
    }

    public pause(): void {
        if (this.sound.isPlaying) {
            this.sound.pause();
        }
    }

    public getAnalysis(): AudioAnalysis {
        if (!this.analyser) {
            return { bass: 0, mid: 0, high: 0, level: 0 };
        }

        const data = this.analyser.getFrequencyData();

        let bass = 0;
        for (let i = 0; i < 10; i++) bass += data[i];
        bass /= 10;

        let mid = 0;
        for (let i = 10; i < 40; i++) mid += data[i];
        mid /= 30;

        let high = 0;
        for (let i = 40; i < 100; i++) high += data[i];
        high /= 60;

        const level = (bass + mid + high) / 3;

        return {
            bass: Math.pow(bass / 255, 1.5),
            mid: Math.pow(mid / 255, 1.5),
            high: Math.pow(high / 255, 1.5),
            level: level / 255
        };
    }

    public isReady(): boolean {
        return this.ready;
    }
}
