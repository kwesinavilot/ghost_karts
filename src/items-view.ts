// Thin Three.js rendering of shells and oil slicks. Meshes are pooled and reused.
import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, SphereGeometry, type Scene } from 'three';
import type { ItemSystem } from './items';
import { OIL_RADIUS } from './constants';

export class ItemView {
  private readonly group = new Group();
  private readonly shells: Mesh[] = [];
  private readonly oils: Mesh[] = [];
  private readonly geos = [new SphereGeometry(0.9, 10, 8), new CylinderGeometry(OIL_RADIUS, OIL_RADIUS, 0.05, 20)];
  private readonly mats = [new MeshBasicMaterial({ color: 0x38e07a }), new MeshBasicMaterial({ color: 0x14101c })];

  constructor(private readonly sys: ItemSystem, private readonly scene: Scene) {
    for (let i = 0; i < sys.shells.length; i++) {
      const m = new Mesh(this.geos[0], this.mats[0]);
      m.visible = false;
      this.shells.push(m);
      this.group.add(m);
    }
    for (let i = 0; i < sys.oils.length; i++) {
      const m = new Mesh(this.geos[1], this.mats[1]);
      m.visible = false;
      m.position.y = 0.13;
      this.oils.push(m);
      this.group.add(m);
    }
    scene.add(this.group);
  }

  update(time: number): void {
    for (let i = 0; i < this.shells.length; i++) {
      const s = this.sys.shells[i];
      const m = this.shells[i];
      m.visible = s.active;
      if (s.active) {
        m.position.set(s.x, 0.9 + Math.sin(time * 20 + i) * 0.1, s.z);
        m.rotation.y = time * 10;
      }
    }
    for (let i = 0; i < this.oils.length; i++) {
      const o = this.sys.oils[i];
      const m = this.oils[i];
      m.visible = o.active;
      if (o.active) m.position.set(o.x, 0.13, o.z);
    }
  }

  dispose(): void {
    this.scene.remove(this.group);
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}
