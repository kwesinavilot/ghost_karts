// Chase camera and menu orbit. Math helpers are pure; the rig reuses scalars and allocates nothing per frame.
import type { PerspectiveCamera } from 'three';
import {
  CAM_DIST,
  CAM_DIST_BOOST,
  CAM_DIST_SPEED,
  CAM_DRIFT_VEL_BLEND,
  CAM_FOV_BASE,
  CAM_FOV_BOOST,
  CAM_FOV_RATE,
  CAM_FOV_SPEED,
  CAM_LOOK_AHEAD,
  CAM_MENU_DIST,
  CAM_MENU_SPEED,
  CAM_MIN_DIST,
  CAM_MIN_Y,
  CAM_PULLBACK,
  CAM_RATE,
  CAM_SHAKE,
  CAM_UP,
  CAM_VEL_BLEND,
  TOP_SPEED,
} from './constants';

export function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Follow distance: 8.5 plus up to 1.5 with speed plus 1.5 under boost (0..1 blend). */
export function chaseDistance(speed: number, boostBlend: number, pull: number): number {
  const sp = Math.min(1, Math.abs(speed) / TOP_SPEED);
  return CAM_DIST + CAM_DIST_SPEED * sp + CAM_DIST_BOOST * boostBlend + CAM_PULLBACK * pull;
}

/** Field of view: 62 plus up to 10 with speed plus 10 under boost. */
export function chaseFov(speed: number, boostBlend: number): number {
  const sp = Math.min(1, Math.abs(speed) / (TOP_SPEED * 1.38));
  return CAM_FOV_BASE + CAM_FOV_SPEED * sp + CAM_FOV_BOOST * boostBlend;
}

/** Keep the camera above the ground. */
export function clampCameraY(y: number): number {
  return y < CAM_MIN_Y ? CAM_MIN_Y : y;
}

export interface CameraTarget {
  x: number;
  z: number;
  h: number;
  vx: number;
  vz: number;
  speed: number;
  boost: number;
  drifting: number;
}

export class CameraRig {
  viewAngle = 0;
  x = 0;
  y = CAM_UP;
  z = 0;
  fov = CAM_FOV_BASE;
  boostBlend = 0;
  pull = 0;
  orbit = 0;
  private shake = 0;

  /** Jump straight to the chase position with no easing. */
  snap(k: CameraTarget): void {
    this.viewAngle = k.h;
    const d = chaseDistance(0, 0, 0);
    this.x = k.x - Math.sin(k.h) * d;
    this.z = k.z - Math.cos(k.h) * d;
    this.y = CAM_UP;
    this.boostBlend = 0;
    this.pull = 0;
  }

  update(cam: PerspectiveCamera, k: CameraTarget, dt: number, mode: 'chase' | 'orbit', pullBack: boolean): void {
    if (mode === 'orbit') {
      this.orbit += dt * CAM_MENU_SPEED;
      this.x = k.x + Math.sin(this.orbit) * CAM_MENU_DIST;
      this.z = k.z + Math.cos(this.orbit) * CAM_MENU_DIST;
      this.y = 3.2;
      cam.position.set(this.x, this.y, this.z);
      cam.lookAt(k.x, 0.9, k.z);
      this.viewAngle = k.h;
      this.applyFov(cam, CAM_FOV_BASE, 1);
      return;
    }
    const a = 1 - Math.exp(-CAM_RATE * dt);
    const moving = k.speed > 3 && Math.hypot(k.vx, k.vz) > 3;
    let target = k.h;
    if (moving) {
      const blend = k.drifting ? CAM_DRIFT_VEL_BLEND : CAM_VEL_BLEND;
      target = k.h + wrapAngle(Math.atan2(k.vx, k.vz) - k.h) * blend;
    }
    this.viewAngle += wrapAngle(target - this.viewAngle) * a;
    this.boostBlend += ((k.boost > 0 ? 1 : 0) - this.boostBlend) * (1 - Math.exp(-4 * dt));
    this.pull += ((pullBack ? 1 : 0) - this.pull) * (1 - Math.exp(-2 * dt));

    const dist = chaseDistance(k.speed, this.boostBlend, this.pull);
    const sv = Math.sin(this.viewAngle);
    const cv = Math.cos(this.viewAngle);
    this.x += (k.x - sv * dist - this.x) * a;
    this.z += (k.z - cv * dist - this.z) * a;
    this.y += (CAM_UP + this.pull * 2 - this.y) * a;

    // Never sit closer than CAM_MIN_DIST to the kart, so the camera stays out of the model.
    let dx = this.x - k.x;
    let dz = this.z - k.z;
    const d = Math.hypot(dx, dz);
    if (d < CAM_MIN_DIST) {
      if (d < 1e-6) {
        dx = -sv;
        dz = -cv;
      } else {
        dx /= d;
        dz /= d;
      }
      this.x = k.x + dx * CAM_MIN_DIST;
      this.z = k.z + dz * CAM_MIN_DIST;
    }

    this.shake += dt * 60;
    const amp = CAM_SHAKE * this.boostBlend;
    cam.position.set(this.x + Math.sin(this.shake * 1.3) * amp, clampCameraY(this.y + Math.cos(this.shake) * amp), this.z + Math.sin(this.shake * 0.9) * amp);
    cam.lookAt(k.x + sv * CAM_LOOK_AHEAD, 1.2, k.z + cv * CAM_LOOK_AHEAD);
    this.applyFov(cam, chaseFov(k.speed, this.boostBlend), 1 - Math.exp(-CAM_FOV_RATE * dt));
  }

  private applyFov(cam: PerspectiveCamera, target: number, k: number): void {
    this.fov += (target - this.fov) * k;
    if (Math.abs(cam.fov - this.fov) > 0.01) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
  }
}
