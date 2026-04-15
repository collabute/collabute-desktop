import { motion, useReducedMotion } from "framer-motion";
import { useMemo } from "react";

/**
 * Number of cubes in the animation.
 * 8 cubes form a 2×2×2 grid when assembled — enough for visual richness,
 * few enough to stay performant on any hardware.
 */
/** Duration of one full scatter → assemble → hold → scatter cycle (seconds). */
const CYCLE_DURATION = 4.2;

/** How long cubes hold in formation before scattering again (fraction of cycle). */
const HOLD_FRACTION = 0.18;

/** Cube edge length in px. */
const CUBE_SIZE = 18;

/** Gap between cubes when assembled (px). */
const GRID_GAP = 6;

/** Subtle camera-like orbit applied to the whole scene (degrees). */
const SCENE_ROTATE_X = -18;
const SCENE_ROTATE_Y_RANGE = 25;

/**
 * Each cube's assembled position in a 2×2×2 grid, centered at origin.
 * Also stores a unique scattered position for organic drift.
 */
interface CubeConfig {
  /** Grid position (assembled state) */
  gridX: number;
  gridY: number;
  gridZ: number;
  /** Scattered position — random offset from center */
  scatterX: number;
  scatterY: number;
  scatterZ: number;
  /** Random rotation offsets for scattered state */
  scatterRotX: number;
  scatterRotY: number;
  scatterRotZ: number;
  /** Per-cube animation delay for stagger */
  delay: number;
  /** Unique hue shift for subtle color variation */
  hueShift: number;
  /** Scale variation */
  scale: number;
}

function buildCubeConfigs(seed: number): CubeConfig[] {
  // Deterministic pseudo-random for consistent renders
  const rand = (i: number) => {
    const x = Math.sin(seed + i * 9301 + 49297) * 49979;
    return x - Math.floor(x);
  };

  const configs: CubeConfig[] = [];

  let idx = 0;
  for (let gz = 0; gz < 2; gz++) {
    for (let gy = 0; gy < 2; gy++) {
      for (let gx = 0; gx < 2; gx++) {
        const r = (offset: number) => rand(idx * 7 + offset);
        configs.push({
          gridX: (gx - 0.5) * (CUBE_SIZE + GRID_GAP),
          gridY: (gy - 0.5) * (CUBE_SIZE + GRID_GAP),
          gridZ: (gz - 0.5) * (CUBE_SIZE + GRID_GAP),
          scatterX: (r(0) - 0.5) * 120,
          scatterY: (r(1) - 0.5) * 100,
          scatterZ: (r(2) - 0.5) * 60,
          scatterRotX: (r(3) - 0.5) * 360,
          scatterRotY: (r(4) - 0.5) * 360,
          scatterRotZ: (r(5) - 0.5) * 360,
          delay: idx * 0.06,
          hueShift: r(6) * 30 - 15,
          scale: 0.8 + r(7) * 0.4,
        });
        idx++;
      }
    }
  }
  return configs;
}

/**
 * A single 3D cube built from 6 CSS faces.
 * Uses preserve-3d to create actual depth — not a flat illusion.
 */
function Cube3D({
  size,
  hueShift,
  accentColor,
}: {
  size: number;
  hueShift: number;
  accentColor: string;
}) {
  const half = size / 2;
  const radius = size * 0.18;

  // Face definitions: transform to position each side of the cube
  const faces: { transform: string; opacity: number; zIndex: number }[] = [
    // Front
    {
      transform: `translateZ(${half}px)`,
      opacity: 1,
      zIndex: 6,
    },
    // Back
    {
      transform: `translateZ(${-half}px) rotateY(180deg)`,
      opacity: 0.6,
      zIndex: 1,
    },
    // Right
    {
      transform: `translateX(${half}px) rotateY(90deg)`,
      opacity: 0.85,
      zIndex: 4,
    },
    // Left
    {
      transform: `translateX(${-half}px) rotateY(-90deg)`,
      opacity: 0.7,
      zIndex: 3,
    },
    // Top
    {
      transform: `translateY(${-half}px) rotateX(90deg)`,
      opacity: 0.95,
      zIndex: 5,
    },
    // Bottom
    {
      transform: `translateY(${half}px) rotateX(-90deg)`,
      opacity: 0.55,
      zIndex: 2,
    },
  ];

  return (
    <div
      style={{
        width: size,
        height: size,
        position: "relative",
        transformStyle: "preserve-3d",
      }}
    >
      {faces.map((face, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            width: size,
            height: size,
            borderRadius: radius,
            transform: face.transform,
            backfaceVisibility: "hidden",
            background: `linear-gradient(
              135deg,
              color-mix(in oklch, ${accentColor} 85%, white 15%) 0%,
              ${accentColor} 50%,
              color-mix(in oklch, ${accentColor} 80%, black 20%) 100%
            )`,
            opacity: face.opacity,
            filter: `hue-rotate(${hueShift}deg)`,
            border: `0.5px solid color-mix(in srgb, ${accentColor} 40%, transparent)`,
            boxShadow: `inset 0 1px 2px rgba(255,255,255,0.12), inset 0 -1px 2px rgba(0,0,0,0.15)`,
          }}
        />
      ))}
    </div>
  );
}

/**
 * Animated 3D cubes that scatter freely, then converge into a 2×2×2 grid formation.
 * Pure CSS 3D transforms + Framer Motion springs — no WebGL, renders on first frame.
 */
