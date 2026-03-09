import { motion } from "framer-motion";

interface OnboardingGraphProps {
  userName: string;
  companyName: string;
  role: string;
}

interface NodeProps {
  x: number;
  y: number;
  label: string;
  isPrimary?: boolean;
  visible: boolean;
  delay?: number;
}

function GraphNode({
  x,
  y,
  label,
  isPrimary = false,
  visible,
  delay = 0,
}: NodeProps) {
  // Use accent color for primary node, lighter gray for secondary nodes (better contrast on dark bg)
  const nodeColor = isPrimary ? "#3a9ddd" : "#5a6578"; // accent or lighter gray
  const borderColor = isPrimary ? "#3a9ddd" : "#6b7280"; // accent or medium gray
  const fillColor = isPrimary ? "#3a9ddd" : "#3a3f4a"; // accent or subtle dark fill

  return (
    <motion.g
      initial={{ opacity: 0, scale: 0.8 }}
      animate={visible ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.8 }}
      transition={{ type: "spring", stiffness: 300, damping: 25, delay }}
    >
      {/* Subtle glow effect - much more minimal */}
      {isPrimary && (
        <motion.circle
          cx={x}
          cy={y}
          r={32}
          fill={nodeColor}
          opacity={0.08}
          animate={visible ? { opacity: [0.08, 0.12, 0.08] } : { opacity: 0 }}
          transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
        />
      )}
      {/* Main circle with border */}
      <circle
        cx={x}
        cy={y}
        r={28}
        fill={fillColor}
        stroke={borderColor}
        strokeWidth={isPrimary ? 2 : 2}
        opacity={isPrimary ? 1 : 1}
      />
      {/* Label */}
      <text
        x={x}
        y={y + 50}
        textAnchor="middle"
        fill={isPrimary ? "#f5f5f5" : "#d1d5db"} // foreground or lighter gray for better contrast
        fontSize={12}
        fontWeight={isPrimary ? 500 : 400}
        className="select-none"
      >
        {label}
      </text>
    </motion.g>
  );
}

interface EdgeProps {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  visible: boolean;
  delay?: number;
}

function GraphEdge({ x1, y1, x2, y2, visible, delay = 0 }: EdgeProps) {
  // Use lighter gray color for better visibility on dark background
  const edgeColor = "#6b7280"; // medium gray for better contrast
  const length = Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);

  return (
    <motion.line
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2}
      stroke={edgeColor}
      strokeWidth={2}
      strokeLinecap="round"
      initial={{ pathLength: 0, opacity: 0 }}
      animate={
        visible
          ? { pathLength: 1, opacity: 0.6 }
          : { pathLength: 0, opacity: 0 }
      }
      transition={{ duration: 0.6, delay, ease: "easeOut" }}
      strokeDasharray={length}
      strokeDashoffset={0}
    />
  );
}

export function OnboardingGraph({
  userName,
  companyName,
  role,
}: OnboardingGraphProps) {
  const hasUser = userName.length >= 2;
  const hasCompany = companyName.length >= 2;
  const hasRole = role.length >= 2;

  // Node positions (centered in 400x400 viewBox)
  const positions = {
    user: { x: 200, y: 180 },
    company: { x: 320, y: 100 },
    role: { x: 100, y: 280 },
  };

  return (
    <div className="w-full h-full bg-background border border-border rounded-lg overflow-hidden flex items-center justify-center">
      <svg viewBox="0 0 400 380" className="w-full max-w-md">
        {/* Subtle background pattern - much more minimal */}
        <defs>
          <pattern
            id="dots"
            x="0"
            y="0"
            width="40"
            height="40"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="2" cy="2" r="0.5" fill="#4a5568" opacity="0.4" />
          </pattern>
        </defs>
        <rect width="400" height="380" fill="url(#dots)" />

        {/* Edges (render behind nodes) */}
        <GraphEdge
          x1={positions.user.x}
          y1={positions.user.y}
          x2={positions.company.x}
          y2={positions.company.y}
          visible={hasUser && hasCompany}
          delay={0.2}
        />
        <GraphEdge
          x1={positions.user.x}
          y1={positions.user.y}
          x2={positions.role.x}
          y2={positions.role.y}
          visible={hasUser && hasRole}
          delay={0.2}
        />

        {/* User node - center, primary accent color */}
        <GraphNode
          x={positions.user.x}
          y={positions.user.y}
          label={hasUser ? userName : "You"}
          isPrimary={true}
          visible={hasUser}
        />

        {/* Company node - top right, muted */}
        <GraphNode
          x={positions.company.x}
          y={positions.company.y}
          label={hasCompany ? companyName : "Company"}
          visible={hasCompany}
          delay={0.1}
        />

        {/* Role node - bottom left, muted */}
        <GraphNode
          x={positions.role.x}
          y={positions.role.y}
          label={hasRole ? role : "Role"}
          visible={hasRole}
          delay={0.1}
        />

        {/* Placeholder text when nothing is filled */}
        {!hasUser && !hasCompany && !hasRole && (
          <motion.text
            x={200}
            y={200}
            textAnchor="middle"
            fill="#a3a3a3" // muted-foreground
            opacity={0.5}
            fontSize={14}
            fontWeight={400}
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.5 }}
            transition={{ duration: 0.3 }}
          >
            Start typing to see your graph
          </motion.text>
        )}
      </svg>
    </div>
  );
}
