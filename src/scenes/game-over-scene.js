import Phaser from '../lib/phaser.js';
import { SCENE_KEYS } from '../common/scene-keys.js';
import { ASSET_KEYS } from '../common/assets.js';


export class GameOverScene extends Phaser.Scene {
    #score;
      constructor() {
    super({ 
        key: SCENE_KEYS.GAME_OVER_SCENE,
    });
}

    init(data) {
        this.#score = data.score; // Default to 0 if no score is provided
    }
    create(){

    this.add.tileSprite(this.scale.width / 2, this.scale.height / 2, this.scale.width, this.scale.height, ASSET_KEYS.BACKGROUND_1)
    .setOrigin(0.5)
    .setTileScale(0.5); 
        this.add.text(this.scale.width/2, 100, 'Game Over', {
            fontSize: '32px',

        }).setOrigin(0.5);

        this.add.text(this.scale.width/2, 200, `Score: ${this.#score}`, {
            fontSize: '32px',

        }).setOrigin(0.5);

        this.add.text(this.scale.width/2, 300, 'Click to Restart', {
        fontSize: '24px',
                
        }).setOrigin(0.5);

        this.input.once(Phaser.Input.Events.POINTER_DOWN, () => {
                this.cameras.main.fadeOut(500);
                this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
                  this.scene.start(SCENE_KEYS.GAME_SCENE);
                });
            

        });
        this.cameras.main.fadeIn(500);
    }
}