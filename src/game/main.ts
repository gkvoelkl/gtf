import { AUTO, Game, Scale } from 'phaser';
import { BootScene } from './scenes/BootScene';
import { GameOverScene } from './scenes/GameOverScene';
import { GameScene } from './scenes/GameScene';
import { MapViewerScene } from './scenes/MapViewerScene';
import { MapViewerUIScene } from './scenes/MapViewerUIScene';
import { UIScene } from './scenes/UIScene';

//  Meilenstein 2: Spielschleife Bestellen -> Überfallen -> Liefern. Karten-Betrachter über `?viewer`.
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
        GameScene,
        UIScene,
        GameOverScene,
        MapViewerScene,
        MapViewerUIScene
    ]
};

const StartGame = (parent: string) => {

    return new Game({ ...config, parent });

}

export default StartGame;
