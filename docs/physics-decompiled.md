# Supreme Duelist Stickman 4.0.5: decompiled movement

Recovered from `libil2cpp.so` with `tools/il2cpp`. Names come from `global-metadata.dat`.
Obfuscated helpers are left out, and `PlayerDirection.brf` is a decoy copy with junk constants.
Serialized values come from the AI stickman prefab ("AI Dagg", mapgroup bundle) and the
`GameManager` PlayerPrefs defaults. The port is in `src/game/stickman.js`.

## Rig (prefab)
Masses: Tete (head), Corps and Corps 2 (torso), cuisse (thighs) and pied (shins) are 1.0 each;
bras (arms) and main (hands) are 0.2. bout2 (hand tip) is 0.1. Melee weapons weigh 0.05-0.2 and
guns 0.3. Gravity scale is 1.5 and angular drag 0.05.
Corps is welded to Tete. The arms hang from Tete. The weapon is welded to bout, and bout hinges
freely on main 1.

## humCont.Update (every frame)
```
pd.JoystickTouch = joystick.IsTouching
pd.direction     = joystick.GetInputDirection()
pd.directionJoy  = pd.direction * 4
pd.direction    += (Devx, Devy)
pd.direction     = normalize(pd.direction) * pd.ability     // ability is set to 1 while moving
if |directionJoy| > 0: pd.dirPower = pd.direction
```

## PlayerDirection.FixedUpdate
```
stunBras /= 1.4
if DirectionHaut == 0 and gravity:                // airborne for more than ColTime
    GravityForce += 0.3
    AvanceCorps(Corps 2).AddForce(GravityForce * Vector2.down)
if not GameManager.EnergyShield:
    if directionJoy.y >= -0.75: if GoDown: cie(true)
    elif GoUp and ColTime >= 81: cie(false)
ColTime -= 1
if ColTime >= 0: DirectionHaut = 1; if GameManager.Gravity: GravityForce = 9.81
else:            DirectionHaut = 0
if stunBras <= 1 and direction != 0:
    bout.MovePosition(bout.position + direction * speed(20) * PauseCherche * dt)
    bout.AddForce(Corps2.velocity)
    ability = 1
```

## PlayerDirection.cie(down)
```
corps[0].enabled = down; every pied / jambe .enabled = down
if down:  corp limits ±25, hip limits ±50;  GoDown = false, GoUp = true
else:     corp limits ±90, hip limits ±90;  GoDown = true,  GoUp = false
          if not GoDownTime and ColTime >= 81:
              tete.AddForce(direction * 30, Impulse); corps.AddForce(direction * 15, Impulse)
              GoDownTime = true; Invoke(TimeRetriveGoDown, 2)
```

## Equilibre.FixedUpdate (Corps and Corps 2)
```
if stun < 1: rb.MoveRotation(rb.rotation + revSpeed * dt)
else:        stun = (stun - 1) / 1.1
rot = transform.rotation.z
revSpeed = rot * -5000
```

## Jambe.FixedUpdate (each thigh; POWER 7, revSpeed 700)
```
anglejambe = hip.jointAngle
rb.MoveRotation(rb.rotation + revSpeed * direction * dt)
knee limits: stick.x > 0.1 -> (0, 90); stick.x < -0.1 -> (-90, 0);
             stick.x == 0 -> state 1: (-40, 0), state 2: (0, 40)
state 1: direction = -1; state 2: direction = +1; time++
  after 3 steps, if both legs share a state, the one that rotated further swaps
  while |stick.x| > 0.4: swap when one thigh passes +45 and the other passes -45 (scissor gait)
```

## Pied (each shin; puissanceJump 5)
```
OnCollisionEnter2D(ground tag): jump.y = puissanceJump + 5.5; haut = true; TimeControll = 0; pd.ColTime = 100
OnCollisionEnter2D(other tag):  jump.y = 25; haut = true; TimeControll = 85; pd.ColTime = 100
OnCollisionExit2D:              haut = false; pd.ColTime = 100
FixedUpdate: if haut: rb.MovePosition(rb.position + jump * dt)
             if ++TimeControll >= 101: haut = false
```

## PlayerAbility.FixedUpdate (jump and shield)
```
JUMP_TIME = (int)GameManager.jumpTime  (PlayerPrefs default 30 steps)
JUMP_FORCE = GameManager.jumpForce     (PlayerPrefs default 175)
if -0.8 <= direction.y <= 0.7: jumpTime = 0             (charge bar hidden)
if ColTime > JUMP_TIME or jumpTime > 0:
    if direction.y > 0.7:
        if stop: jumpTime += 1                          (charge bar fills)
        if jumpTime == JUMP_TIME:
            Corps.AddForce(JUMP_FORCE * direction, Impulse); ColTime = 0; stop = false
EnergyShield setting: holding direction.y < -0.8 for 45 steps raises the shield instead.
```

## Deviations in the port ([TUNED])
- MovePosition / MoveRotation are emulated by setting the body velocity each step.
- Ground contact counts only when the contact normal points up, so feet don't stick to ceilings.
- When standing still, each thigh's push direction is chosen by which side its foot is on. This
  avoids a folded-leg pose that otherwise kept the torso tilted after stopping.
- Weapons have low ground friction so long weapons skid instead of propping up the body.
- Fighters run at the game's own scale. Arenas and the camera are 2x larger (`ARENA_SCALE`).
