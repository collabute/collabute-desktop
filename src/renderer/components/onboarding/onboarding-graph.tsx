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
  color: string;
  visible: boolean;
  delay?: number;
}

function GraphNode({ x, y, label, color, visible, delay = 0 }: NodeProps) {
  return (
    <motion.g
      initial={{ opacity: 0, scale: 0 }}
      animate={visible ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0 }}
      transition={{ type: "spring", stiffness: 200, damping: 20, delay }}
    >
      {/* Glow effect */}
      <motion.circle
        cx={x}
        cy={y}
        r={50}
        fill={color}
        opacity={0.15}
        animate={visible ? { r: [45, 55, 45] } : {}}
        transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
      />
      {/* Main circle */}
      <circle cx={x} cy={y} r={36} fill={color} />
      {/* Inner highlight */}
      <circle cx={x - 8} cy={y - 8} r={12} fill="white" opacity={0.2} />
      {/* Label */}
      <text
        x={x}
        y={y + 60}
        textAnchor="middle"
        fill="white"
        fontSize={14}
        fontWeight={500}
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
  color: string;
  visible: boolean;
  delay?: number;
}

function GraphEdge({ x1, y1, x2, y2, color, visible, delay = 0 }: EdgeProps) {
  const length = Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);

  return (
    <motion.line
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2}
      stroke={color}
      strokeWidth={3}
      strokeLinecap="round"
      initial={{ pathLength: 0, opacity: 0 }}
      animate={visible ? { pathLength: 1, opacity: 0.6 } : { pathLength: 0, opacity: 0 }}
      transition={{ duration: 0.5, delay }}
      strokeDasharray={length}
      strokeDashoffset={0}
    />
  );
}

export function OnboardingGraph({ userName, companyName, role }: OnboardingGraphProps) {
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
    <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 rounded-lg overflow-hidden flex items-center justify-center">
      <svg viewBox="0 0 400 380" className="w-full max-w-md">
        {/* Decorative background dots */}
        <defs>
          <pattern id="dots" x="0" y="0" width="20" height="20" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1" fill="white" opacity="0.1" />
          </pattern>
        </defs>
        <rect width="400" height="380" fill="url(#dots)" />

        {/* Edges (render behind nodes) */}
        <GraphEdge
          x1={positions.user.x}
          y1={positions.user.y}
          x2={positions.company.x}
          y2={positions.company.y}
          color="#6366f1"
          visible={hasUser && hasCompany}
          delay={0.2}
        />
        <GraphEdge
          x1={positions.user.x}
          y1={positions.user.y}
          x2={positions.role.x}
          y2={positions.role.y}
          color="#14b8a6"
          visible={hasUser && hasRole}
          delay={0.2}
        />

        {/* User node - center, blue */}
        <GraphNode
          x={positions.user.x}
          y={positions.user.y}
          label={hasUser ? userName : "You"}
          color="#3b82f6"
          visible={hasUser}
        />

        {/* Company node - top right, purple */}
        <GraphNode
          x={positions.company.x}
          y={positions.company.y}
          label={hasCompany ? companyName : "Company"}
          color="#8b5cf6"
          visible={hasCompany}
          delay={0.1}
        />

        {/* Role node - bottom left, green */}
        <GraphNode
          x={positions.role.x}
          y={positions.role.y}
          label={hasRole ? role : "Role"}
          color="#10b981"
          visible={hasRole}
          delay={0.1}
        />

        {/* Placeholder text when nothing is filled */}
        {!hasUser && !hasCompany && !hasRole && (
          <motion.text
            x={200}
            y={200}
            textAnchor="middle"
            fill="white"
            opacity={0.4}
            fontSize={16}
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.4 }}
          >
            Start typing to see your graph
          </motion.text>
        )}
      </svg>
    </div>
  );
}
