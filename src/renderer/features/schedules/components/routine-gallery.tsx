import {
  ROUTINE_CATEGORY_LABEL,
  ROUTINES,
  type RoutineCategory,
  type RoutineDefinition,
} from "@renderer/features/schedules/lib/routines";
import { RoutineCard } from "./routine-card";

const CATEGORY_ORDER: RoutineCategory[] = ["meetings", "rhythm", "personal"];

interface RoutineGalleryProps {
  onSelectRoutine: (routine: RoutineDefinition) => void;
  onTryNow: (routine: RoutineDefinition) => void;
  onStarted?: (scheduleId: string) => void;
}

export function RoutineGallery({
  onSelectRoutine,
  onTryNow,
  onStarted,
}: RoutineGalleryProps) {
  return (
    <div className="space-y-8">
      {CATEGORY_ORDER.map((category) => {
        const routines = ROUTINES.filter(
          (routine) => routine.category === category
        );
        if (routines.length === 0) return null;

        return (
          <section key={category} className="space-y-3">
            <h2 className="text-label px-1">
              {ROUTINE_CATEGORY_LABEL[category]}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {routines.map((routine) => (
                <RoutineCard
                  key={routine.id}
                  routine={routine}
                  onSelect={onSelectRoutine}
                  onTryNow={onTryNow}
                  onStarted={onStarted}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
