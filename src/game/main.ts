import { AUTO, Game, Scale } from 'phaser';
import { BootScene } from './scenes/BootScene';
import { MapViewerScene } from './scenes/MapViewerScene';
import { MapViewerUIScene } from './scenes/MapViewerUIScene';

//  Meilenstein 0: nur Karten-Betrachter. Spielszenen folgen ab Meilenstein 1.
const config: Phaser.Types.Core.GameConfig = {
    type: AUTO,
    title: 'Get the Food! Regensburg Edition',
    parent: 'game-container',
    backgroundColor: '#0f0f14',
    pixelArt: true,
    scale: {
        mode: Scale.RESIZE,
        width: '100%',
        height: '100%'
    },
    input: {
        activePointers: 3
    },
    scene: [
        BootScene,
        MapViewerScene,
        MapViewerUIScene
    ]
};

const StartGame = (parent: string) => {

    return new Game({ ...config, parent });

}

export default StartGame;