export function LoadingCubes({
  message = "Loading...",
  accentColor = "var(--accent)",
}: {
  message?: string;
  accentColor?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const cubes = useMemo(() => buildCubeConfigs(42), []);

  // Timing keyframes (fractions of CYCLE_DURATION)
  const assembleEnd = 0.38;
  const holdEnd = assembleEnd + HOLD_FRACTION;

  if (prefersReducedMotion) {
    return (
      <div className="flex h-full items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 10,
              background: accentColor,
              opacity: 0.6,
            }}
          />
          <p className="text-sm text-muted-foreground">{message}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-8">
        {/* 3D Scene container */}
        <div
          style={{
            width: 160,
            height: 160,
            perspective: 600,
            perspectiveOrigin: "50% 50%",
          }}
        >
          {/* Scene — slow orbiting rotation for camera-like drift */}
          <motion.div
            style={{
              width: "100%",
              height: "100%",
              transformStyle: "preserve-3d",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
            animate={{
              rotateX: [
                SCENE_ROTATE_X,
                SCENE_ROTATE_X - 4,
                SCENE_ROTATE_X,
                SCENE_ROTATE_X + 3,
                SCENE_ROTATE_X,
              ],
              rotateY: [
                -SCENE_ROTATE_Y_RANGE,
                0,
                SCENE_ROTATE_Y_RANGE,
                0,
                -SCENE_ROTATE_Y_RANGE,
              ],
            }}
            transition={{
              duration: CYCLE_DURATION * 2.5,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          >
            {/* Cubes */}
            {cubes.map((cube, i) => (
              <motion.div
                key={i}
                style={{
                  position: "absolute",
                  transformStyle: "preserve-3d",
                  willChange: "transform",
                }}
                animate={{
                  x: [
                    cube.scatterX,
                    cube.gridX,
                    cube.gridX,
                    cube.scatterX * 0.7,
                    cube.scatterX,
                  ],
                  y: [
                    cube.scatterY,
                    cube.gridY,
                    cube.gridY,
                    cube.scatterY * 0.8,
                    cube.scatterY,
                  ],
                  z: [
                    cube.scatterZ,
                    cube.gridZ,
                    cube.gridZ,
                    cube.scatterZ * 0.6,
                    cube.scatterZ,
                  ],
                  rotateX: [
                    cube.scatterRotX,
                    0,
                    0,
                    cube.scatterRotX * 0.5,
                    cube.scatterRotX,
                  ],
                  rotateY: [
                    cube.scatterRotY,
                    0,
                    0,
                    cube.scatterRotY * 0.6,
                    cube.scatterRotY,
                  ],
                  rotateZ: [
                    cube.scatterRotZ,
                    0,
                    0,
                    cube.scatterRotZ * 0.4,
                    cube.scatterRotZ,
                  ],
                  scale: [cube.scale, 1, 1, cube.scale, cube.scale],
                }}
                transition={{
                  duration: CYCLE_DURATION,
                  repeat: Infinity,
                  ease: [0.34, 1.12, 0.64, 1],
                  times: [0, assembleEnd, holdEnd, 0.88, 1],
                  delay: cube.delay,
                }}
              >
                {/* Shadow — fake ground shadow for depth grounding */}
                <motion.div
                  style={{
                    position: "absolute",
                    width: CUBE_SIZE * 1.2,
                    height: CUBE_SIZE * 0.3,
                    left: -CUBE_SIZE * 0.1,
                    bottom: -CUBE_SIZE * 1.1,
                    borderRadius: "50%",
                    background: `radial-gradient(ellipse, rgba(0,0,0,0.18) 0%, transparent 70%)`,
                    filter: "blur(3px)",
                    transformStyle: "flat",
                    pointerEvents: "none",
                  }}
                  animate={{
                    opacity: [0.3, 0.7, 0.7, 0.3, 0.3],
                    scaleX: [1.3, 1, 1, 1.3, 1.3],
                  }}
                  transition={{
                    duration: CYCLE_DURATION,
                    repeat: Infinity,
                    times: [0, assembleEnd, holdEnd, 0.88, 1],
                    delay: cube.delay,
                  }}
                />
                <Cube3D
                  size={CUBE_SIZE}
                  hueShift={cube.hueShift}
                  accentColor={accentColor}
                />
              </motion.div>
            ))}

            {/* Center glow — visible during assembled state */}
            <motion.div
              style={{
                position: "absolute",
                width: 60,
                height: 60,
                borderRadius: "50%",
                background: `radial-gradient(circle, color-mix(in srgb, ${accentColor} 15%, transparent) 0%, transparent 70%)`,
                filter: "blur(12px)",
                pointerEvents: "none",
                transformStyle: "flat",
              }}
              animate={{
                opacity: [0, 0.8, 0.8, 0, 0],
                scale: [0.5, 1.1, 1.1, 0.5, 0.5],
              }}
              transition={{
                duration: CYCLE_DURATION,
                repeat: Infinity,
                times: [0, assembleEnd, holdEnd, 0.88, 1],
                ease: "easeInOut",
              }}
            />
          </motion.div>
        </div>

        {/* Message with subtle fade-in */}
        <motion.p
          className="text-sm text-muted-foreground"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
        >
          {message}
        </motion.p>
      </div>
    </div>
  );
}
