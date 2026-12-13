import { Matrix4 } from "three";
import type { Observer } from "@/types/astronomy";
import { skyBasis } from "@/lib/astronomy/coordinates";

export function skyOrientation(observer: Observer, date = new Date(observer.date), out = new Matrix4()) {
  const [a, b, c] = skyBasis(observer, date);
  return out.set(
    a.x, b.x, c.x, 0,
    a.y, b.y, c.y, 0,
    a.z, b.z, c.z, 0,
    0, 0, 0, 1,
  );
}
