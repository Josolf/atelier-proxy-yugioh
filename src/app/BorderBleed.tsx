import React from "react";
import { edgeBleedPatches } from "../domain.mjs";

export function BorderBleed({ rect, url, bleed, rotation, id }: any) {
  if (!url) return null;
  return (
    <g>
      <defs>
        <image
          id={id}
          href={url}
          width="1"
          height="1"
          preserveAspectRatio="none"
          transform={rotation ? "rotate(180 .5 .5)" : undefined}
        />
      </defs>
      {edgeBleedPatches(rect, bleed, rotation).map(
        ({ rect: d, source: s }, i) => (
          <svg
            key={i}
            {...d}
            viewBox={`${s.x} ${s.y} ${s.width} ${s.height}`}
            preserveAspectRatio="none"
            overflow="hidden"
          >
            <use href={`#${id}`} />
          </svg>
        ),
      )}
    </g>
  );
}
