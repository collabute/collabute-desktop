import {
  getFeaturedRoutines,
  getRoutinesByMoment,
  ROUTINE_MOMENT_LABEL,
  ROUTINE_MOMENT_ORDER,
  type RoutineDefinition,
} from "@renderer/features/schedules/lib/routines";
import { RoutineCard } from "./routine-card";
import { t } from "@renderer/lib/i18n";

interface RoutineGalleryProps {
  onSelectRoutine: (routine: RoutineDefinition) => void;
}

export function RoutineGallery({ onSelectRoutine }: RoutineGalleryProps) {
  const featured = getFeaturedRoutines();

  return (
    <div className="space-y-10">
      {featured.length > 0 ? (
        <section className="space-y-3.5">
          <h2 className="text-eyebrow px-1 text-foreground">
            {t("Start here")}
          </h2>
          <div className="grid grid-cols-1 gap-4 @[480px]/page:grid-cols-2 @[720px]/page:grid-cols-3">
            {featured.map((routine) => (
              <RoutineCard
                key={routine.id}
                routine={routine}
                featured
                onSelect={onSelectRoutine}
              />
            ))}
          </div>
        </section>
      ) : null}

      {ROUTINE_MOMENT_ORDER.map((moment) => {
        const routines = getRoutinesByMoment(moment, { excludeFeatured: true });
        if (routines.length === 0) return null;

        return (
          <section key={moment} className="space-y-3.5">
            <h2 className="text-eyebrow px-1 text-foreground">
              {ROUTINE_MOMENT_LABEL[moment]}
            </h2>
            <div className="overflow-hidden rounded-[18px] border border-border bg-card">
              {routines.map((routine) => (
                <RoutineCard
                  key={routine.id}
                  routine={routine}
                  onSelect={onSelectRoutine}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
