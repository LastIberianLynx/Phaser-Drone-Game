import Phaser from '../lib/phaser.js';
import { SCENE_KEYS } from '../common/scene-keys.js';
import { ASSET_KEYS } from '../common/assets.js';

export class GameScene extends Phaser.Scene {
  #Car;
  #playerGun;
  #playerCarGunGroup;
  #elapsed = 0;
  #swayOffset = 55;
  #road;
  #lastSway = 0;
  #lastBulletFiredTime;
  #fireInterval = 100;
  #carHealth=3;
  #lockInput;
  #scoreText;

  //scaling of difficulty
  #enemySpeed;
  #spawnDelay;
  #spawnTimer;
  #breathingTween;

  #bulletGroup;
  #enemyGroup;
  #destroyedEnemyGroup;
  #healthContainer;

  #score;

  #ROTATION_SPEED = 0.06;

  #cursorKeys;

  constructor() {
    super({ key: SCENE_KEYS.GAME_SCENE });
  }

  create() {
    // Create road *outside* the container so it won't scale with car+gun

    this.#carHealth = 3; // Reset car health at the start of the game
    this.#score = 0;
    const scoreTextPrefix = this.add.text(10, 10, 'Score: ', {
      fontSize: '16px'}).setDepth(2);
      this.#scoreText = this.add.text(scoreTextPrefix.x + scoreTextPrefix.displayWidth, scoreTextPrefix.y, '0', {
      fontSize: '16px',
    }).setDepth(2);

    this.#healthContainer = this.add.container(this.scale.width / 2,  20, [

      this.add.sprite(0, 0, ASSET_KEYS.HEART, 0).play(ASSET_KEYS.HEART).setDepth(100),
      this.add.sprite(20, 0, ASSET_KEYS.HEART, 0).play(ASSET_KEYS.HEART).setDepth(100),
      this.add.sprite(40, 0, ASSET_KEYS.HEART, 0).play(ASSET_KEYS.HEART).setDepth(100),
    ]).setDepth(100);
      
    this.#road = this.add.tileSprite(this.scale.width / 2, this.scale.height / 2, this.scale.width, this.scale.height, ASSET_KEYS.BACKGROUND_1)
    .setOrigin(0.5)
    .setTileScale(0.5); // Less zoom


    // Create container for car and gun only
    this.#playerCarGunGroup = this.add.container(this.scale.width / 2, this.scale.height / 2);

    // Add car and gun to container
    this.#Car = this.physics.add.image(0, 0, ASSET_KEYS.CAR);
    this.#Car.body.setSize(this.#Car.displayWidth * 0.55, this.#Car.displayHeight * 0.8);
    this.#playerGun = this.add.image(0, 0, ASSET_KEYS.GUN).setScale(0.42);
    this.#playerCarGunGroup.add([this.#Car, this.#playerGun]);

    this.#bulletGroup = this.physics.add.group([]);
    this.#enemyGroup = this.physics.add.group([]);
    this.#destroyedEnemyGroup = this.physics.add.group([]);




    this.#spawnDelay=1250;
    this.#enemySpeed=50;
    this.#spawnTimer = this.time.addEvent({
      delay: this.#spawnDelay,
      callback: this.#spawnEnemy,
      callbackScope: this,
      loop: true,
    });

    //increase difficulty over time
    this.time.addEvent({
      delay: 14000, // every 10 seconds
      callback: this.#increaseDifficulty,
      callbackScope: this,
      loop: true,
    });
    
    this.#lastBulletFiredTime = 0;

    // Breathing scale tween applies only to car+gun container
  this.#breathingTween = this.tweens.add({
    targets: this.#playerCarGunGroup,
    scale: { from: 1, to: 1.02 },
    duration: 100,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });


    this.physics.add.overlap(this.#bulletGroup, this.#enemyGroup, this.#handleBulletAndEnemyCollision,undefined, this);
    this.physics.add.overlap(this.#Car, this.#enemyGroup, this.#handleCarAndEnemyCollision,undefined, this);
    
    
    this.#score=0;
    
    this.#cursorKeys = this.input.keyboard.createCursorKeys();
    this.#lockInput = false;
            this.cameras.main.fadeIn(500);
  }

  update(time, delta) {

    if (this.#lockInput) {
      return; // Prevent any input or updates if locked
    }
    // this.#Car.setTint(0xff00ff, 0xffff00, 0x0000ff, 0xff0000);

    this.#elapsed += delta / 1000;

    // Generate smooth sway offset
    const base = Math.sin(this.#elapsed * 0.4);
    const noise = Math.sin(this.#elapsed * 0.9 + 10) * 0.3 + Math.sin(this.#elapsed * 1.6 + 100) * 0.2;
    const sway = (base + noise) * this.#swayOffset;

    // Apply sway horizontally only to the car+gun container
    this.#playerCarGunGroup.x = this.scale.width / 2 + sway;

    // Calculate sway speed for rotation effect
    const swaySpeed = sway - this.#lastSway;
    this.#Car.rotation = Phaser.Math.DegToRad(swaySpeed * 10);

    this.#lastSway = sway;

    // Gun rotation controlled by cursor keys
    if (this.#cursorKeys.left.isDown) {
      this.#playerGun.rotation -= this.#ROTATION_SPEED;
    } else if (this.#cursorKeys.right.isDown) {
      this.#playerGun.rotation += this.#ROTATION_SPEED;
    }

    // Scroll the road texture vertically independent of car/gun container
    this.#road.tilePositionY -= 4;

    if(Phaser.Input.Keyboard.JustDown(this.#cursorKeys.space) && time > this.#lastBulletFiredTime + this.#fireInterval) {
      this.#fireBullet();
      this.#lastBulletFiredTime = time;
    }
    this.#cleanBullets();
    this.#manageEnemies();

    // pixel perfect rounding
    this.#playerCarGunGroup.x = Math.round(this.#playerCarGunGroup.x);
    this.#playerCarGunGroup.y = Math.round(this.#playerCarGunGroup.y);
    this.#Car.x = Math.round(this.#Car.x);
    this.#Car.y = Math.round(this.#Car.y);
    this.#playerGun.x = Math.round(this.#playerGun.x);
    this.#playerGun.y = Math.round(this.#playerGun.y);
  }

  #cleanBullets() {
        this.#bulletGroup.getChildren().forEach((bullet) => {
      if(bullet.active && (bullet.x < 0 || bullet.x > this.scale.width || bullet.y < 0 || bullet.y > this.scale.height)) {
        bullet.setActive(false).setVisible(false);
      }
    });
  }

  #manageEnemies() {
    this.#enemyGroup.getChildren().forEach((enemy) => {
      if(enemy.active && (enemy.x < -50 || enemy.x > this.scale.width +50 || enemy.y < -50 || enemy.y > this.scale.height +50)) {
        enemy.setActive(false).setVisible(false);
      }
          enemy.rotation = Phaser.Math.Angle.Between(
            enemy.x, enemy.y,
            this.#playerCarGunGroup.x, this.#playerCarGunGroup.y
          );
      // enemy.rotation = Phaser.Math.Angle.Between(enemy.x, enemy.y, this.#Car.x, this.#Car.y);
    });
  } 

  #fireBullet() {
    const x = this.#playerGun.x;
    const y = this.#playerGun.y;
    // ...existing code...
    const tipLocalX = 0;
    const tipLocalY = this.#playerGun.displayHeight * -1 - 60;
    // ...existing code...
    // Transform tip position to world coordinates
    const gunTipWorldPos = this.#playerGun.getWorldTransformMatrix().transformPoint(tipLocalX, tipLocalY);

      // Create a bullet at the gun's tip position
    // const bullet = this.#bulletGroup.create(gunWorldPos.x, gunWorldPos.y, ASSET_KEYS.BULLET);
      const bullet = this.#bulletGroup.getFirstDead(true, gunTipWorldPos.x, gunTipWorldPos.y, ASSET_KEYS.BULLET, 0, true);

      bullet.setActive(true); //necessary to reuse bullets, else it resets them.
      bullet.setVisible(true);
      // bullet.play(ASSET_KEYS.BULLET);
      bullet.enableBody(0);

      bullet.body.setSize(bullet.displayWidth * 0.3, bullet.displayHeight * 0.3);

       // Get velocity from gun rotation
      const velocity = this.physics.velocityFromRotation(this.#playerGun.rotation - Math.PI / 2, 500); // Adjust rotation as needed
      bullet.rotation = this.#playerGun.rotation;

      bullet.setVelocity(velocity.x, velocity.y);

      // Optional: scale and set lifespan or bounds kill
      bullet.setScale(.3);
      bullet.setCollideWorldBounds(false);
      console.log('fireBuller Num in Group: ', this.#bulletGroup.getChildren().length)
    // const velocity = this.physics.velocityFromRotation(, 400);
      this.sound.play(ASSET_KEYS.FX_SHOT, {
      volume: 0.3,
       });
  }

  #spawnEnemy() {
    let x= 0;
    let y = 0;
    const edge = Phaser.Math.Between(0, 3);
    if(edge === 0) {
          x = 0;
          y = Phaser.Math.Between(0, this.scale.height);
    } else if(edge === 1) {
          x = this.scale.width;
          y = Phaser.Math.Between(0, this.scale.height);
    } else if(edge === 2) {
          x = Phaser.Math.Between(0, this.scale.width);
          y = 0;
    } else if(edge === 3) {
          x = Phaser.Math.Between(0, this.scale.width);
          y = this.scale.height;

    }
       const enemy = this.#enemyGroup.getFirstDead(true, x, y, ASSET_KEYS.ASTEROID, 0, true); 
       enemy
       .setActive(true)
        .setVisible(true)
        .enableBody()
        .setScale(Phaser.Math.FloatBetween(0.6, .8))

 

        this.physics.moveTo(enemy, this.scale.width / 2, this.scale.height / 2, this.#enemySpeed); // Move towards center of screen

    enemy.body.setSize(enemy.displayWidth *1.2, enemy.displayHeight *1.2);

        console.log('spawnEnemy Num in Group: ', this.#enemyGroup.getChildren().length);

  }

  #increaseDifficulty() {
    if(this.#spawnDelay > 500) { 
      this.#enemySpeed += 5; // Increase enemy speed
      this.#spawnDelay -= 50; // Decrease spawn delay but not below 500ms

      // Restart the spawn timer with the new delay

        this.#spawnTimer.destroy();
      
      this.#spawnTimer = this.time.addEvent({
        delay: this.#spawnDelay,
        callback: this.#spawnEnemy,
        callbackScope: this,
        loop: true,
      });
    }
    if(this.#enemySpeed < 200) {
      this.#enemySpeed += 5; // Increase enemy speed
    console.log('Difficulty increased: Enemy Speed:', this.#enemySpeed, 'Spawn Delay:', this.#spawnDelay);
    }
  }

  #handleBulletAndEnemyCollision(bullet, enemy) {
    bullet.disableBody();
    enemy.disableBody();
    bullet.setActive(false).setVisible(false);
    enemy.setActive(false).setVisible(false);

    this.#spawnDestroyedEnemy(enemy.x, enemy.y);
    this.#score += 1;
    this.#scoreText.setText(this.#score.toString(10));

  }

  #spawnDestroyedEnemy(x, y) {
    const explosion = this.#destroyedEnemyGroup.getFirstDead(true, x, y, ASSET_KEYS.ASTEROID_EXPLODE, 0, true);
    explosion
      .setActive(true)
      .setVisible(true)
      .setScale(Phaser.Math.FloatBetween(0.4, 0.8))
      .play(ASSET_KEYS.ASTEROID_EXPLODE)

      explosion.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
        explosion.setActive(false).setVisible(false);
      });
    // this.time.delayedCall(1000, () => {
    //   explosion.setActive(false).setVisible(false);
    // });
    this.sound.play(ASSET_KEYS.FX_EXPLOSION, {
      volume: 0.4,
    });
  }

  #handleCarAndEnemyCollision(Car, enemy) {
    enemy.disableBody();
    enemy.setActive(false).setVisible(false);

    this.#spawnDestroyedEnemy(enemy.x, enemy.y);
    this.#damageCar();

    // Optionally, you can restart the game or show a game over screen
    // this.scene.restart(); // Restart the game scene

  }

  #damageCar() {
    this.#carHealth -= 1;
    this.#healthContainer.getAt(this.#carHealth).destroy(); // Remove the heart sprite

    this.sound.play(ASSET_KEYS.FX_EXPLOSION, {
      volume: 0.4,
       });
    this.cameras.main.shake(150, 0.02);
    this.tweens.add({
      targets: this.#Car,
      scaleX: 1.1,
      scaleY: .9,
      duration:100,
      ease:Phaser.Math.Easing.Quadratic.InOut,
      yoyo:true,
      })

    if(this.#carHealth <= 0) {
      // Darken the car to look burned
      this.#gameOver();
    }
  }
  #gameOver() {
       this.#lockInput = true;
       if (this.#breathingTween) {
          this.#breathingTween.stop();
        }
    // this.#Car.setTint(0x444444); // dark gray tint
    // this.#playerGun.setTint(0x552200); // dark brownish-red
    this.#Car.setActive(false).setVisible(false);
    this.#Car.disableBody();
    this.#playerGun.setVisible(false);
    this.#spawnDestroyedEnemy(this.#Car.x, this.#Car.y);
    this.cameras.main.fadeOut(500);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start(SCENE_KEYS.GAME_OVER_SCENE, { score: this.#score });
    });

  }
}
