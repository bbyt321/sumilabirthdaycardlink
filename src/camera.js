import * as THREE from 'three';
import {harbourFireworks} from './operation/events/schedule.js';

export const views = {
  wide: { fov: 66, distance: 2.24, shoulder: .49, lift: .70 },
  extra: { fov: 73, distance: 2.4, shoulder: .55, lift: .77 },
  classic: { fov: 56, distance: 1.7, shoulder: 0, lift: 0 }
};

export const clampPitch = angle => THREE.MathUtils.clamp(angle, -.26, 1.04);

// Interpolate in the rotating camera frame. Even an instant half-turn keeps
// the boom behind the player and the view aligned with movement and firing.
export class FollowCamera {
  anchor = new THREE.Vector3();
  offset = new THREE.Vector3();
  clearance = 1;

  update(game, dt, stopCamera) {
    if(game.festivals?.celebrating){
      // Keep the player's place while the same camera overlooks the launch pads.
      const {camera,buildings}=game;
      const progress=THREE.MathUtils.smoothstep(game.time-game.festivals.finaleAt,0,7);
      const balcony=buildings.room?.isHome;
      const fov=balcony?31:47;
      if(camera.fov!==fov||camera.zoom!==1){
        camera.fov=fov;camera.zoom=1;camera.updateProjectionMatrix();
      }
      if(balcony){
        camera.position.set(0,1.6,-5.5);
        camera.lookAt(0,1.66,-6.5);
      }else{
        const {x,z}=harbourFireworks;
        camera.position.set(x-371+45*progress,34+16*progress,z+218+18*progress);
        camera.lookAt(x,105,z);
      }
      return;
    }
    const {camera, player, cameraYaw, cameraPitch, cameraDistance} = game;
    const ride = player.userData.mounted;
    const photo = document.body.classList.contains('photo-mode');
    const view = photo ? views.classic : views[game.state.cameraView];
    const distance = ride ? 7.7 : cameraDistance + (game.shark.visible ? .27 : 0);
    const scale = Math.min(1, cameraDistance / view.distance);
    const zoom = photo ? game.photoZoom : 1;
    // Raise the lens above promenade rails as the player zooms into the skyline.
    const lift = (ride ? (view.lift ? .84 : 0) : view.lift * scale)
      + 2.05 * THREE.MathUtils.smoothstep(zoom,1,2);
    const side = ride ? 0 : view.shoulder * scale;
    const target = this.anchor.copy(player.position);
    target.y += ride ? (ride.userData.isBoat ? 1.74 : 1.2) : (game.dog.visible ? .30 : .23);
    target.y = Math.max(-.20, target.y);

    const snap = dt >= 1;
    const blend = snap ? 1 : 1 - Math.exp(-11 * dt);
    this.offset.x += (side - this.offset.x) * blend;
    this.offset.y += (lift - this.offset.y) * blend;
    this.offset.z += (distance - this.offset.z) * blend;
    if (camera.fov !== view.fov || camera.zoom !== zoom) {
      camera.fov = view.fov;
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
    }
    const pitch = cameraPitch + (view.lift || photo ? 0 : Math.atan2(ride ? .64 : .135, distance));
    camera.rotation.set(-pitch, cameraYaw, 0, 'YXZ');
    const eye = camera.position.copy(this.offset).applyQuaternion(camera.quaternion).add(target);
    eye.y = Math.max(.22, eye.y);
    const length = eye.distanceTo(target);
    const limit = stopCamera(target, eye) ? eye.distanceTo(target) / length : 1;
    this.clearance = Math.min(limit, this.clearance + (1 - this.clearance) * blend);
    // Retract immediately at a wall, ease back out when the path clears.
    if (this.clearance < limit) eye.lerp(target, 1 - this.clearance / limit);
    const close = THREE.MathUtils.smoothstep(eye.distanceTo(target), .1, 1.1);
    if (close < 1) {
      eye.y += (1 - close) * .97;
      const horizontal = Math.hypot(eye.x - target.x, eye.z - target.z);
      camera.rotation.x = -(pitch * close + Math.atan2(eye.y - target.y, horizontal) * (1 - close));
    }
  }
}
